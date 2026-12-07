import base64
import json
import uuid
from typing import Any
from google import genai
from google.genai import types
from app.core.config import settings
from app.core.supabase_client import get_supabase_client
from app.services.ai_service import embed_text_768, parse_gemini_json_list
from app.services.id_generator import generate_short_id
from app.services.math_verifier import verify_question_math
from app.services.qr_service import generate_qr_base64

# Lưu tạm đề vừa sinh trong RAM để tải PDF ngay cả khi chưa cấu hình Supabase
_GENERATED_EXAMS_CACHE: dict[str, dict[str, Any]] = {}


def _fetch_rag_examples(topics: list[str], limit: int = 8) -> list[dict[str, Any]]:
    """Lấy các câu mẫu từ Supabase (RAG vector nếu có topics, hoặc lấy mới nhất)."""
    sb = get_supabase_client()
    if sb is None:
        return []
    try:
        if topics:
            vec = embed_text_768(" ".join(topics))
            if vec is not None:
                res = sb.rpc(
                    "match_questions",
                    {"query_embedding": vec, "match_threshold": 0.4, "match_count": limit},
                ).execute()
                if res.data:
                    return res.data
        res = (
            sb.table("questions")
            .select("short_id, question_type, content_latex, options, answer, topic, difficulty")
            .limit(limit)
            .execute()
        )
        return res.data or []
    except Exception:
        return []


def _svg_to_data_uri(svg_raw: str | None) -> list[str]:
    if not svg_raw or "<svg" not in svg_raw:
        return []
    encoded = base64.b64encode(svg_raw.strip().encode("utf-8")).decode("ascii")
    return [f"data:image/svg+xml;base64,{encoded}"]


