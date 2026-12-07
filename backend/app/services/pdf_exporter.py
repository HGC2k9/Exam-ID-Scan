import base64
import html
import re
from io import BytesIO
from typing import Any
import httpx
import pymupdf
from PIL import Image
from app.services.qr_service import generate_qr_base64

_LATEX_SYMBOLS = {
    r"\Leftrightarrow": "⇔",
    r"\Rightarrow": "⇒",
    r"\Leftarrow": "⇐",
    r"\leftrightarrow": "↔",
    r"\rightarrow": "→",
    r"\to": "→",
    r"\leq": "≤",
    r"\le": "≤",
    r"\geq": "≥",
    r"\ge": "≥",
    r"\neq": "≠",
    r"\ne": "≠",
    r"\approx": "≈",
    r"\equiv": "≡",
    r"\pm": "±",
    r"\mp": "∓",
    r"\cdot": "·",
    r"\times": "×",
    r"\div": "÷",
    r"\infty": "∞",
    r"\emptyset": "∅",
    r"\notin": "∉",
    r"\in": "∈",
    r"\subset": "⊂",
    r"\subseteq": "⊆",
    r"\cup": "∪",
    r"\cap": "∩",
    r"\forall": "∀",
    r"\exists": "∃",
    r"\partial": "∂",
    r"\nabla": "∇",
    r"\sum": "∑",
    r"\prod": "∏",
    r"\int": "∫",
    r"\pi": "π",
    r"\alpha": "α",
    r"\beta": "β",
    r"\gamma": "γ",
    r"\delta": "δ",
    r"\Delta": "Δ",
    r"\theta": "θ",
    r"\varphi": "φ",
    r"\phi": "φ",
    r"\omega": "ω",
    r"\Omega": "Ω",
    r"\mathbb{R}": "ℝ",
    r"\mathbb{N}": "ℕ",
    r"\mathbb{Z}": "ℤ",
    r"\mathbb{Q}": "ℚ",
    r"\mathbb{C}": "ℂ",
    r"\circ": "°",
    r"\perp": "⊥",
    r"\parallel": "∥",
    r"\angle": "∠",
    r"\triangle": "Δ",
    r"\quad": "  ",
    r"\qquad": "    ",
    r"\,": " ",
    r"\;": " ",
    r"\!": "",
    r"\left": "",
    r"\right": "",
    r"\displaystyle": "",
}


def _convert_array_to_table(match: re.Match[str]) -> str:
    body = match.group(1)
    rows = [r.strip() for r in body.split(r"\\") if r.strip()]
    tr_html = []
    for row in rows:
        row_clean = row.replace(r"\hline", "").strip()
        if not row_clean:
            continue
        cells = [f"<td>{_latex_to_html(c.strip())}</td>" for c in row_clean.split("&")]
        tr_html.append(f"<tr>{''.join(cells)}</tr>")
    return f'<table class="math-tbl">{"".join(tr_html)}</table>'


