from io import BytesIO
from typing import Any
import pymupdf
from PIL import Image
from app.core.supabase_client import get_supabase_client
from app.services.ai_service import embed_text_768, parse_exam_page_with_gemini
from app.services.id_generator import generate_short_id
from app.services.qr_service import generate_qr_base64

_SECTION_MAP = {"mcq": 1, "true_false": 2, "short_answer": 3}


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


def process_uploaded_pdf(
    pdf_bytes: bytes,
    filename: str,
    title: str | None = None,
    school_or_source: str | None = None,
    exam_year: int = 2027,
    max_pages: int = 12,
) -> dict[str, Any]:
    """Render PDF bằng PyMuPDF, tách câu hỏi qua Gemini, lưu Supabase và cấp mã short_id."""
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    exam_title = (title or "").strip() or filename.rsplit(".", 1)[0]
    sb = get_supabase_client()

    exam_id: str | None = None
    if sb is not None:
        exam_res = (
            sb.table("exams")
            .insert(
                {
                    "title": exam_title,
                    "source_type": "upload",
                    "school_or_source": school_or_source,
                    "exam_year": exam_year,
                    "curriculum": "GDPT_2018",
                }
            )
            .execute()
        )
        if exam_res.data:
            exam_id = exam_res.data[0]["id"]

    extracted: list[dict[str, Any]] = []
    section_counters = {1: 0, 2: 0, 3: 0}
    zoom = 150.0 / 72.0
    matrix = pymupdf.Matrix(zoom, zoom)

    # shortcut: giới hạn max_pages=12 để tránh timeout HTTP request khi upload PDF quá dài
    for page_idx in range(min(len(doc), max_pages)):
        pix = doc[page_idx].get_pixmap(matrix=matrix, alpha=False)
        page_png = pix.tobytes("png")
        items = parse_exam_page_with_gemini(page_png)

        for item in items:
            q_type = item.get("question_type", "mcq")
            if q_type not in _SECTION_MAP:
                q_type = "mcq"

            short_id = generate_short_id()
            image_urls = _crop_and_upload_figure(page_png, item.get("figure_bbox"), short_id)
            content_latex = str(item.get("content_latex", "")).strip()
            if not content_latex:
                continue

            row = {
                "short_id": short_id,
                "question_type": q_type,
                "content_latex": content_latex,
                "options": item.get("options") or {},
                "answer": item.get("answer") or {},
                "solution_latex": str(item.get("solution_latex", "")).strip() or "Đang cập nhật lời giải.",
                "image_urls": image_urls,
                "grade": int(item.get("grade") or 12),
                "topic": item.get("topic") or "Toán 12",
                "difficulty": item.get("difficulty") or "thong_hieu",
                "is_ai_generated": False,
                "is_math_verified": False,
                "is_public": True,
            }

            embedding = embed_text_768(f"{row['topic']} {content_latex}")
            if sb is not None:
                insert_payload = {**row}
                if embedding is not None:
                    insert_payload["embedding"] = embedding
                q_res = sb.table("questions").insert(insert_payload).execute()
                if q_res.data and exam_id:
                    sec = _SECTION_MAP[q_type]
                    section_counters[sec] += 1
                    sb.table("exam_questions").insert(
                        {
                            "exam_id": exam_id,
                            "question_id": q_res.data[0]["id"],
                            "section": sec,
                            "order_index": section_counters[sec],
                        }
                    ).execute()

            extracted.append({**row, "qr_base64": generate_qr_base64(short_id)})

    return {
        "status": "completed",
        "exam_id": exam_id,
        "title": exam_title,
        "pages_processed": min(len(doc), max_pages),
        "total_questions": len(extracted),
        "questions": extracted,
    }