def generate_thptqg_exam(
    title: str,
    mode: str,
    topics: list[str],
    exam_code: str = "001",
    mcq_count: int = 12,
    true_false_count: int = 4,
    short_answer_count: int = 6,
    created_by: str | None = None,
) -> dict[str, Any]:
    """Sinh đề chuẩn Bộ GD&ĐT (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn), kiểm chứng SymPy và lưu DB."""
    if not settings.gemini_api_key:
        raise RuntimeError("Chưa cấu hình GEMINI_API_KEY để sinh đề.")

    examples = _fetch_rag_examples(topics)
    topics_text = ", ".join(topics) if topics else (
        "Ứng dụng đạo hàm khảo sát hàm số, Nguyên hàm - Tích phân, Hình học không gian cổ điển & Oxyz, "
        "Xác suất có điều kiện - Công thức xác suất toàn phần - Định lý Bayes, Thống kê mẫu số liệu ghép nhóm, "
        "Cấp số cộng/cấp số nhân, Phương trình mũ/logarit/lượng giác"
    )
    examples_json = json.dumps(examples[:6], ensure_ascii=False) if examples else "[]"

    mode_instruction = {
        "variation": "Ưu tiên TẠO BIẾN THỂ từ các câu mẫu (giữ tư duy, thay đổi số liệu/hàm số hoặc chuyển đổi định dạng).",
        "ai_new": "SÁNG TẠO MỚI 100% các câu hỏi chuẩn mực thi THPTQG, chỉ tham khảo phong cách từ dữ liệu mẫu.",
        "hybrid": "KẾT HỢP hài hòa giữa biến thể từ kho đề tham khảo và sáng tạo câu mới chuẩn cấu trúc GDPT 2018.",
    }.get(mode, "KẾT HỢP biến thể và câu mới.")

    prompt = f"""Bạn là chuyên gia khảo thí cấp Quốc gia của Bộ Giáo dục và Đào tạo Việt Nam.
Hãy biên soạn một đề thi thử Tốt nghiệp THPT môn Toán (Mã đề thi: {exam_code}) theo chương trình GDPT 2018 gồm đúng:
- {mcq_count} câu "mcq" (Phần I: từ Nhận biết đến Vận dụng, 4 lựa chọn A, B, C, D)
- {true_false_count} câu "true_false" (Phần II: mỗi câu gồm 1 tình huống dẫn và 4 ý a, b, c, d tăng tiến rõ rệt từ Nhận biết -> Thông hiểu -> Vận dụng -> Vận dụng cao)
- {short_answer_count} câu "short_answer" (Phần III: 6 bài toán Vận dụng & Vận dụng cao; cuối mỗi câu BẮT BUỘC có quy ước làm tròn chuẩn Bộ GD&ĐT nếu kết quả không nguyên, VD: "(kết quả làm tròn đến hàng phần mười)" hoặc "(kết quả làm tròn đến hàng phần trăm)").

YÊU CẦU CHUYÊN MÔN & SÁNG TẠO:
1. Bao quát đầy đủ các mạch kiến thức: {topics_text}.
2. Chế độ ra đề: {mode_instruction}
3. Dữ liệu tham khảo (RAG): {examples_json}
4. Tuyệt đối không lặp lại mô-típ lối mòn. Khai thác bài toán thực tế (tối ưu hóa kinh tế/kỹ thuật, chuyển động qua đồ thị, quy hoạch tuyến tính, xác suất thực tiễn, tọa độ hóa vật thể Oxyz...).
5. Phần III có ít nhất 1 bài toán xác suất gắn với mô hình hình học/tổ hợp/kỹ thuật bắt buộc có hình vẽ minh họa.
6. Sử dụng 100% ngôn ngữ toán học chuẩn xác: mọi công thức, biểu thức, ký hiệu, bảng biến thiên và bảng số liệu ghép nhóm bọc trong `$...$` hoặc `$$...$$` (dùng `\\begin{{array}}{{...}}...\\end{{array}}`, TUYỆT ĐỐI KHÔNG dùng `\\begin{{center}}` hay `\\begin{{tabular}}`).

Trả về JSON array với đúng {mcq_count + true_false_count + short_answer_count} phần tử, thứ tự mcq -> true_false -> short_answer.
Mỗi phần tử gồm:
- "question_type": "mcq" | "true_false" | "short_answer"
- "content_latex": đề bài rõ ràng, 100% ký hiệu toán học trong $...$ hoặc $$...$$
- "options": {{"A":"...","B":"...","C":"...","D":"..."}} (mcq) | {{"a":"...","b":"...","c":"...","d":"..."}} (true_false) | {{}} (short_answer)
- "answer": {{"correct":"A"}} | {{"a":true,"b":false,"c":true,"d":false}} | {{"value":"12.5"}}
- "solution_latex": hướng dẫn giải chi tiết, chặt chẽ từng bước bằng LaTeX
- "topic": tên chuyên đề ngắn
- "difficulty": "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao"
- "svg_diagram": null hoặc chuỗi `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" width="320" height="195">...</svg>` vẽ hình học không gian/Oxyz/đồ thị/mô hình xác suất (nét đứt `stroke-dasharray="5,4"` cho đường khuất, đầy đủ ký hiệu điểm, trục tọa độ, góc vuông và số liệu).
- "sympy_check": tùy chọn {{"expr": "...", "expected": "..."}} để kiểm chứng tính toán nếu là biểu thức số.
"""

    client = genai.Client(api_key=settings.gemini_api_key)
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.4,
        ),
    )
    items = parse_gemini_json_list(response.text)

    section_map = {"mcq": 1, "true_false": 2, "short_answer": 3}
    prepared_rows: list[dict[str, Any]] = []

    for item in items:
        if not isinstance(item, dict):
            continue
        q_type = item.get("question_type", "mcq")
        if q_type not in section_map:
            continue
        content_latex = str(item.get("content_latex", "")).strip()
        if not content_latex:
            continue
        short_id = generate_short_id()
        is_verified = verify_question_math(item)
        prepared_rows.append(
            {
                "short_id": short_id,
                "question_type": q_type,
                "content_latex": content_latex,
                "options": item.get("options") or {},
                "answer": item.get("answer") or {},
                "solution_latex": str(item.get("solution_latex", "")).strip(),
                "image_urls": _svg_to_data_uri(item.get("svg_diagram")),
                "grade": 12,
                "topic": item.get("topic") or "Toán 12",
                "difficulty": item.get("difficulty") or "thong_hieu",
                "is_ai_generated": True,
                "is_math_verified": is_verified,
                "is_public": True,
                "created_by": created_by,
            }
        )

    if not prepared_rows:
        raise ValueError("AI chưa sinh được câu hỏi hợp lệ. Vui lòng thử lại.")

    sb = get_supabase_client()
    exam_id = str(uuid.uuid4())
    if sb is not None:
        exam_payload: dict[str, Any] = {
            "title": title,
            "source_type": "generated",
            "exam_year": 2027,
            "curriculum": "GDPT_2018",
            "metadata": {"mode": mode, "topics": topics, "exam_code": exam_code},
        }
        if created_by:
            exam_payload["created_by"] = created_by
        exam_res = sb.table("exams").insert(exam_payload).execute()
        if exam_res.data:
            exam_id = exam_res.data[0]["id"]

        q_res = sb.table("questions").insert(prepared_rows).execute()
        if q_res.data:
            id_by_sid = {
                r["short_id"]: r["id"]
                for r in q_res.data
                if r.get("short_id") and r.get("id")
            }
            section_counters = {1: 0, 2: 0, 3: 0}
            eq_payload = []
            for row in prepared_rows:
                qid = id_by_sid.get(row["short_id"])
                if not qid:
                    continue
                sec = section_map[row["question_type"]]
                section_counters[sec] += 1
                eq_payload.append(
                    {
                        "exam_id": exam_id,
                        "question_id": qid,
                        "section": sec,
                        "order_index": section_counters[sec],
                    }
                )
            if eq_payload:
                sb.table("exam_questions").insert(eq_payload).execute()

    saved_questions = [
        {**row, "qr_base64": generate_qr_base64(row["short_id"])}
        for row in prepared_rows
    ]

    exam_bundle = {
        "exam_id": exam_id,
        "exam_code": exam_code,
        "title": title,
        "mode": mode,
        "total_questions": len(saved_questions),
        "questions": saved_questions,
    }
    _GENERATED_EXAMS_CACHE[exam_id] = exam_bundle
    return exam_bundle