def _latex_to_html(text: str) -> str:
    """Chuyển chuỗi có LaTeX sang HTML + ký hiệu toán học Unicode sạch sẽ cho PyMuPDF Story."""
    if not text:
        return ""

    # Tách \begin{array}...\end{array} hoặc \begin{tabular}...\end{tabular} trước khi escape
    arrays: list[str] = []

    def _stash_array(m: re.Match[str]) -> str:
        arrays.append(_convert_array_to_table(m))
        return f"@@ARR{len(arrays) - 1}@@"

    s = re.sub(r"\\begin\{center\}|\\end\{center\}", "", text)
    s = re.sub(r"\\begin\{(?:array|tabular)\}\{[^}]*\}([\s\S]*?)\\end\{(?:array|tabular)\}", _stash_array, s)
    s = html.escape(s)

    # Gỡ delimiter $...$, $$...$$, \(...\), \[...\]
    s = re.sub(r"\$\$([\s\S]*?)\$\$", r"<i>\1</i>", s)
    s = re.sub(r"\$([^$]+?)\$", r"<i>\1</i>", s)
    s = re.sub(r"\\\[([\s\S]*?)\\\]", r"<i>\1</i>", s)
    s = re.sub(r"\\\(([\s\S]*?)\\\)", r"<i>\1</i>", s)

    # Thay các lệnh LaTeX phổ biến
    for cmd, sym in _LATEX_SYMBOLS.items():
        s = s.replace(html.escape(cmd), sym)

    # \frac{a}{b}, \dfrac{a}{b} -> (a)/(b) hoặc a/b
    for _ in range(3):
        s = re.sub(r"\\d?frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", s)
        s = re.sub(r"\\sqrt\{([^{}]+)\}", r"√(\1)", s)
        s = re.sub(r"\\sqrt\[([^\]]+)\]\{([^{}]+)\}", r"<sup>\1</sup>√(\2)", s)
        s = re.sub(r"\\vec\{([^{}]+)\}", "\\1\u20d7", s)
        s = re.sub(r"\\widehat\{([^{}]+)\}", "\\1\u0302", s)
        s = re.sub(r"\\overline\{([^{}]+)\}", "\\1\u0304", s)
        s = re.sub(r"\\text\{([^{}]+)\}", r"\1", s)
        s = re.sub(r"\\mathrm\{([^{}]+)\}", r"\1", s)

    # Lũy thừa & chỉ số dưới
    s = re.sub(r"\^\{([^{}]+)\}", r"<sup>\1</sup>", s)
    s = re.sub(r"\^([A-Za-z0-9\-+])", r"<sup>\1</sup>", s)
    s = re.sub(r"_\{([^{}]+)\}", r"<sub>\1</sub>", s)
    s = re.sub(r"_([A-Za-z0-9])", r"<sub>\1</sub>", s)

    # Dọn dấu ngoặc nhọn dư thừa còn sót
    s = s.replace("{", "").replace("}", "")
    s = s.replace("\n", "<br/>")

    for idx, tbl in enumerate(arrays):
        s = s.replace(f"@@ARR{idx}@@", tbl)
    return s


def _normalize_img_for_pdf(url: str) -> str:
    """Chuyển URL ảnh từ xa hoặc WebP sang data URI PNG/SVG để PyMuPDF Story nhúng 100% ổn định."""
    u = url.strip()
    if not u:
        return ""
    if u.startswith("data:image/png") or u.startswith("data:image/jpeg") or u.startswith("data:image/svg"):
        return u
    try:
        raw_bytes: bytes | None = None
        if u.startswith("data:image/"):
            _, b64_part = u.split(",", 1)
            raw_bytes = base64.b64decode(b64_part)
        elif u.startswith("http://") or u.startswith("https://"):
            resp = httpx.get(u, timeout=4.0, follow_redirects=True)
            if resp.status_code == 200:
                raw_bytes = resp.content
        if raw_bytes:
            im = Image.open(BytesIO(raw_bytes))
            out = BytesIO()
            im.save(out, format="PNG")
            return f"data:image/png;base64,{base64.b64encode(out.getvalue()).decode('ascii')}"
    except Exception:
        return ""
    return ""


