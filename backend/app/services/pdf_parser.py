import re
import sys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from typing import Any
import pymupdf
from PIL import Image
from app.core.supabase_client import get_supabase_client
from app.services.ai_service import embed_text_768, parse_exam_page_with_gemini
from app.services.id_generator import generate_short_id
from app.services.qr_service import generate_qr_base64

_SECTION_MAP = {"mcq": 1, "true_false": 2, "short_answer": 3}
_MAX_WORKERS = 6
_MAX_QUESTIONS = 22


def _crop_and_upload_figure(
    page_png: bytes,
    bbox: list[int | float] | None,
    short_id: str,
) -> list[str]:
    """Cắt hình vẽ theo bbox [ymin, xmin, ymax, xmax] (0..1000) và upload lên Supabase Storage."""
    if not bbox or len(bbox) != 4:
        return []
    try:
        ymin, xmin, ymax, xmax = [max(0.0, min(1000.0, float(v))) for v in bbox]
        if ymax <= ymin or xmax <= xmin:
            return []
        img = Image.open(BytesIO(page_png))
        w, h = img.size
        crop_box = (
            int(xmin / 1000.0 * w),
            int(ymin / 1000.0 * h),
            int(xmax / 1000.0 * w),
            int(ymax / 1000.0 * h),
        )
        cropped = img.crop(crop_box)
        buf = BytesIO()
        cropped.save(buf, format="PNG")
        sb = get_supabase_client()
        if sb is None:
            return []
        storage_path = f"figures/{short_id}.png"
        sb.storage.from_("exam-assets").upload(
            storage_path,
            buf.getvalue(),
            file_options={"content-type": "image/png", "upsert": "true"},
        )
        public_url = sb.storage.from_("exam-assets").get_public_url(storage_path)
        return [public_url] if public_url else []
    except Exception:
        return []  # shortcut: bỏ qua ảnh nếu chưa tạo bucket exam-assets trên Supabase


def _ocr_single_page(task: tuple[int, bytes, str]) -> tuple[int, bytes, list[dict[str, Any]]]:
    page_idx, page_png, answer_context = task
    try:
        items = parse_exam_page_with_gemini(page_png, answer_context=answer_context)
        return page_idx, page_png, items
    except RuntimeError:
        raise
    except Exception as exc:
        print(f"[pdf_parser] OCR failed on page {page_idx + 1}: {exc}", file=sys.stderr)
        return page_idx, page_png, []


def _enrich_single_question(
    task: tuple[int, bytes, Any, dict[str, Any]],
) -> tuple[int, dict[str, Any], list[float] | None, str] | None:
    idx, page_png, bbox, row = task
    try:
        short_id = row["short_id"]
        image_urls = _crop_and_upload_figure(page_png, bbox, short_id)
        embedding = embed_text_768(f"{row['topic']} {row['content_latex']}")
        qr_b64 = generate_qr_base64(short_id)
        enriched_row = {**row, "image_urls": image_urls}
        return idx, enriched_row, embedding, qr_b64
    except Exception as exc:
        print(f"[pdf_parser] question enrich failed at idx {idx}: {exc}", file=sys.stderr)
        return None


