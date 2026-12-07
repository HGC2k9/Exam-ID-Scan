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


def generate_thptqg_exam(
    title: str,
    mode: str,
    topics: list[str],
    mcq_count: int = 12,
    true_false_count: int = 4,
    short_answer_count: int = 6,
) -> dict[str, Any]:
    """Sinh đề chuẩn THPTQG GDPT 2018 (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn), kiểm chứng SymPy và lưu DB."""
    if not settings.gemini_api_key:
        raise RuntimeError("Chưa cấu hình GEMINI_API_KEY để sinh đề.")

    examples = _fetch_rag_examples(topics)
    topics_text = ", ".join(topics) if topics else "Tổng hợp Toán 12 GDPT 2018 (Hàm số, Tích phân, Oxyz, Xác suất, Hình học không gian)"
    examples_json = json.dumps(examples[:6], ensure_ascii=False) if examples else "[]"

    mode_instruction = {
        "variation": "Ưu tiên TẠO BIẾN THỂ từ các câu mẫu (giữ tư duy, thay đổi số liệu/hàm số hoặc chuyển đổi định dạng).",
        "ai_new": "SÁNG TẠO MỚI 100% các câu hỏi chuẩn mực thi THPTQG, chỉ tham khảo phong cách từ dữ liệu mẫu.",
        "hybrid": "KẾT HỢP hài hòa giữa biến thể từ kho đề tham khảo và sáng tạo câu mới chuẩn cấu trúc GDPT 2018.",
    }.get(mode, "KẾT HỢP biến thể và câu mới.")

    prompt = f"""Bạn là chuyên gia ra đề thi Tốt nghiệp THPT môn Toán (chương trình GDPT 2018).
Hãy tạo một đề thi hoàn chỉnh gồm đúng:
- {mcq_count} câu "mcq" (Trắc nghiệm 4 lựa chọn A, B, C, D)
- {true_false_count} câu "true_false" (Đúng/Sai, mỗi câu 4 ý a, b, c, d)
- {short_answer_count} câu "short_answer" (Trả lời ngắn, đáp án là số hoặc phân số gọn)

Chủ đề trọng tâm: {topics_text}
Chế độ ra đề: {mode_instruction}
Dữ liệu tham khảo (RAG): {examples_json}

Trả về JSON array với đúng {mcq_count + true_false_count + short_answer_count} phần tử, thứ tự từ mcq -> true_false -> short_answer.
Mỗi phần tử gồm:
- "question_type": "mcq" | "true_false" | "short_answer"
- "content_latex": đề bài rõ ràng, công thức bọc trong $...$
- "options": {{"A":"...","B":"...","C":"...","D":"..."}} (mcq) | {{"a":"...","b":"...","c":"...","d":"..."}} (true_false) | {{}} (short_answer)
- "answer": {{"correct":"A"}} | {{"a":true,"b":false,"c":true,"d":false}} | {{"value":"12.5"}}
- "solution_latex": lời giải chi tiết từng bước + $...$
- "topic": tên chuyên đề ngắn
- "difficulty": "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao"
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

    sb = get_supabase_client()
    exam_id = str(uuid.uuid4())
    if sb is not None:
        exam_res = (
            sb.table("exams")
            .insert(
                {
                    "title": title,
                    "source_type": "generated",
                    "exam_year": 2027,
                    "curriculum": "GDPT_2018",
                    "metadata": {"mode": mode, "topics": topics},
                }
            )
            .execute()
        )
        if exam_res.data:
            exam_id = exam_res.data[0]["id"]

    section_map = {"mcq": 1, "true_false": 2, "short_answer": 3}
    section_counters = {1: 0, 2: 0, 3: 0}
    saved_questions: list[dict[str, Any]] = []

    for item in items:
        q_type = item.get("question_type", "mcq")
        if q_type not in section_map:
            continue
        short_id = generate_short_id()
        is_verified = verify_question_math(item)

        row = {
            "short_id": short_id,
            "question_type": q_type,
            "content_latex": str(item.get("content_latex", "")).strip(),
            "options": item.get("options") or {},
            "answer": item.get("answer") or {},
            "solution_latex": str(item.get("solution_latex", "")).strip(),
            "image_urls": [],
            "grade": 12,
            "topic": item.get("topic") or "Toán 12",
            "difficulty": item.get("difficulty") or "thong_hieu",
            "is_ai_generated": True,
            "is_math_verified": is_verified,
            "is_public": True,
        }

        if sb is not None:
            q_res = sb.table("questions").insert(row).execute()
            if q_res.data:
                sec = section_map[q_type]
                section_counters[sec] += 1
                sb.table("exam_questions").insert(
                    {
                        "exam_id": exam_id,
                        "question_id": q_res.data[0]["id"],
                        "section": sec,
                        "order_index": section_counters[sec],
                    }
                ).execute()

        saved_questions.append({**row, "qr_base64": generate_qr_base64(short_id)})

    exam_bundle = {
        "exam_id": exam_id,
        "title": title,
        "mode": mode,
        "total_questions": len(saved_questions),
        "questions": saved_questions,
    }
    _GENERATED_EXAMS_CACHE[exam_id] = exam_bundle
    return exam_bundle


def list_saved_exams(source_type: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
    """Lấy danh sách đề đã upload hoặc đã sinh (mới nhất trước), kèm số lượng câu hỏi."""
    sb = get_supabase_client()
    if sb is not None:
        try:
            query = sb.table("exams").select("*, exam_questions(count)").order("created_at", desc=True).limit(limit)
            if source_type in {"upload", "generated"}:
                query = query.eq("source_type", source_type)
            res = query.execute()
            rows = []
            for row in res.data or []:
                eq_count = row.get("exam_questions") or []
                count = eq_count[0].get("count", 0) if eq_count else 0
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
        "title": exam_row["title"],
        "source_type": exam_row.get("source_type"),
        "school_or_source": exam_row.get("school_or_source"),
        "exam_year": exam_row.get("exam_year"),
        "created_at": exam_row.get("created_at"),
        "questions": questions,
    }
