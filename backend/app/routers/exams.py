from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from app.core.auth import get_optional_user_id
from app.models.schemas import GenerateExamRequest
from app.services.exam_generator import (
    delete_exam,
    generate_thptqg_exam,
    get_exam_for_export,
    list_saved_exams,
)
from app.services.pdf_exporter import export_exam_to_pdf
from app.services.pdf_parser import process_uploaded_pdf

router = APIRouter(prefix="/api/exams", tags=["exams"])


@router.post("/upload")
async def upload_exam_pdf(
    file: UploadFile = File(...),
    title: str | None = Form(None),
    school_or_source: str | None = Form(None),
    exam_year: int = Form(2027),
    user_id: str | None = Depends(get_optional_user_id),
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
            created_by=user_id,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý PDF: {exc}") from exc


@router.post("/generate")
async def generate_exam(
    payload: GenerateExamRequest,
    user_id: str | None = Depends(get_optional_user_id),
):
    """Sinh đề chuẩn THPTQG chương trình mới (12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn) + SymPy verify."""
    try:
        return generate_thptqg_exam(
            title=payload.title,
            mode=payload.mode,
            topics=payload.topics,
            exam_code=payload.exam_code,
            mcq_count=payload.mcq_count,
            true_false_count=payload.true_false_count,
            short_answer_count=payload.short_answer_count,
            created_by=user_id,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi sinh đề: {exc}") from exc


@router.get("")
async def list_exams(
    source_type: str | None = Query(None),
    user_id: str | None = Depends(get_optional_user_id),
):
    """Lấy danh sách các đề đã upload và đã sinh (mới nhất trước)."""
    return {"exams": list_saved_exams(source_type=source_type, created_by=user_id)}


@router.get("/{exam_id}")
async def get_exam_detail(exam_id: str):
    """Lấy chi tiết đề thi và danh sách câu hỏi theo thứ tự section/order_index."""
    exam_data = get_exam_for_export(exam_id)
    if not exam_data:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi.")
    return exam_data


@router.delete("/{exam_id}")
async def remove_exam(exam_id: str):
    """Xóa đề thi (upload hoặc AI tạo) và các câu hỏi thuộc đề đó."""
    if not delete_exam(exam_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi để xóa.")
    return {"status": "deleted", "exam_id": exam_id}


@router.get("/{exam_id}/pdf")
async def download_exam_pdf(exam_id: str):
    """Xuất đề thi ra file PDF chuẩn đẹp có gắn mã ID + QR code cạnh mỗi câu."""
    exam_data = get_exam_for_export(exam_id)
    if not exam_data:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi để xuất PDF.")

    pdf_bytes = export_exam_to_pdf(exam_data)
    exam_code = exam_data.get("exam_code") or "001"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="De_Thi_Thu_Toan_THPTQG_Ma_{exam_code}.pdf"'
        },
    )
