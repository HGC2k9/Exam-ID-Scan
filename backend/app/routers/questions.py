from fastapi import APIRouter, HTTPException
from app.models.schemas import (
    CheckAnswerRequest,
    CheckAnswerResponse,
    QuestionOut,
    QuestionSolutionOut,
)
from app.services.qr_service import generate_qr_base64

router = APIRouter(prefix="/api/questions", tags=["questions"])

# Dữ liệu mẫu để test luồng check ID ngay khi chưa kết nối Supabase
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
    question = _DEMO_QUESTIONS.get(normalized)
    if not question:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy câu hỏi với mã ID: {normalized}")
    return question


@router.get("/{short_id}", response_model=QuestionOut)
def get_question(short_id: str) -> QuestionOut:
    """Lấy đề bài (chưa kèm đáp án/lời giải) theo mã ID để học sinh làm thử."""
    q = _get_question_or_404(short_id)
    return QuestionOut(**q, qr_base64=generate_qr_base64(q["short_id"]))


@router.get("/{short_id}/solution", response_model=QuestionSolutionOut)
def get_question_solution(short_id: str) -> QuestionSolutionOut:
    """Xem đáp án và lời giải chi tiết theo mã ID."""
    q = _get_question_or_404(short_id)
    return QuestionSolutionOut(**q, qr_base64=generate_qr_base64(q["short_id"]))


@router.post("/{short_id}/check", response_model=CheckAnswerResponse)
def check_question_answer(short_id: str, payload: CheckAnswerRequest) -> CheckAnswerResponse:
    """Chấm đáp án học sinh gửi lên và trả về lời giải chi tiết."""
    q = _get_question_or_404(short_id)
    q_type = q["question_type"]
    correct = q["answer"]
    user_ans = payload.user_answer

    if q_type == "mcq":
        is_correct = str(user_ans.get("choice", "")).upper() == str(correct.get("correct", "")).upper()
    elif q_type == "true_false":
        is_correct = all(bool(user_ans.get(k)) == bool(correct.get(k)) for k in ("a", "b", "c", "d"))
    else:
        val = str(user_ans.get("value", "")).strip()
        accepted = [str(correct.get("value", "")).strip(), *[str(x).strip() for x in correct.get("alternatives", [])]]
        is_correct = val in accepted

    return CheckAnswerResponse(
        short_id=q["short_id"],
        is_correct=is_correct,
        correct_answer=correct,
        solution_latex=q["solution_latex"],
    )
