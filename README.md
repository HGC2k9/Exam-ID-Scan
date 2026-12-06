# ExamCheck & THPTQG 2025+ Generator

Ứng dụng tra cứu bài tập theo **Mã ID / QR Code** và sinh đề thi thử **THPTQG chương trình mới (GDPT 2018: 12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn)**.

## Cấu trúc thư mục

```text
ExamSourses/
├── THPT_2027/          # Kho 23 đề PDF Toán 12 (2026-2027) đã tải
├── supabase/
│   └── schema.sql      # PostgreSQL + pgvector schema, RLS & hàm match_questions
├── backend/            # Python FastAPI (tách PDF, SymPy, RAG, QR, xuất PDF)
│   ├── app/
│   │   ├── core/config.py
│   │   ├── models/schemas.py
│   │   ├── routers/
│   │   │   ├── questions.py
│   │   │   └── exams.py
│   │   ├── services/
│   │   │   ├── id_generator.py
│   │   │   └── qr_service.py
│   │   └── main.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/           # Next.js (App Router) + Tailwind + KaTeX
    └── src/
        ├── app/
        │   ├── page.tsx         # Trang tra cứu ID
        │   └── q/[id]/page.tsx  # Trang làm thử & xem lời giải theo ID
        └── components/
            └── MathText.tsx     # Render công thức LaTeX bằng KaTeX
```

## Chạy thử nhanh (Local)

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/docs` (có sẵn câu mẫu `M27-DEMO`).

### 2. Frontend (Next.js)
```bash
cd frontend
npm run dev
```
Mở `http://localhost:3000` và thử tra cứu mã `M27-DEMO`.

### 3. Supabase
Chạy toàn bộ nội dung file `supabase/schema.sql` trong **SQL Editor** của Supabase project.
