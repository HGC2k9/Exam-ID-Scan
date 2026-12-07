"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Upload,
  FileText,
  Loader2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Play,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { MathText } from "@/components/MathText";
import { QuestionStem } from "@/components/QuestionStem";
import { getAuthHeaders } from "@/lib/supabase";

interface ExtractedQuestion {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  options?: Record<string, string>;
  image_urls?: string[];
  topic?: string;
  is_ai_generated?: boolean;
}

interface UploadResult {
  exam_id: string | null;
  title: string;
  pages_processed: number;
  total_questions: number;
  questions: ExtractedQuestion[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function UploadExamPage() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Vui lòng chọn file PDF đề thi.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) formData.append("title", title.trim());
      if (source.trim()) formData.append("school_or_source", source.trim());

      const authHeaders = await getAuthHeaders();
      const res = await fetch(`${API_BASE}/api/exams/upload`, {
        method: "POST",
        headers: authHeaders,
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Không thể tách đề PDF.");
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi xử lý PDF.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-safe">
      <AppHeader />

      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Upload &amp; Cắt ảnh tách đề PDF
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            AI tự động cắt ảnh sắc nét vùng đề dẫn của 22 câu hỏi, tách riêng 4 lựa chọn A/B/C/D và ghép đáp án cuối đề.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
        >
          <div>
            <label htmlFor="pdf-file" className="block text-sm font-bold text-slate-800">
              File đề thi (.pdf có đáp án cuối đề)
            </label>
            <label
              htmlFor="pdf-file"
              className={`mt-2 flex min-h-[120px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${
                file
                  ? "border-blue-400 bg-blue-50/40"
                  : "border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30"
              }`}
            >
              <Upload className="h-6 w-6 text-blue-600" />
              <span className="mt-2 text-sm font-semibold text-slate-800 break-all">
                {file
                  ? `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`
                  : "Chạm để chọn file PDF từ máy tính / iPhone"}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Giữ nguyên 100% hình vẽ, đồ thị, bảng biến thiên gốc bằng ảnh cắt chuẩn Retina
              </span>
              <input
                id="pdf-file"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="exam-title"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Tên đề thi (tùy chọn)
              </label>
              <input
                id="exam-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Đề thi thử THPT 2027 - Lê Thánh Tông"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="exam-source"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Nguồn / Trường (tùy chọn)
              </label>
              <input
                id="exam-source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="VD: toanmath.com / Sở GD&ĐT Phú Thọ"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang cắt ảnh câu hỏi &amp; ghép đáp án song song...
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                Tách 22 câu hỏi &amp; Cấp mã ID
              </>
            )}
          </button>
        </form>

        {result && (
          <section className="mt-6 space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-sm text-emerald-950">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <strong className="block">{result.title}</strong>
                  <span className="text-xs text-emerald-800">
                    Đã tách {result.total_questions} câu hỏi ({result.pages_processed} trang) kèm ảnh đề &amp; lời giải.
                  </span>
                </div>
              </div>
              {result.exam_id && (
                <Link
                  href={`/exams/${encodeURIComponent(result.exam_id)}`}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm"
                >
                  <Play className="h-3.5 w-3.5" /> Mở phòng làm đề
                </Link>
              )}
            </div>

            {result.questions.map((q, idx) => (
              <div
                key={q.short_id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                      Câu {idx + 1} · {q.short_id}
                    </span>
                    {q.topic && <span className="text-xs text-slate-500">{q.topic}</span>}
                  </div>
                  <Link
                    href={
                      result.exam_id
                        ? `/q/${q.short_id}?examId=${encodeURIComponent(result.exam_id)}`
                        : `/q/${q.short_id}`
                    }
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Làm câu này <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <QuestionStem
                  shortId={q.short_id}
                  contentLatex={q.content_latex}
                  imageUrls={q.image_urls}
                  isAiGenerated={q.is_ai_generated ?? false}
                />

                {q.question_type === "mcq" && q.options && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(q.options).map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800"
                      >
                        <strong className="mr-1 text-blue-700">{k}.</strong>
                        <MathText text={v} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
