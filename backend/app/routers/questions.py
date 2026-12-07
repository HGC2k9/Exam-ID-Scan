import sys
from fastapi import APIRouter, HTTPException, Response
from sympy import sympify
from app.core.supabase_client import get_supabase_client
from app.models.schemas import (
    CheckAnswerRequest,
    CheckAnswerResponse,
    QuestionOut,
    QuestionSolutionOut,
)
from app.services.qr_service import generate_qr_base64

router = APIRouter(prefix="/api/questions", tags=["questions"])

# Fallback mẫu khi chưa cấu hình Supabase hoặc chưa có dữ liệu trong DB
_DEMO_QUESTIONS: dict[str, dict] = {
    "M27-DEMO": {
        "short_id": "M27-DEMO",
        "question_type": "mcq",
        "content_latex": r"Cho hàm số $y = x^3 - 3x^2 + 2$. Giá trị cực đại của hàm số đã cho bằng",
        "options": {"A": "2", "B": "-2", "C": "0", "D": "4"},
        "answer": {"correct": "A"},
        "solution_latex": (
            r"Ta có $y' = 3x^2 - 6x = 0 \Leftrightarrow x = 0$ hoặc $x = 2$." + "\n\n"
            r"Lập bảng biến thiên: hàm số đạt cực đại tại $x = 0$, giá trị cực đại là $y(0) = 2$."
        ),
        "image_urls": [],
        "grade": 12,
        "topic": "Ứng dụng đạo hàm - Cực trị hàm số",
        "difficulty": "nhan_biet",
        "is_ai_generated": False,
        "is_math_verified": True,
    }
}


def _get_question_or_404(short_id: str) -> dict:
    normalized = short_id.strip().upper()
    sb = get_supabase_client()
    if sb is not None:
        try:
            res = sb.table("questions").select("*").eq("short_id", normalized).limit(1).execute()
            if res.data:
                return res.data[0]
        except Exception as exc:
            print(f"[supabase] lookup failed for {normalized}: {exc}", file=sys.stderr)

    question = _DEMO_QUESTIONS.get(normalized)
    if not question:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy câu hỏi với mã ID: {normalized}")
    return question


def _normalize_num_str(val: str) -> str:
    return val.strip().replace(",", ".").replace(" ", "")


def is_short_answer_match(user_raw: str, correct_obj: dict) -> bool:
    u_str = _normalize_num_str(user_raw)
    if not u_str:
        return False
    candidates = [
        _normalize_num_str(str(correct_obj.get("value", ""))),
        *[_normalize_num_str(str(x)) for x in correct_obj.get("alternatives", [])],
    ]
    candidates = [c for c in candidates if c]
    if u_str in candidates:
        return True
    try:
        u_expr = sympify(u_str)
        u_float = float(u_expr.evalf())
        for c_str in candidates:
            try:
                c_expr = sympify(c_str)
                if (u_expr - c_expr).simplify() == 0:
                    return True
                if abs(u_float - float(c_expr.evalf())) <= 1e-3:
                    return True
            except Exception:
                continue
    except Exception:
        return False
    return False


def _apply_cache_headers(response: Response, q: dict) -> None:
    if q.get("is_public", True):
        response.headers["Cache-Control"] = (
            "public, max-age=300, s-maxage=600, stale-while-revalidate=60"
        )
    else:
        response.headers["Cache-Control"] = "private, no-store"


def _attach_exam_id(q: dict) -> dict:
    if not q.get("id"):
        return q
    sb = get_supabase_client()
    if sb is None:
        return q
    try:
        eq = sb.table("exam_questions").select("exam_id").eq("question_id", q["id"]).limit(1).execute()
        if not eq.data:
            return q
        exam_id = eq.data[0]["exam_id"]
        siblings_res = (
            sb.table("exam_questions")
            .select("question_id, section, order_index, questions(short_id)")
            .eq("exam_id", exam_id)
            .order("section")
            .order("order_index")
            .execute()
        )
        sids = [
            r["questions"]["short_id"]
            for r in (siblings_res.data or [])
            if isinstance(r.get("questions"), dict) and r["questions"].get("short_id")
        ]
        cur_sid = q["short_id"]
        prev_sid = None
        next_sid = None
        q_idx = None
        if cur_sid in sids:
            pos = sids.index(cur_sid)
            q_idx = pos + 1
            if pos > 0:
                prev_sid = sids[pos - 1]
            if pos < len(sids) - 1:
                next_sid = sids[pos + 1]
        return {
            **q,
            "exam_id": exam_id,
            "prev_short_id": prev_sid,
            "next_short_id": next_sid,
            "question_index": q_idx,
        }
    except Exception:
        return q


@router.get("/{short_id}", response_model=QuestionOut)
def get_question(short_id: str, response: Response) -> QuestionOut:
    """Lấy đề bài (chưa kèm đáp án/lời giải) theo mã ID để học sinh làm thử."""
    q = _attach_exam_id(_get_question_or_404(short_id))
    _apply_cache_headers(response, q)
    return QuestionOut(**q, qr_base64=generate_qr_base64(q["short_id"]))


@router.get("/{short_id}/solution", response_model=QuestionSolutionOut)
def get_question_solution(short_id: str, response: Response) -> QuestionSolutionOut:
    """Xem đáp án và lời giải chi tiết theo mã ID."""
    q = _get_question_or_404(short_id)
    _apply_cache_headers(response, q)
    return QuestionSolutionOut(**q, qr_base64=generate_qr_base64(q["short_id"]))


@router.post("/{short_id}/check", response_model=CheckAnswerResponse)
def check_question_answer(short_id: str, payload: CheckAnswerRequest) -> CheckAnswerResponse:
    """Chấm đáp án học sinh gửi lên, lưu lịch sử vào Supabase (nếu có) và trả về lời giải."""
    q = _get_question_or_404(short_id)
    q_type = q["question_type"]
    correct = q["answer"]
    user_ans = payload.user_answer

    if q_type == "mcq":
        is_correct = str(user_ans.get("choice", "")).upper() == str(correct.get("correct", "")).upper()
    elif q_type == "true_false":
        is_correct = all(bool(user_ans.get(k)) == bool(correct.get(k)) for k in ("a", "b", "c", "d"))
    else:
        is_correct = is_short_answer_match(str(user_ans.get("value", "")), correct)

    sb = get_supabase_client()
    if sb is not None and q.get("id"):
        try:
            sb.table("question_attempts").insert(
                {
                    "question_id": q["id"],
                    "user_answer": user_ans,
                    "is_correct": is_correct,
                }
            ).execute()
        except Exception:
            pass  # shortcut: không làm gián đoạn phản hồi chấm bài nếu log attempt lỗi

    return CheckAnswerResponse(
        short_id=q["short_id"],
        is_correct=is_correct,
        correct_answer=correct,
        solution_latex=q["solution_latex"],
    )
