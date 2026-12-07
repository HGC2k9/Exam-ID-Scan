import json
import re
from typing import Any
from google import genai
from google.genai import types
from app.core.config import settings

_PARSE_PROMPT = """Bạn là chuyên gia số hóa đề thi Toán THPT Việt Nam (chương trình GDPT 2018).
Hãy đọc ảnh trang đề thi này và tách TỪNG CÂU HỎI ĐỀ BÀI trên trang (một đề chuẩn gồm tối đa 22 câu: Phần I 12 câu MCQ, Phần II 4 câu Đúng/Sai, Phần III 6 câu Trả lời ngắn).

QUY TẮC CỐT LÕI (BẮT BUỘC TUÂN THỦ):
1. Nếu trang này CHỈ chứa Bảng đáp án hoặc Hướng dẫn giải cuối đề (không phải trang đề bài), trả về [].
2. TÁCH VÙNG ĐỀ BÀI BẰNG TỌA ĐỘ ẢNH ("question_bbox"):
   - Trả về "question_bbox": [ymin, xmin, ymax, xmax] theo thang 0..1000 bao trùm TRỌN VẸN vùng đề dẫn của câu hỏi (từ chữ "Câu X." qua toàn bộ công thức, bảng biến thiên, bảng số liệu, hình vẽ minh họa của câu đó):
     + Với câu "mcq" (4 lựa chọn A, B, C, D): vùng "question_bbox" BAO TRÙM phần đề dẫn + hình vẽ/bảng biểu (nếu có) và DỪNG NGAY PHÍA TRÊN dòng phương án A. B. C. D. (KHÔNG cắt dính 4 phương án A, B, C, D vào ảnh đề dẫn, trừ khi 4 phương án là 4 hình vẽ đồ thị).
     + Với câu "true_false" (Đúng/Sai): vùng "question_bbox" bao trùm phần dẫn + hình vẽ/bảng biểu và dừng ngay phía trên ý a).
     + Với câu "short_answer" (Trả lời ngắn): vùng "question_bbox" bao trùm toàn bộ câu hỏi + hình vẽ/bảng biểu của câu đó.
3. TÁCH 4 LỰA CHỌN TRẮC NGHIỆM ("options"):
   - Với "mcq": trích xuất chính xác nội dung 4 phương án vào {"A": "...", "B": "...", "C": "...", "D": "..."} (KHÔNG ghi lặp lại chữ "A.", "B." ở đầu giá trị; mọi công thức/số liệu bọc trong $...$).
   - Với "true_false": trích xuất 4 mệnh đề vào {"a": "...", "b": "...", "c": "...", "d": "..."} (không lặp lại "a)", bọc công thức trong $...$).
   - Với "short_answer": {}.
4. ĐÁP ÁN & LỜI GIẢI TỪ CUỐI ĐỀ:
   - Đối chiếu phần ĐÁP ÁN & HƯỚNG DẪN GIẢI cuối đề (đính kèm bên dưới nếu có) để lấy chính xác "answer" và "solution_latex" của câu đó (không tự giải lại nếu đề đã có lời giải). Chỉ tự giải khi phần đáp án không có.

Mỗi phần tử trong JSON array phải có đúng các trường:
- "question_type": "mcq" | "true_false" | "short_answer"
- "question_bbox": [ymin, xmin, ymax, xmax] (thang 0..1000, bắt buộc có cho mọi câu hỏi trên trang)
- "content_latex": văn bản đề dẫn câu hỏi chuẩn LaTeX ($...$, không dùng \\begin{center} hay \\begin{tabular})
- "options": object theo quy tắc mục 3
- "answer": {"correct": "A"} (mcq) | {"a": true, "b": false, "c": true, "d": false} (true_false) | {"value": "12.5"} (short_answer)
- "solution_latex": lời giải chi tiết chuẩn LaTeX ($...$)
- "topic": chuyên đề ngắn gọn (VD: "Hàm số", "Nguyên hàm - Tích phân", "Oxyz", "Xác suất", "Thống kê", "Hình học không gian")
- "difficulty": "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao"
- "grade": 10 | 11 | 12

Chỉ trả về JSON array hợp lệ, không giải thích thêm."""


def _get_genai_client() -> genai.Client:
    if not settings.gemini_api_key:
        raise RuntimeError("Chưa cấu hình GEMINI_API_KEY trong biến môi trường.")
    return genai.Client(api_key=settings.gemini_api_key)


def parse_gemini_json_list(raw_text: str | None) -> list[dict[str, Any]]:
    """Parse JSON array từ Gemini, tự gỡ markdown fence và escape các dấu \\ LaTeX đơn."""
    text = (raw_text or "[]").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        fixed = re.sub(
            r"\\(.)",
            lambda m: m.group(0) if m.group(1) in '"\\/bfnrtu' else r"\\" + m.group(1),
            text,
        )
        data = json.loads(fixed, strict=False)
    return data if isinstance(data, list) else []


def parse_exam_page_with_gemini(
    image_bytes: bytes,
    answer_context: str = "",
) -> list[dict[str, Any]]:
    """Dùng Gemini Multimodal tách tọa độ ảnh câu hỏi, 4 lựa chọn ABCD và ghép lời giải cuối đề."""
    client = _get_genai_client()
    prompt = _PARSE_PROMPT
    if answer_context.strip():
        prompt += f"\n\n--- PHẦN ĐÁP ÁN & HƯỚNG DẪN GIẢI CUỐI ĐỀ ---\n{answer_context[:12000]}"

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type="image/png"),
            prompt,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )
    return parse_gemini_json_list(response.text)


def embed_text_768(text: str) -> list[float] | None:
    """Sinh vector embedding 768 chiều cho RAG pgvector."""
    if not settings.gemini_api_key or not text.strip():
        return None
    try:
        client = _get_genai_client()
        res = client.models.embed_content(
            model="gemini-embedding-001",
            contents=text[:3000],
            config=types.EmbedContentConfig(output_dimensionality=768),
        )
        if res.embeddings and res.embeddings[0].values:
            return list(res.embeddings[0].values)
    except Exception:
        return None
    return None
