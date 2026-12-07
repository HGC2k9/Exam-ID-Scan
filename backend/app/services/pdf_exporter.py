import html
from io import BytesIO
from typing import Any
import pymupdf
from app.services.qr_service import generate_qr_base64


def _render_question_html(idx: int, q: dict[str, Any]) -> str:
    short_id = html.escape(str(q.get("short_id", "")))
    content = html.escape(str(q.get("content_latex", "")))
    qr_uri = q.get("qr_base64") or generate_qr_base64(short_id)
    q_type = q.get("question_type", "mcq")
    options = q.get("options") or {}

    options_html = ""
    if q_type == "mcq":
        items = "".join(
            f'<div class="opt"><b>{html.escape(k)}.</b> {html.escape(str(v))}</div>'
            for k, v in options.items()
        )
        options_html = f'<div class="opts">{items}</div>'
    elif q_type == "true_false":
        items = "".join(
            f'<div class="opt"><b>{html.escape(k)})</b> {html.escape(str(v))}</div>'
            for k, v in options.items()
        )
        options_html = f'<div class="opts-col">{items}</div>'

    return f"""
    <div class="q-card">
      <table class="q-table">
        <tr>
          <td class="q-body">
            <div class="q-title">Câu {idx} <span class="badge">ID: {short_id}</span></div>
            <div class="q-text">{content}</div>
            {options_html}
          </td>
          <td class="q-qr">
            <img src="{qr_uri}" width="54" height="54" />
            <div class="qr-label">{short_id}</div>
          </td>
        </tr>
      </table>
    </div>
    """


def export_exam_to_pdf(exam_data: dict[str, Any]) -> bytes:
    """Xuất đề thi ra PDF A4 chuẩn đẹp có gắn mã ID + QR code cạnh mỗi câu bằng PyMuPDF Story."""
    title = html.escape(str(exam_data.get("title", "Đề thi thử THPTQG 2027")))
    questions = exam_data.get("questions") or []

    sec1 = [q for q in questions if q.get("question_type") == "mcq"]
    sec2 = [q for q in questions if q.get("question_type") == "true_false"]
    sec3 = [q for q in questions if q.get("question_type") == "short_answer"]

    sections_html = ""
    if sec1:
        sections_html += "<h2>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</h2>"
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec1))
    if sec2:
        sections_html += "<h2>PHẦN II. Câu trắc nghiệm đúng sai</h2>"
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec2))
    if sec3:
        sections_html += "<h2>PHẦN III. Câu trắc nghiệm trả lời ngắn</h2>"
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec3))

    full_html = f"""
    <html>
    <head>
      <style>
        body {{ font-family: sans-serif; font-size: 10.5pt; color: #111827; line-height: 1.45; }}
        h1 {{ text-align: center; font-size: 14pt; margin-bottom: 4pt; }}
        .sub {{ text-align: center; font-size: 9.5pt; color: #4b5563; margin-bottom: 14pt; }}
        h2 {{ font-size: 11pt; background: #eef2ff; color: #312e81; padding: 4pt 8pt; margin-top: 12pt; }}
        .q-card {{ border-bottom: 0.5pt solid #e5e7eb; padding: 6pt 0; }}
        .q-table {{ width: 100%; border-collapse: collapse; }}
        .q-body {{ vertical-align: top; padding-right: 8pt; }}
        .q-qr {{ width: 62pt; vertical-align: top; text-align: center; }}
        .qr-label {{ font-size: 7.5pt; font-weight: bold; color: #4338ca; margin-top: 2pt; }}
        .q-title {{ font-weight: bold; margin-bottom: 3pt; }}
        .badge {{ font-size: 8pt; color: #4338ca; background: #eef2ff; padding: 1pt 4pt; }}
        .opts {{ margin-top: 4pt; }}
        .opt {{ margin: 2pt 0; }}
      </style>
    </head>
    <body>
      <h1>{title}</h1>
      <div class="sub">Quét mã QR hoặc nhập mã ID để kiểm tra đáp án &amp; xem lời giải chi tiết</div>
      {sections_html}
    </body>
    </html>
    """

    story = pymupdf.Story(html=full_html)
    mediabox = pymupdf.paper_rect("a4")
    where = mediabox + (36, 36, -36, -36)
    buf = BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    more = True
    while more:
        dev = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(dev, None)
        writer.end_page()
    writer.close()
    return buf.getvalue()
