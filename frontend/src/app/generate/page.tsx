"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  Download,
  Loader2,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import { SafeImage } from "@/components/SafeImage";
import { getAuthHeaders } from "@/lib/supabase";

interface GeneratedQuestion {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  image_urls?: string[];
  topic?: string;
  is_math_verified: boolean;
}

interface GeneratedExam {
  exam_id: string;
  title: string;
  mode: string;
  total_questions: number;
  questions: GeneratedQuestion[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function GenerateExamPage() {
  const [title, setTitle] = useState("Đề thi thử THPTQG 2027 - Toán (Chuẩn GDPT 2018)");
  const [examCode, setExamCode] = useState("001");
  const [mode, setMode] = useState<"hybrid" | "variation" | "ai_new">("hybrid");
  const [topicsText, setTopicsText] = useState("");
  const [mcqCount, setMcqCount] = useState(12);
  const [tfCount, setTfCount] = useState(4);
  const [saCount, setSaCount] = useState(6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exam, setExam] = useState<GeneratedExam | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setExam(null);

    try {
      const topics = topicsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const authHeaders = await getAuthHeaders();
      const res = await fetch(`${API_BASE}/api/exams/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          title: title.trim() || "Đề thi thử THPTQG 2027 - Toán",
          exam_code: examCode.trim() || "001",
          mode,
          topics,
          mcq_count: mcqCount,
          true_false_count: tfCount,
          short_answer_count: saCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Không thể sinh đề thi.");
      }
      setExam(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi sinh đề.");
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
          <span className="text-sm font-semibold text-slate-900">Sinh đề 12 + 4 + 6</span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="gen-title" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tiêu đề đề thi
              </label>
              <input
                id="gen-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label htmlFor="gen-code" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Mã đề thi
              </label>
              <input
                id="gen-code"
                type="text"
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                placeholder="001"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-semibold outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gen-mode" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Chế độ sinh đề
            </label>
            <select
              id="gen-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as "hybrid" | "variation" | "ai_new")}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            >
              <option value="hybrid">Hybrid (Biến thể kho đề + AI sáng tạo mới)</option>
              <option value="variation">Variation (Biến thể số liệu từ kho RAG)</option>
              <option value="ai_new">AI New (Sinh mới 100% tham khảo RAG)</option>
            </select>
          </div>

          <div>
            <label htmlFor="gen-topics" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Chuyên đề trọng tâm (cách nhau dấu phẩy, bỏ trống = tổng hợp)
            </label>
            <input
              id="gen-topics"
              type="text"
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              placeholder="VD: Hàm số, Tích phân, Oxyz, Xác suất"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="cnt-mcq" className="block text-xs font-semibold text-slate-600">
                Phần I (MCQ)
              </label>
              <input
                id="cnt-mcq"
                type="number"
                min={0}
                max={20}
                value={mcqCount}
                onChange={(e) => setMcqCount(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label htmlFor="cnt-tf" className="block text-xs font-semibold text-slate-600">
                Phần II (Đ/S)
              </label>
              <input
                id="cnt-tf"
                type="number"
                min={0}
                max={10}
                value={tfCount}
                onChange={(e) => setTfCount(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label htmlFor="cnt-sa" className="block text-xs font-semibold text-slate-600">
                Phần III (Ngắn)
              </label>
              <input
                id="cnt-sa"
                type="number"
                min={0}
                max={12}
                value={saCount}
                onChange={(e) => setSaCount(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-indigo-600"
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
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang sinh đề &amp; kiểm chứng SymPy...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Sinh đề chuẩn THPTQG
              </>
            )}
          </button>
        </form>

        {exam && (
          <section className="mt-6 space-y-3">
            <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-indigo-950">
                <strong className="block">{exam.title}</strong>
                <span>Tổng {exam.total_questions} câu hỏi đã cấp ID &amp; QR</span>
              </div>
              <a
                href={`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-4 w-4" />
                Tải PDF kèm ID &amp; QR
              </a>
            </div>

            {exam.questions.map((q, idx) => (
              <div
                key={q.short_id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
                      Câu {idx + 1} · {q.short_id}
                    </span>
                    {q.is_math_verified && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> SymPy Verified
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/q/${q.short_id}?examId=${encodeURIComponent(exam.exam_id)}`}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Mở <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="mt-2.5 text-sm leading-relaxed text-slate-800">
                  <MathText text={q.content_latex} />
                </div>
                {q.image_urls && q.image_urls.length > 0 && (
                  <div className="mt-3 flex justify-center">
                    <SafeImage
                      src={q.image_urls[0]}
                      alt={`Hình minh họa ${q.short_id}`}
                      className="max-h-56 w-auto rounded-xl border border-slate-200 bg-white p-1.5"
                    />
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
