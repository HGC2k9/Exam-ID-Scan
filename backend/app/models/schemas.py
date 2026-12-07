from typing import Any, Literal
from pydantic import BaseModel, Field


QuestionType = Literal["mcq", "true_false", "short_answer"]
DifficultyLevel = Literal["nhan_biet", "thong_hieu", "van_dung", "van_dung_cao"]


class QuestionOut(BaseModel):
    short_id: str
    exam_id: str | None = None
    prev_short_id: str | None = None
    next_short_id: str | None = None
    question_index: int | None = None
    question_type: QuestionType
    content_latex: str
    options: dict[str, Any] = Field(default_factory=dict)
    image_urls: list[str] = Field(default_factory=list)
    grade: int = 12
    topic: str | None = None
    difficulty: DifficultyLevel = "thong_hieu"
    is_ai_generated: bool = False
    is_math_verified: bool = False
    qr_base64: str | None = None


class QuestionSolutionOut(QuestionOut):
    answer: dict[str, Any]
    solution_latex: str


class CheckAnswerRequest(BaseModel):
    user_answer: dict[str, Any]


class CheckAnswerResponse(BaseModel):
    short_id: str
    is_correct: bool
    correct_answer: dict[str, Any]
    solution_latex: str


class GenerateExamRequest(BaseModel):
    title: str = "Đề thi thử THPTQG 2027 - Toán (Chuẩn GDPT 2018)"
    exam_code: str = "001"
    mode: Literal["variation", "ai_new", "hybrid"] = "hybrid"
    topics: list[str] = Field(default_factory=list)
    mcq_count: int = 12
    true_false_count: int = 4
    short_answer_count: int = 6


class GradeExamRequest(BaseModel):
    answers: dict[str, dict[str, Any]] = Field(default_factory=dict)


class GradeExamResponse(BaseModel):
    exam_id: str
    total_score: float
    max_score: float
    correct_full_count: int
    total_questions: int
    results: dict[str, dict[str, Any]]
