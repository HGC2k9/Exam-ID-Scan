from fastapi import APIRouter, File, UploadFile
from app.models.schemas import GenerateExamRequest

router = APIRouter(prefix="/api/exams", tags=["exams"])


@router.post("/upload")
async def upload_exam_pdf(file: UploadFile = File(...)):
    """Endpoint khung nhận file PDF đề thi để tách câu hỏi bằng PyMuPDF + AI Vision."""
    content = await file.read()
    return {
        "status": "queued",
        "filename": file.filename,
        "size_bytes": len(content),
        "message": "Đã nhận file PDF. Pipeline tách câu hỏi & cấp ID sẽ được tích hợp ở bước tiếp theo.",
    }


@router.post("/generate")
async def generate_exam(payload: GenerateExamRequest):
    """Endpoint khung sinh đề chuẩn THPTQG chương trình mới (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn)."""
    return {
        "status": "stub",
        "title": payload.title,
        "mode": payload.mode,
        "structure": {
            "section_1_mcq": payload.mcq_count,
            "section_2_true_false": payload.true_false_count,
            "section_3_short_answer": payload.short_answer_count,
        },
        "message": "Pipeline RAG + SymPy verification + xuất PDF kèm QR sẽ được tích hợp ở bước tiếp theo.",
    }
