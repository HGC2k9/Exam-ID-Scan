"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Upload, FileText, Loader2, ExternalLink, AlertCircle } from "lucide-react";
import { MathText } from "@/components/MathText";
import { getAuthHeaders } from "@/lib/supabase";

interface ExtractedQuestion {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  topic?: string;
  difficulty?: string;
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
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Trang chủ
          </Link>
          <span className="text-sm font-semibold text-slate-900">Upload đề PDF</span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div>
            <label htmlFor="pdf-file" className="block text-sm font-semibold text-slate-800">
              Chọn file đề thi (.pdf)
            </label>
            <label
              htmlFor="pdf-file"
              className="mt-2 flex min-h-[112px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40"
            >
              <Upload className="h-6 w-6 text-indigo-600" />
              <span className="mt-2 text-sm font-medium text-slate-700 break-all">
                {file ? file.name : "Bấm để chọn file PDF từ máy / iPhone"}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Tự động tách 3 dạng câu hỏi, chuyển LaTeX, cắt hình &amp; cấp mã ID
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

          <div>
            <label htmlFor="exam-title" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Tên đề thi (tùy chọn)
            </label>
            <input
              id="exam-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đề thi thử THPT 2027 - Lê Thánh Tông"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="exam-source" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Nguồn / Trường (tùy chọn)
            </label>
            <input
              id="exam-source"
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="VD: toanmath.com / Sở GD&ĐT Phú Thọ"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            />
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
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang tách câu hỏi bằng AI...
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                Tách đề &amp; Cấp mã ID
              </>
            )}
          </button>
        </form>

        {result && (
          <section className="mt-6 space-y-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <strong>{result.title}</strong> — Đã tách{" "}
              <strong>{result.total_questions}</strong> câu hỏi ({result.pages_processed} trang).
            </div>

            {result.questions.map((q, idx) => (
              <div
                key={q.short_id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
                      Câu {idx + 1} · {q.short_id}
                    </span>
                    {q.topic && (
                      <span className="text-xs text-slate-500">{q.topic}</span>
                    )}
                  </div>
                  <Link
                    href={
                      result.exam_id
                        ? `/q/${q.short_id}?examId=${encodeURIComponent(result.exam_id)}`
                        : `/q/${q.short_id}`
                    }
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Mở <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="mt-2.5 text-sm leading-relaxed text-slate-800">
                  <MathText text={q.content_latex} />
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
