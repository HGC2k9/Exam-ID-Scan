"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Download,
  Loader2,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  Play,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { QuestionStem } from "@/components/QuestionStem";
import { getAuthHeaders } from "@/lib/supabase";

interface GeneratedQuestion {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  image_urls?: string[];
  topic?: string;
  is_math_verified: boolean;
  is_ai_generated?: boolean;
}

interface GeneratedExam {
  exam_id: string;
  title: string;
  mode: string;
  total_questions: number;
  questions: GeneratedQuestion[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const QUICK_TOPICS = [
  "Khảo sát hàm số",
  "Nguyên hàm - Tích phân",
  "Hình không gian Oxyz",
  "Xác suất có điều kiện & Bayes",
  "Thống kê ghép nhóm",
  "Mũ & Logarit",
];

export default function GenerateExamPage() {
  const [title, setTitle] = useState("Đề thi thử Tốt nghiệp THPT 2027 - Môn Toán");
  const [examCode, setExamCode] = useState("001");
  const [mode, setMode] = useState<"hybrid" | "variation" | "ai_new">("hybrid");
  const [topicsText, setTopicsText] = useState("");
  const [mcqCount, setMcqCount] = useState(12);
  const [tfCount, setTfCount] = useState(4);
  const [saCount, setSaCount] = useState(6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exam, setExam] = useState<GeneratedExam | null>(null);

  const toggleQuickTopic = (topic: string) => {
    const current = topicsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const next = current.includes(topic)
      ? current.filter((t) => t !== topic)
      : [...current, topic];
    setTopicsText(next.join(", "));
  };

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
      <AppHeader />

      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Biên soạn đề chuẩn Bộ GD&amp;ĐT (12 + 4 + 6)
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Sinh đề mới hoặc biến thể RAG theo đúng quy chuẩn hành chính, kiểm chứng toán học SymPy và xuất PDF kèm ID &amp; QR.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-3">
              <label
                htmlFor="gen-title"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Tiêu đề đề thi
              </label>
              <input
                id="gen-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>
            <div>
              <label
                htmlFor="gen-code"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Mã đề thi
              </label>
              <input
                id="gen-code"
                type="text"
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                placeholder="001"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-bold outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="gen-mode"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Chế độ biên soạn
            </label>
            <select
              id="gen-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as "hybrid" | "variation" | "ai_new")}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            >
              <option value="hybrid">Hybrid — Biến thể kho đề + Sáng tạo mới chuẩn GDPT 2018</option>
              <option value="variation">Variation — Đổi số liệu &amp; mô hình từ kho đề RAG</option>
              <option value="ai_new">AI New — Sáng tạo mới 100% bám sát ma trận Bộ GD&amp;ĐT</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="gen-topics"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Chuyên đề trọng tâm (bỏ trống = phủ toàn diện ma trận THPTQG)
            </label>
            <input
              id="gen-topics"
              type="text"
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              placeholder="VD: Khảo sát hàm số, Nguyên hàm - Tích phân, Oxyz"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_TOPICS.map((t) => {
                const selected = topicsText.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleQuickTopic(t)}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-0.5 text-xs font-medium transition ${
                      selected
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    + {t}
                  </button>
                );
              })}
            </div>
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base font-semibold outline-none focus:border-blue-600"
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base font-semibold outline-none focus:border-blue-600"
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base font-semibold outline-none focus:border-blue-600"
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
                Đang biên soạn đề &amp; kiểm chứng SymPy...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Sinh đề chuẩn Bộ GD&amp;ĐT
              </>
            )}
          </button>
        </form>

        {exam && (
          <section className="mt-6 space-y-3.5">
            <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-blue-950">
                <strong className="block">{exam.title}</strong>
                <span className="text-xs text-blue-800">
                  Đã tạo {exam.total_questions} câu hỏi · Sẵn sàng thi thử hoặc in PDF kèm QR
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/exams/${encodeURIComponent(exam.exam_id)}`}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-semibold text-blue-700 shadow-2xs hover:bg-blue-50 sm:text-sm"
                >
                  <Play className="h-3.5 w-3.5" /> Làm bài online
                </Link>
                <a
                  href={`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 sm:text-sm"
                >
                  <Download className="h-4 w-4" />
                  Tải PDF Bộ GD&amp;ĐT
                </a>
              </div>
            </div>

            {exam.questions.map((q, idx) => (
              <div
                key={q.short_id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                      Câu {idx + 1} · {q.short_id}
                    </span>
                    {q.is_math_verified && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> SymPy Verified
                      </span>
                    )}
                    {q.topic && <span className="text-xs text-slate-500">{q.topic}</span>}
                  </div>
                  <Link
                    href={`/q/${q.short_id}?examId=${encodeURIComponent(exam.exam_id)}`}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Mở <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <QuestionStem
                  shortId={q.short_id}
                  contentLatex={q.content_latex}
                  imageUrls={q.image_urls}
                  isAiGenerated={q.is_ai_generated ?? true}
                />
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