def _extract_answer_context(doc: pymupdf.Document) -> str:
    """Trích xuất văn bản phần Đáp án / Hướng dẫn giải ở nửa sau của PDF."""
    texts = [doc[i].get_text("text") for i in range(len(doc))]
    joined = []
    found_answer_section = False
    for idx, txt in enumerate(texts):
        if re.search(r"ĐÁP\s*ÁN|HƯỚNG\s*DẪN\s*GIẢI|BẢNG\s*ĐÁP\s*ÁN", txt, re.IGNORECASE):
            found_answer_section = True
        if found_answer_section or idx >= max(1, len(texts) // 2):
            if txt.strip():
                joined.append(f"[Trang {idx + 1}]\n{txt.strip()}")
    return "\n\n".join(joined)[:12000]


def process_uploaded_pdf(
    pdf_bytes: bytes,
    filename: str,
    title: str | None = None,
    school_or_source: str | None = None,
    exam_year: int = 2027,
    max_pages: int = 16,
    created_by: str | None = None,
) -> dict[str, Any]:
    """Render PDF ở luồng chính, chạy song song Gemini OCR + I/O ảnh/embedding và batch insert Supabase."""
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        pages_to_process = min(len(doc), max_pages)
        answer_context = _extract_answer_context(doc)
        zoom = 120.0 / 72.0
        matrix = pymupdf.Matrix(zoom, zoom)
        # Render toàn bộ trang sang PNG bytes ở luồng chính vì pymupdf.Document không thread-safe
        page_tasks: list[tuple[int, bytes, str]] = [
            (
                page_idx,
                doc[page_idx].get_pixmap(matrix=matrix, alpha=False).tobytes("png"),
                answer_context,
            )
            for page_idx in range(pages_to_process)
        ]
    finally:
        doc.close()

    exam_title = (title or "").strip() or filename.rsplit(".", 1)[0]
    sb = get_supabase_client()

    exam_id: str | None = None
    if sb is not None:
        exam_payload: dict[str, Any] = {
            "title": exam_title,
            "source_type": "upload",
            "school_or_source": school_or_source,
            "exam_year": exam_year,
            "curriculum": "GDPT_2018",
        }
        if created_by:
            exam_payload["created_by"] = created_by
        exam_res = sb.table("exams").insert(exam_payload).execute()
        if exam_res.data:
            exam_id = exam_res.data[0]["id"]

    # Bước 1: Chạy song song Gemini OCR cho các trang và sắp xếp lại theo page_idx
    if page_tasks:
        with ThreadPoolExecutor(max_workers=_MAX_WORKERS) as pool:
            ocr_results = list(pool.map(_ocr_single_page, page_tasks))
        ocr_results.sort(key=lambda r: r[0])
    else:
        ocr_results = []

    # Bước 2: Chuẩn hóa danh sách câu hỏi theo đúng thứ tự trang & câu
    question_tasks: list[tuple[int, bytes, Any, dict[str, Any]]] = []
    q_idx = 0
    for _, page_png, items in ocr_results:
        for item in items:
            if not isinstance(item, dict):
                continue
            content_latex = str(item.get("content_latex", "")).strip()
            if not content_latex:
                continue
            q_type = item.get("question_type", "mcq")
            if q_type not in _SECTION_MAP:
                q_type = "mcq"

            row = {
                "short_id": generate_short_id(),
                "question_type": q_type,
                "content_latex": content_latex,
                "options": item.get("options") or {},
                "answer": item.get("answer") or {},
                "solution_latex": str(item.get("solution_latex", "")).strip() or "Đang cập nhật lời giải.",
                "image_urls": [],
                "grade": int(item.get("grade") or 12),
                "topic": item.get("topic") or "Toán 12",
                "difficulty": item.get("difficulty") or "thong_hieu",
                "is_ai_generated": False,
                "is_math_verified": False,
                "is_public": True,
                "created_by": created_by,
            }
            question_tasks.append((q_idx, page_png, item.get("figure_bbox"), row))
            q_idx += 1
            if len(question_tasks) >= _MAX_QUESTIONS:
                break
        if len(question_tasks) >= _MAX_QUESTIONS:
            break

    # Bước 3: Chạy song song crop/upload ảnh + tạo embedding 768 chiều + QR
    if question_tasks:
        with ThreadPoolExecutor(max_workers=_MAX_WORKERS) as pool:
            raw_enriched = [r for r in pool.map(_enrich_single_question, question_tasks) if r is not None]
        raw_enriched.sort(key=lambda r: r[0])
    else:
        raw_enriched = []

    # Bước 4: Batch insert vào questions và exam_questions trên Supabase
    if sb is not None and raw_enriched:
        # Đồng nhất tập key giữa mọi phần tử trong batch insert PostgREST
        questions_payload = [
            {**enriched_row, "embedding": embedding}
            for _, enriched_row, embedding, _ in raw_enriched
        ]
        q_res = sb.table("questions").insert(questions_payload).execute()
        if q_res.data and exam_id:
            id_by_short_id = {
                r["short_id"]: r["id"]
                for r in q_res.data
                if r.get("short_id") and r.get("id")
            }
            section_counters = {1: 0, 2: 0, 3: 0}
            exam_questions_payload = []
            for _, enriched_row, _, _ in raw_enriched:
                q_db_id = id_by_short_id.get(enriched_row["short_id"])
                if not q_db_id:
                    continue
                sec = _SECTION_MAP[enriched_row["question_type"]]
                section_counters[sec] += 1
                exam_questions_payload.append(
                    {
                        "exam_id": exam_id,
                        "question_id": q_db_id,
                        "section": sec,
                        "order_index": section_counters[sec],
                    }
                )
            if exam_questions_payload:
                sb.table("exam_questions").insert(exam_questions_payload).execute()

    extracted = [
        {**enriched_row, "qr_base64": qr_b64}
        for _, enriched_row, _, qr_b64 in raw_enriched
    ]

    return {
        "status": "completed",
        "exam_id": exam_id,
        "title": exam_title,
        "pages_processed": pages_to_process,
        "total_questions": len(extracted),
        "questions": extracted,
    }
