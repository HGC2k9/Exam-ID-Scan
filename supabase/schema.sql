-- =============================================================================
-- ExamCheck & THPTQG 2025+ Generator - Supabase PostgreSQL Schema
-- =============================================================================

-- Enable required extensions
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type exam_source_type as enum ('upload', 'generated');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type question_type as enum ('mcq', 'true_false', 'short_answer');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type difficulty_level as enum ('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao');
exception
  when duplicate_object then null;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Exams Table (Đề thi gốc upload hoặc đề do AI sinh chuẩn THPTQG mới)
-- -----------------------------------------------------------------------------
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_type exam_source_type not null default 'upload',
  school_or_source text,                 -- VD: "THPT Lê Thánh Tông - TP HCM"
  exam_year integer default 2027,
  curriculum text not null default 'GDPT_2018',
  original_pdf_url text,                 -- Link file PDF gốc trên Supabase Storage
  exported_pdf_url text,                 -- Link file PDF đã gắn ID + QR
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Questions Table (Kho câu hỏi với Short ID duy nhất)
-- -----------------------------------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  short_id varchar(16) not null unique,  -- Mã tra cứu ngắn gọn, VD: "M27-8A3F"
  question_type question_type not null,  -- 'mcq' | 'true_false' | 'short_answer'

  -- Nội dung câu hỏi & lời giải (LaTeX + Markdown)
  content_latex text not null,
  -- Cấu trúc options:
  --   mcq:          {"A": "...", "B": "...", "C": "...", "D": "..."}
  --   true_false:   {"a": "...", "b": "...", "c": "...", "d": "..."}
  --   short_answer: {}
  options jsonb not null default '{}'::jsonb,

  -- Cấu trúc answer:
  --   mcq:          {"correct": "A"}
  --   true_false:   {"a": true, "b": false, "c": true, "d": false}
  --   short_answer: {"value": "12.5", "alternatives": ["25/2"]}
  answer jsonb not null,
  solution_latex text not null,

  -- Hình ảnh minh họa đã crop từ PDF (mảng URL trên Storage)
  image_urls jsonb not null default '[]'::jsonb,

  -- Phân loại theo chương trình GDPT 2018
  grade integer check (grade in (10, 11, 12)) default 12,
  topic text,                            -- VD: "Hàm số", "Tích phân", "Oxyz", "Xác suất"
  difficulty difficulty_level default 'thong_hieu',

  -- Nguồn gốc & kiểm chứng
  parent_question_id uuid references public.questions(id) on delete set null, -- Nếu là biến thể từ câu gốc
  is_ai_generated boolean not null default false,
  is_math_verified boolean not null default false, -- Đã verify bằng SymPy/Python hoặc giáo viên
  is_public boolean not null default true,

  -- Vector embedding cho RAG tìm câu tương tự / sinh đề
  embedding vector(768),

  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_questions_short_id on public.questions (short_id);
create index if not exists idx_questions_topic_diff on public.questions (topic, difficulty, question_type);
create index if not exists idx_questions_embedding on public.questions
  using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- -----------------------------------------------------------------------------
-- 4. Exam <-> Questions Join Table (Cấu trúc 12 MCQ + 4 Đúng/Sai + 6 Trả lời ngắn)
-- -----------------------------------------------------------------------------
create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  section integer not null check (section in (1, 2, 3)), -- 1: MCQ, 2: Đúng/Sai, 3: Trả lời ngắn
  order_index integer not null,
  unique (exam_id, question_id),
  unique (exam_id, section, order_index)
);

create index if not exists idx_exam_questions_exam_id on public.exam_questions (exam_id, section, order_index);

-- -----------------------------------------------------------------------------
-- 5. Question Check Attempts (Lịch sử học sinh làm thử & check ID)
-- -----------------------------------------------------------------------------
create table if not exists public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_answer jsonb not null,
  is_correct boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_attempts_question_id on public.question_attempts (question_id);

-- -----------------------------------------------------------------------------
-- 6. RAG Similarity Search Function
-- -----------------------------------------------------------------------------
create or replace function public.match_questions(
  query_embedding vector(768),
  match_threshold float default 0.7,
  match_count int default 5,
  filter_type question_type default null
)
returns table (
  id uuid,
  short_id varchar(16),
  question_type question_type,
  content_latex text,
  options jsonb,
  answer jsonb,
  solution_latex text,
  topic text,
  difficulty difficulty_level,
  similarity float
)
language sql stable
as $$
  select
    q.id,
    q.short_id,
    q.question_type,
    q.content_latex,
    q.options,
    q.answer,
    q.solution_latex,
    q.topic,
    q.difficulty,
    1 - (q.embedding <=> query_embedding) as similarity
  from public.questions q
  where q.embedding is not null
    and (filter_type is null or q.question_type = filter_type)
    and 1 - (q.embedding <=> query_embedding) >= match_threshold
  order by q.embedding <=> query_embedding
  limit match_count;
$$;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.exam_questions enable row level security;
alter table public.question_attempts enable row level security;

-- Public read cho câu hỏi công khai (phục vụ tra cứu nhanh bằng ID/QR)
create policy "Public can view public questions"
  on public.questions for select
  using (is_public = true or auth.uid() = created_by);

create policy "Authenticated users can insert questions"
  on public.questions for insert
  to authenticated
  with check (auth.uid() = created_by);

create policy "Owners can update their questions"
  on public.questions for update
  to authenticated
  using (auth.uid() = created_by);

create policy "Public can view exams"
  on public.exams for select
  using (true);

create policy "Authenticated users can insert exams"
  on public.exams for insert
  to authenticated
  with check (auth.uid() = created_by);

create policy "Public can view exam_questions"
  on public.exam_questions for select
  using (true);

create policy "Anyone can log anonymous or user attempts"
  on public.question_attempts for insert
  with check (true);
