from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from app.models.schemas import GenerateExamRequest
from app.services.exam_generator import generate_thptqg_exam, get_exam_for_export
from app.services.pdf_exporter import export_exam_to_pdf
from app.services.pdf_parser import process_uploaded_pdf

router = APIRouter(prefix="/api/exams", tags=["exams"])


@router.post("/upload")
async def upload_exam_pdf(
    file: UploadFile = File(...),
    title: str | None = Form(None),
    school_or_source: str | None = Form(None),
    exam_year: int = Form(2027),
):
    """Nhận file PDF đề thi, tách câu hỏi chuẩn 3 dạng + LaTeX + crop hình vẽ + cấp mã ID."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Vui lòng chọn file định dạng .pdf")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="File PDF trống.")

    try:
        return process_uploaded_pdf(
            pdf_bytes=content,
            filename=file.filename,
            title=title,
            school_or_source=school_or_source,
            exam_year=exam_year,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý PDF: {exc}") from exc


@router.post("/generate")
async def generate_exam(payload: GenerateExamRequest):
    """Sinh đề chuẩn THPTQG chương trình mới (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn) + SymPy verify."""
    try:
        return generate_thptqg_exam(
            title=payload.title,
            mode=payload.mode,
            topics=payload.topics,
            mcq_count=payload.mcq_count,
            true_false_count=payload.true_false_count,
            short_answer_count=payload.short_answer_count,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi sinh đề: {exc}") from exc


@router.get("/{exam_id}/pdf")
async def download_exam_pdf(exam_id: str):
    """Xuất đề thi ra file PDF chuẩn đẹp có gắn mã ID + QR code cạnh mỗi câu."""
    exam_data = get_exam_for_export(exam_id)
    if not exam_data:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi để xuất PDF.")

    pdf_bytes = export_exam_to_pdf(exam_data)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="de-thi-{exam_id[:8]}.pdf"'},
    )
