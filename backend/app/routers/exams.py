from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from app.core.auth import get_optional_user_id
from app.models.schemas import GenerateExamRequest, GradeExamRequest, GradeExamResponse
from app.routers.questions import is_short_answer_match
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
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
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
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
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


@router.post("/{exam_id}/grade", response_model=GradeExamResponse)
async def grade_full_exam(exam_id: str, payload: GradeExamRequest) -> GradeExamResponse:
    """Chấm điểm toàn bộ đề thi theo thang điểm chuẩn Bộ GD&ĐT (GDPT 2018)."""
    exam_data = get_exam_for_export(exam_id)
    if not exam_data:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi để chấm điểm.")

    tf_scale = {0: 0.0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0}
    total_score = 0.0
    max_score = 0.0
    correct_full = 0
    results: dict[str, dict] = {}

    for q in exam_data.get("questions") or []:
        sid = q["short_id"]
        q_type = q.get("question_type", "mcq")
        correct = q.get("answer") or {}
        u_ans = payload.answers.get(sid) or {}

        if q_type == "mcq":
            q_max = 0.25
            choice = str(u_ans.get("choice", "")).upper()
            is_ok = bool(choice) and choice == str(correct.get("correct", "")).upper()
            earned = 0.25 if is_ok else 0.0
        elif q_type == "true_false":
            q_max = 1.0
            matched = sum(
                1
                for k in ("a", "b", "c", "d")
                if k in u_ans and bool(u_ans.get(k)) == bool(correct.get(k))
            )
            is_ok = matched == 4
            earned = tf_scale.get(matched, 0.0)
        else:
            q_max = 0.5
            is_ok = is_short_answer_match(str(u_ans.get("value", "")), correct)
            earned = 0.5 if is_ok else 0.0

        max_score += q_max
        total_score += earned
        if is_ok:
            correct_full += 1

        results[sid] = {
            "is_correct": is_ok,
            "earned_points": round(earned, 2),
            "max_points": q_max,
            "correct_answer": correct,
            "solution_latex": q.get("solution_latex", ""),
        }

    return GradeExamResponse(
        exam_id=exam_id,
        total_score=round(total_score, 2),
        max_score=round(max_score, 2),
        correct_full_count=correct_full,
        total_questions=len(exam_data.get("questions") or []),
        results=results,
    )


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
