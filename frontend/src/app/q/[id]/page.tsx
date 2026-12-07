"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, Eye } from "lucide-react";
import { MathText } from "@/components/MathText";

interface QuestionData {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  options: Record<string, string>;
  topic?: string;
  difficulty?: string;
  qr_base64?: string;
}

interface CheckResult {
  is_correct: boolean;
  correct_answer: Record<string, unknown>;
  solution_latex: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function QuestionCheckContent() {
  const params = useParams<{ id: string }>();
  const shortId = decodeURIComponent(params.id || "").toUpperCase();

  const [question, setQuestion] = useState<QuestionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<string>("");
  const [tfAnswers, setTfAnswers] = useState<Record<string, boolean>>({});
  const [shortInput, setShortInput] = useState<string>("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shortId) return;
    setLoading(true);
    setResult(null);
    fetch(`${API_BASE}/api/questions/${encodeURIComponent(shortId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Không tìm thấy mã ID "${shortId}"`);
        return res.json();
      })
      .then((data) => {
        setQuestion(data);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [shortId]);

  const canSubmit =
    question?.question_type === "mcq"
      ? Boolean(selectedChoice)
      : question?.question_type === "true_false"
        ? Object.keys(tfAnswers).length === 4
        : Boolean(shortInput.trim());

  const handleCheck = async () => {
    if (!question) return;
    const userAnswer =
      question.question_type === "mcq"
        ? { choice: selectedChoice }
        : question.question_type === "true_false"
          ? tfAnswers
          : { value: shortInput.trim() };

    const res = await fetch(`${API_BASE}/api/questions/${encodeURIComponent(shortId)}/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_answer: userAnswer }),
    });
    if (res.ok) {
      setResult(await res.json());
    }
  };

  const handleRevealSolution = async () => {
    const res = await fetch(`${API_BASE}/api/questions/${encodeURIComponent(shortId)}/solution`);
    if (res.ok) {
      const data = await res.json();
      setResult({
        is_correct: true,
        correct_answer: data.answer,
        solution_latex: data.solution_latex,
      });
    }
  };

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-28 sm:pb-12">
      {/* Top sticky header cho mobile */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-slate-700 active:text-slate-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Tra cứu khác
          </Link>
          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold tracking-wide text-indigo-700">
            {shortId}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-5 sm:px-6">
        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Đang tải câu hỏi {shortId}...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {question && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            {/* Meta + QR */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="space-y-1">
                <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                  {question.question_type === "mcq"
                    ? "Trắc nghiệm 4 lựa chọn"
                    : question.question_type === "true_false"
                      ? "Đúng / Sai"
                      : "Trả lời ngắn"}
                </span>
                {question.topic && (
                  <p className="text-xs font-medium text-slate-500">{question.topic}</p>
                )}
              </div>
              {question.qr_base64 && (
                <img
                  src={question.qr_base64}
                  alt={`QR ${question.short_id}`}
                  className="h-12 w-12 shrink-0 rounded border border-slate-100"
                />
              )}
            </div>

            {/* Đề bài */}
            <div className="mt-4 text-[15px] leading-relaxed text-slate-900 sm:text-base">
              <MathText text={question.content_latex} />
            </div>

            {/* Phần trả lời theo từng loại câu hỏi */}
            {question.question_type === "mcq" && (
              <div className="mt-5 grid gap-2.5">
                {Object.entries(question.options).map(([key, val]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedChoice(key)}
                    className={`flex min-h-[48px] items-center gap-3 rounded-xl border p-3 text-left transition active:scale-[0.99] ${
                      selectedChoice === key
                        ? "border-indigo-600 bg-indigo-50/80 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selectedChoice === key
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {key}
                    </span>
                    <MathText text={val} className="text-sm leading-snug" />
                  </button>
                ))}
              </div>
            )}

            {question.question_type === "true_false" && (
              <div className="mt-5 space-y-2.5">
                {Object.entries(question.options).map(([key, val]) => (
                  <div
                    key={key}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-sm">
                      <strong className="mr-1.5 uppercase text-indigo-700">{key})</strong>
                      <MathText text={val} />
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {[true, false].map((boolVal) => (
                        <button
                          key={String(boolVal)}
                          type="button"
                          onClick={() => setTfAnswers((prev) => ({ ...prev, [key]: boolVal }))}
                          className={`min-h-[38px] min-w-[64px] rounded-lg border px-3 text-xs font-semibold transition ${
                            tfAnswers[key] === boolVal
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {boolVal ? "Đúng" : "Sai"}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {question.question_type === "short_answer" && (
              <div className="mt-5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Nhập đáp số của bạn
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={shortInput}
                  onChange={(e) => setShortInput(e.target.value)}
                  placeholder="Ví dụ: 12.5 hoặc 25/2"
                  className="mt-2 min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            )}

            {/* Kết quả & Lời giải chi tiết */}
            {result && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 font-semibold">
                  {result.is_correct ? (
                    <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" /> Chính xác!
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-rose-600">
                      <XCircle className="h-5 w-5" /> Chưa đúng (Đáp án:{" "}
                      {String(result.correct_answer.correct ?? result.correct_answer.value ?? "")})
                    </span>
                  )}
                </div>
                <div className="mt-3 border-t border-slate-200 pt-3 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  <strong className="mb-1.5 block text-slate-900">Lời giải chi tiết:</strong>
                  <MathText text={result.solution_latex} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar cho ngón tay cái trên iPhone */}
      {question && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur-md pb-safe">
          <div className="mx-auto flex max-w-2xl gap-2.5">
            <button
              type="button"
              onClick={handleCheck}
              disabled={!canSubmit}
              className="flex-1 min-h-[48px] rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.99] hover:bg-indigo-700 disabled:opacity-40"
            >
              Kiểm tra đáp án
            </button>
            <button
              type="button"
              onClick={handleRevealSolution}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 active:bg-slate-50"
            >
              <Eye className="h-4 w-4" />
              Lời giải
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function QuestionCheckPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          Đang tải câu hỏi...
        </main>
      }
    >
      <QuestionCheckContent />
    </Suspense>
  );
}