def list_saved_exams(
    source_type: str | None = None,
    limit: int = 50,
    created_by: str | None = None,
) -> list[dict[str, Any]]:
    """Lấy danh sách đề đã upload hoặc đã sinh (mới nhất trước), lọc theo chủ sở hữu nếu đã đăng nhập."""
    sb = get_supabase_client()
    if sb is not None:
        try:
            query = sb.table("exams").select("*, exam_questions(count)").order("created_at", desc=True).limit(limit)
            if source_type in {"upload", "generated"}:
                query = query.eq("source_type", source_type)
            if created_by:
                query = query.eq("created_by", created_by)
            res = query.execute()
            rows = []
            for row in res.data or []:
                eq_count = row.get("exam_questions") or []
                count = eq_count[0].get("count", 0) if eq_count else 0
                if count <= 0:
                    continue
                rows.append(
                    {
                        "id": row["id"],
                        "title": row["title"],
                        "source_type": row["source_type"],
                        "school_or_source": row.get("school_or_source"),
                        "exam_year": row.get("exam_year"),
                        "created_at": row.get("created_at"),
                        "question_count": count,
                    }
                )
            return rows
        except Exception:
            pass  # fallback về cache RAM nếu Supabase chưa sẵn sàng

    cached = []
    for eid, bundle in reversed(list(_GENERATED_EXAMS_CACHE.items())):
        if source_type and source_type != "generated":
            continue
        cached.append(
            {
                "id": eid,
                "title": bundle["title"],
                "source_type": "generated",
                "school_or_source": None,
                "exam_year": 2027,
                "created_at": None,
                "question_count": bundle.get("total_questions", len(bundle.get("questions", []))),
            }
        )
    return cached[:limit]


def get_exam_for_export(exam_id: str) -> dict[str, Any] | None:
    """Lấy dữ liệu đề thi (từ cache hoặc Supabase) để xem chi tiết và xuất PDF kèm ID & QR."""
    if exam_id in _GENERATED_EXAMS_CACHE:
        return _GENERATED_EXAMS_CACHE[exam_id]

    sb = get_supabase_client()
    if sb is None:
        return None
    try:
        exam_res = sb.table("exams").select("*").eq("id", exam_id).limit(1).execute()
        if not exam_res.data:
            return None
        exam_row = exam_res.data[0]
        eq_res = (
            sb.table("exam_questions")
            .select("section, order_index, questions(*)")
            .eq("exam_id", exam_id)
            .order("section")
            .order("order_index")
            .execute()
        )
    except Exception:
        return None

    questions = []
    for row in eq_res.data or []:
        q = row.get("questions")
        if q:
            questions.append(
                {
                    **q,
                    "section": row.get("section"),
                    "order_index": row.get("order_index"),
                    "qr_base64": generate_qr_base64(q["short_id"]),
                }
            )
    return {
        "exam_id": exam_id,
        "exam_code": (exam_row.get("metadata") or {}).get("exam_code", "001"),
        "title": exam_row["title"],
        "source_type": exam_row.get("source_type"),
        "school_or_source": exam_row.get("school_or_source"),
        "exam_year": exam_row.get("exam_year"),
        "created_at": exam_row.get("created_at"),
        "questions": questions,
    }


def delete_exam(exam_id: str) -> bool:
    """Xóa đề thi (cả đề upload và đề AI sinh) khỏi cache và Supabase."""
    existed = _GENERATED_EXAMS_CACHE.pop(exam_id, None) is not None
    sb = get_supabase_client()
    if sb is None:
        return existed

    try:
        eq_res = sb.table("exam_questions").select("question_id").eq("exam_id", exam_id).execute()
        q_ids = [r["question_id"] for r in (eq_res.data or []) if r.get("question_id")]

        del_res = sb.table("exams").delete().eq("id", exam_id).execute()
        if del_res.data:
            existed = True

        if q_ids:
            try:
                sb.table("questions").delete().in_("id", q_ids).execute()
            except Exception:
                pass  # shortcut: giữ lại câu hỏi nếu đang được tham chiếu ở đề khác
    except Exception:
        return existed

    return existed
