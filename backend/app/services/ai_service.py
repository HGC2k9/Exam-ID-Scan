import json
import re
from typing import Any
from google import genai
from google.genai import types
from app.core.config import settings

_PARSE_PROMPT = """Bạn là chuyên gia Toán THPT Việt Nam (chương trình GDPT 2018).
Hãy đọc ảnh trang đề thi này và trích xuất TẤT CẢ câu hỏi Toán trên trang dưới dạng JSON array.
Mỗi phần tử trong mảng JSON phải có đúng các trường sau:
- "question_type": "mcq" (4 lựa chọn A/B/C/D) | "true_false" (4 ý a/b/c/d Đúng/Sai) | "short_answer" (trả lời ngắn)
- "content_latex": nội dung câu hỏi, mọi công thức bọc trong $...$ hoặc $$...$$. KHÔNG dùng \\begin{center} hoặc \\begin{tabular}; nếu có bảng biến thiên/số liệu dùng $$\\begin{array}{...}...\\end{array}$$ hoặc chỉ mô tả ngắn khi đã có hình vẽ.
- "options": với "mcq" là {"A": "...", "B": "...", "C": "...", "D": "..."}; với "true_false" là {"a": "...", "b": "...", "c": "...", "d": "..."}; với "short_answer" là {}
- "answer": với "mcq" là {"correct": "A"}; với "true_false" là {"a": true, "b": false, "c": true, "d": false}; với "short_answer" là {"value": "12.5"}
- "solution_latex": lời giải chi tiết từng bước bằng tiếng Việt + LaTeX ($...$). Nếu trang đề không có sẵn lời giải, hãy TỰ GIẢI chi tiết và chính xác.
- "topic": chuyên đề ngắn gọn (VD: "Hàm số", "Tích phân", "Oxyz", "Xác suất", "Logarit")
- "difficulty": "nhan_biet" | "thong_hieu" | "van_dung" | "van_dung_cao"
- "grade": 10 | 11 | 12
- "figure_bbox": null nếu không có hình vẽ/đồ thị; nếu có hình vẽ minh họa cho câu này, trả về [ymin, xmin, ymax, xmax] theo thang 0..1000.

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
            r'\\(.)',
            lambda m: m.group(0) if m.group(1) in '"\\/bfnrtu' else r"\\" + m.group(1),
            text,
        )
        data = json.loads(fixed, strict=False)
    return data if isinstance(data, list) else []


def parse_exam_page_with_gemini(image_bytes: bytes) -> list[dict[str, Any]]:
    """Dùng Gemini Multimodal tách câu hỏi, LaTeX, lời giải và tọa độ hình vẽ từ 1 trang PDF."""
    client = _get_genai_client()
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type="image/png"),
            _PARSE_PROMPT,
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