def _render_question_html(idx: int, q: dict[str, Any]) -> str:
    short_id = html.escape(str(q.get("short_id", "")))
    content = _latex_to_html(str(q.get("content_latex", "")))
    qr_uri = q.get("qr_base64") or generate_qr_base64(short_id)
    q_type = q.get("question_type", "mcq")
    options = q.get("options") or {}
    images = [ _normalize_img_for_pdf(str(u)) for u in (q.get("image_urls") or []) ]
    images = [u for u in images if u]
    is_uploaded_stem_img = (not q.get("is_ai_generated", True)) and len(images) > 0

    img_width = "375" if is_uploaded_stem_img else "240"
    diagrams_html = "".join(
        f'<div class="diagram"><img src="{html.escape(u)}" width="{img_width}" /></div>'
        for u in images
    )
    stem_header = (
        f'<div><b>Câu {idx}.</b> <span class="badge">[ID: {short_id}]</span></div>'
        if is_uploaded_stem_img
        else f'<div><b>Câu {idx}.</b> {content} <span class="badge">[ID: {short_id}]</span></div>'
    )

    options_html = ""
    if q_type == "mcq":
        opts = [(k, _latex_to_html(str(v))) for k, v in options.items()]
        if len(opts) == 4:
            options_html = f"""
            <table class="mcq-grid">
              <tr>
                <td><b>{html.escape(opts[0][0])}.</b> {opts[0][1]}</td>
                <td><b>{html.escape(opts[1][0])}.</b> {opts[1][1]}</td>
              </tr>
              <tr>
                <td><b>{html.escape(opts[2][0])}.</b> {opts[2][1]}</td>
                <td><b>{html.escape(opts[3][0])}.</b> {opts[3][1]}</td>
              </tr>
            </table>"""
        else:
            items = "".join(f'<div class="opt"><b>{html.escape(k)}.</b> {v}</div>' for k, v in opts)
            options_html = f'<div class="opts">{items}</div>'
    elif q_type == "true_false":
        items = "".join(
            f'<div class="opt"><b>{html.escape(k)})</b> {_latex_to_html(str(v))}</div>'
            for k, v in options.items()
        )
        options_html = f'<div class="opts">{items}</div>'

    return f"""
    <div class="q-card">
      <table class="q-table">
        <tr>
          <td class="q-body">
            {stem_header}
            {diagrams_html}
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


def _render_story_to_doc(full_html: str) -> pymupdf.Document:
    story = pymupdf.Story(html=full_html)
    mediabox = pymupdf.paper_rect("a4")
    where = mediabox + (36, 32, -36, -42)
    buf = BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    more = True
    while more:
        dev = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(dev, None)
        writer.end_page()
    writer.close()
    return pymupdf.open(stream=buf.getvalue(), filetype="pdf")


def _build_exam_html(exam_data: dict[str, Any], total_exam_pages: int) -> str:
    exam_code = html.escape(str(exam_data.get("exam_code") or "001"))
    questions = exam_data.get("questions") or []

    sec1 = [q for q in questions if q.get("question_type") == "mcq"]
    sec2 = [q for q in questions if q.get("question_type") == "true_false"]
    sec3 = [q for q in questions if q.get("question_type") == "short_answer"]

    sections_html = ""
    if sec1:
        sections_html += (
            "<p class='sec-head'><b>PHẦN I. Thí sinh trả lời từ câu 1 đến câu 12. "
            "Mỗi câu hỏi thí sinh chỉ chọn một phương án.</b></p>"
        )
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec1))
    if sec2:
        sections_html += (
            "<p class='sec-head'><b>PHẦN II. Thí sinh trả lời từ câu 1 đến câu 4. "
            "Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.</b></p>"
        )
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec2))
    if sec3:
        sections_html += "<p class='sec-head'><b>PHẦN III. Thí sinh trả lời từ câu 1 đến câu 6.</b></p>"
        sections_html += "".join(_render_question_html(i + 1, q) for i, q in enumerate(sec3))

    return f"""
    <html>
    <head>
      <style>
        body {{ font-family: "Droid Sans Fallback", "DejaVu Sans", sans-serif; font-size: 10pt; color: #111827; line-height: 1.42; }}
        .moet-hdr {{ width: 100%; border-collapse: collapse; margin-bottom: 8pt; }}
        .moet-hdr td {{ vertical-align: top; text-align: center; font-size: 9.5pt; }}
        .cand-tbl {{ width: 100%; border-collapse: collapse; margin-bottom: 10pt; border-bottom: 1pt solid #111827; padding-bottom: 6pt; }}
        .cand-info {{ font-size: 9.5pt; vertical-align: middle; }}
        .code-box {{ border: 1.2pt solid #111827; padding: 4pt 8pt; text-align: center; font-weight: bold; font-size: 10pt; width: 95pt; }}
        .sec-head {{ margin: 10pt 0 6pt 0; font-size: 10pt; }}
        .q-card {{ margin-bottom: 6pt; padding-bottom: 4pt; border-bottom: 0.4pt solid #e5e7eb; }}
        .q-table {{ width: 100%; border-collapse: collapse; }}
        .q-body {{ vertical-align: top; padding-right: 6pt; }}
        .q-qr {{ width: 58pt; vertical-align: top; text-align: center; }}
        .qr-label {{ font-size: 7pt; font-weight: bold; color: #4338ca; margin-top: 1pt; }}
        .badge {{ font-size: 7.5pt; color: #4338ca; background: #eef2ff; padding: 0.5pt 3pt; }}
        .mcq-grid {{ width: 100%; border-collapse: collapse; margin-top: 3pt; }}
        .mcq-grid td {{ width: 50%; padding: 1.5pt 4pt 1.5pt 0; vertical-align: top; }}
        .opts {{ margin-top: 3pt; }}
        .opt {{ margin: 1.5pt 0; }}
        .diagram {{ margin: 5pt 0; text-align: center; }}
        .math-tbl {{ border-collapse: collapse; margin: 4pt 0; font-size: 9pt; }}
        .math-tbl td {{ border: 0.6pt solid #374151; padding: 2pt 6pt; text-align: center; }}
        .end-block {{ text-align: center; margin-top: 14pt; font-size: 9.5pt; }}
      </style>
    </head>
    <body>
      <table class="moet-hdr">
        <tr>
          <td style="width:45%;">
            <div>BỘ GIÁO DỤC VÀ ĐÀO TẠO</div>
            <div><b>ĐỀ THI THỬ TỐT NGHIỆP THPT</b></div>
            <div><i>(Đề thi có {total_exam_pages} trang)</i></div>
          </td>
          <td style="width:55%;">
            <div><b>KỲ THI TỐT NGHIỆP TRUNG HỌC PHỔ THÔNG</b></div>
            <div><b>Bài thi: TOÁN</b></div>
            <div><i>Thời gian làm bài: 90 phút, không kể thời gian phát đề</i></div>
          </td>
        </tr>
      </table>

      <table class="cand-tbl">
        <tr>
          <td class="cand-info">
            <div>Họ, tên thí sinh: ..........................................................................</div>
            <div>Số báo danh: ...............................................................................</div>
          </td>
          <td class="code-box">Mã đề thi: {exam_code}</td>
        </tr>
      </table>

      {sections_html}

      <div class="end-block">
        <div><b>-------------------- HẾT --------------------</b></div>
        <div>- Thí sinh không được sử dụng tài liệu;</div>
        <div>- Cán bộ coi thi không giải thích gì thêm.</div>
      </div>
    </body>
    </html>
    """


def _build_solutions_html(exam_data: dict[str, Any]) -> str:
    exam_code = html.escape(str(exam_data.get("exam_code") or "001"))
    questions = exam_data.get("questions") or []
    sec1 = [q for q in questions if q.get("question_type") == "mcq"]
    sec2 = [q for q in questions if q.get("question_type") == "true_false"]
    sec3 = [q for q in questions if q.get("question_type") == "short_answer"]

    quick_rows = []
    for i, q in enumerate(sec1, 1):
        ans = html.escape(str((q.get("answer") or {}).get("correct", "")))
        quick_rows.append(f"<b>I.{i}:</b> {ans}")
    for i, q in enumerate(sec2, 1):
        a = q.get("answer") or {}
        tf_str = " ".join(f"{k}){'Đ' if a.get(k) else 'S'}" for k in ("a", "b", "c", "d"))
        quick_rows.append(f"<b>II.{i}:</b> {tf_str}")
    for i, q in enumerate(sec3, 1):
        ans = html.escape(str((q.get("answer") or {}).get("value", "")))
        quick_rows.append(f"<b>III.{i}:</b> {ans}")

    sol_blocks = []
    for label, group in [("PHẦN I", sec1), ("PHẦN II", sec2), ("PHẦN III", sec3)]:
        if not group:
            continue
        sol_blocks.append(f"<h3>{label}</h3>")
        for i, q in enumerate(group, 1):
            sid = html.escape(str(q.get("short_id", "")))
            sol = _latex_to_html(str(q.get("solution_latex", "")))
            sol_blocks.append(f"<div class='sol-item'><b>Câu {i} [{sid}]:</b> {sol}</div>")

    return f"""
    <html>
    <head>
      <style>
        body {{ font-family: "Droid Sans Fallback", "DejaVu Sans", sans-serif; font-size: 9.8pt; color: #111827; line-height: 1.42; }}
        h2 {{ text-align: center; font-size: 12pt; margin-bottom: 10pt; }}
        h3 {{ font-size: 10.5pt; color: #312e81; margin: 10pt 0 4pt 0; }}
        .quick-box {{ border: 0.8pt solid #c7d2fe; background: #eef2ff; padding: 6pt 8pt; margin-bottom: 10pt; }}
        .sol-item {{ margin-bottom: 6pt; padding-bottom: 4pt; border-bottom: 0.4pt solid #e5e7eb; }}
        .math-tbl {{ border-collapse: collapse; margin: 4pt 0; font-size: 9pt; }}
        .math-tbl td {{ border: 0.6pt solid #374151; padding: 2pt 6pt; text-align: center; }}
      </style>
    </head>
    <body>
      <h2>ĐÁP ÁN VÀ HƯỚNG DẪN GIẢI CHI TIẾT - MÃ ĐỀ {exam_code}</h2>
      <div class="quick-box"><b>Bảng đáp án nhanh:</b> {' &nbsp;|&nbsp; '.join(quick_rows)}</div>
      {''.join(sol_blocks)}
    </body>
    </html>
    """


def export_exam_to_pdf(exam_data: dict[str, Any]) -> bytes:
    """Xuất đề thi 2 phần (Đề thi chuẩn Bộ GD&ĐT + Đáp án/Hướng dẫn giải trang mới) kèm ID & QR."""
    exam_code = str(exam_data.get("exam_code") or "001")

    # Pass 1: Đếm chính xác tổng số trang Y của riêng phần Đề thi
    pass1_doc = _render_story_to_doc(_build_exam_html(exam_data, total_exam_pages=1))
    total_exam_pages = len(pass1_doc)
    pass1_doc.close()

    # Pass 2: Render phần Đề thi với đúng (Đề thi có Y trang) và footer Trang X/Y - Mã đề thi
    exam_doc = _render_story_to_doc(_build_exam_html(exam_data, total_exam_pages=total_exam_pages))
    cjk_buffer = pymupdf.Font("cjk").buffer
    for i, page in enumerate(exam_doc):
        footer_text = f"Trang {i + 1}/{total_exam_pages} - Mã đề thi {exam_code}"
        rect = page.rect
        page.insert_font(fontname="cjk_vi", fontbuffer=cjk_buffer)
        page.insert_text(
            pymupdf.Point(rect.width / 2 - 68, rect.height - 18),
            footer_text,
            fontname="cjk_vi",
            fontsize=8.5,
            color=(0.3, 0.3, 0.35),
        )

    # Nửa cuối: Trang mới hoàn toàn cho Đáp án & Hướng dẫn giải chi tiết
    sol_doc = _render_story_to_doc(_build_solutions_html(exam_data))
    exam_doc.insert_pdf(sol_doc)
    sol_doc.close()

    out = exam_doc.tobytes(deflate=True)
    exam_doc.close()
    return out
