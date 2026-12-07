"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Eye,
  Maximize2,
  X,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import QRCode from "qrcode";
import { MathText } from "@/components/MathText";
import { QuestionStem } from "@/components/QuestionStem";
import { getSupabaseBrowserClient } from "@/lib/supabase";

interface QuestionData {
  short_id: string;
  exam_id?: string | null;
  prev_short_id?: string | null;
  next_short_id?: string | null;
  question_index?: number | null;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  options: Record<string, string>;
  image_urls?: string[];
  topic?: string;
  difficulty?: string;
  is_ai_generated?: boolean;
  is_math_verified?: boolean;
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
  const searchParams = useSearchParams();
  const queryExamId = searchParams.get("examId");
  const shortId = decodeURIComponent(params.id || "").toUpperCase();

  const [question, setQuestion] = useState<QuestionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<string>("");
  const [tfAnswers, setTfAnswers] = useState<Record<string, boolean>>({});
  const [shortInput, setShortInput] = useState<string>("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [qrZoom, setQrZoom] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!shortId) return;
    let cancelled = false;
    setLoading(true);
    setResult(null);
    setSelectedChoice("");
    setTfAnswers({});
    setShortInput("");

    const loadQuestion = async () => {
      try {
        // Bỏ qua Supabase trực tiếp với mã mẫu M27-DEMO và dùng .maybeSingle() để không bao giờ gây lỗi 406
        const sb = shortId !== "M27-DEMO" ? getSupabaseBrowserClient() : null;
        if (sb) {
          const { data, error: sbError } = await sb
            .from("questions")
            .select(
              "id, short_id, question_type, content_latex, options, image_urls, topic, difficulty, is_ai_generated, is_math_verified"
            )
            .eq("short_id", shortId)
            .eq("is_public", true)
            .maybeSingle();

          if (!sbError && data) {
            let resolvedExamId = queryExamId;
            let prevSid: string | null = null;
            let nextSid: string | null = null;
            let qIndex: number | null = null;

            if (data.id) {
              const { data: eqRow } = await sb
                .from("exam_questions")
                .select("exam_id")
                .eq("question_id", data.id)
                .limit(1)
                .maybeSingle();
              if (eqRow?.exam_id) {
                resolvedExamId = resolvedExamId || eqRow.exam_id;
                const { data: siblings } = await sb
                  .from("exam_questions")
                  .select("section, order_index, questions(short_id)")
                  .eq("exam_id", eqRow.exam_id)
                  .order("section")
                  .order("order_index");
                if (siblings) {
                  const sids = siblings
                    .map((r: Record<string, unknown>) => {
                      const qObj = r.questions as { short_id?: string } | null;
                      return qObj?.short_id || null;
                    })
                    .filter(Boolean) as string[];
                  const pos = sids.indexOf(shortId);
                  if (pos >= 0) {
                    qIndex = pos + 1;
                    prevSid = pos > 0 ? sids[pos - 1] : null;
                    nextSid = pos < sids.length - 1 ? sids[pos + 1] : null;
                  }
                }
              }
            }

            const pageUrl =
              typeof window !== "undefined"
                ? window.location.href
                : `/q/${encodeURIComponent(shortId)}`;
            const qrDataUrl = await QRCode.toDataURL(pageUrl, {
              width: 240,
              margin: 3,
            });
            if (!cancelled) {
              setQuestion({
                short_id: data.short_id,
                exam_id: resolvedExamId,
                prev_short_id: prevSid,
                next_short_id: nextSid,
                question_index: qIndex,
                question_type: data.question_type,
                content_latex: data.content_latex,
                options: (data.options as Record<string, string>) || {},
                image_urls: (data.image_urls as string[]) || [],
                topic: data.topic,
                difficulty: data.difficulty,
                is_ai_generated: data.is_ai_generated,
                is_math_verified: data.is_math_verified,
                qr_base64: qrDataUrl,
              });
              setError(null);
            }
            return;
          }
        }

        const res = await fetch(
          `${API_BASE}/api/questions/${encodeURIComponent(shortId)}`
        );
        if (!res.ok) throw new Error(`Không tìm thấy câu hỏi với mã ID "${shortId}"`);
        const apiData = await res.json();
        if (!cancelled) {
          setQuestion(apiData);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : `Không tìm thấy câu hỏi với mã ID "${shortId}"`
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadQuestion();
    return () => {
      cancelled = true;
    };
  }, [shortId, queryExamId]);

  const canSubmit =
    question?.question_type === "mcq"
      ? Boolean(selectedChoice)
      : question?.question_type === "true_false"
        ? Object.keys(tfAnswers).length === 4
        : Boolean(shortInput.trim());

  const handleCheck = async () => {
    if (!question || checking) return;
    setChecking(true);
    try {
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
    } finally {
      setChecking(false);
    }
  };

  const handleRevealSolution = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const res = await fetch(`${API_BASE}/api/questions/${encodeURIComponent(shortId)}/solution`);
      if (res.ok) {
        const data = await res.json();
        setResult({
          is_correct: true,
          correct_answer: data.answer,
          solution_latex: data.solution_latex,
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleCopyId = async () => {
    try {
      const url = typeof window !== "undefined" ? window.location.href : shortId;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const backExamId = queryExamId || question?.exam_id || null;
  const examQuerySuffix = backExamId ? `?examId=${encodeURIComponent(backExamId)}` : "";
  const correctMcq = result ? String(result.correct_answer.correct ?? "").toUpperCase() : "";

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-28 sm:pb-14">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <Link
            href={backExamId ? `/exams/${encodeURIComponent(backExamId)}` : "/"}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            {backExamId ? "Về chi tiết đề" : "Tra cứu khác"}
          </Link>

          <div className="flex items-center gap-1.5">
            {question?.question_index && (
              <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                Câu {question.question_index}
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyId}
              aria-label="Sao chép link câu hỏi"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold tracking-wide text-blue-700 transition hover:bg-blue-100"
            >
              {shortId}
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-5 sm:px-6">
        {loading && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="grid gap-2">
              <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
            <p className="text-sm font-medium text-rose-700">{error}</p>
            <Link
              href="/"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-white px-4 text-xs font-semibold text-slate-800 shadow-2xs"
            >
              Về trang tra cứu
            </Link>
          </div>
        )}

        {question && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            {/* Meta + QR */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="space-y-1">
                <span className="inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold uppercase text-blue-700">
                  {question.question_type === "mcq"
                    ? "Phần I · Trắc nghiệm 4 lựa chọn"
                    : question.question_type === "true_false"
                      ? "Phần II · Đúng / Sai"
                      : "Phần III · Trả lời ngắn"}
                </span>
                {question.topic && (
                  <p className="text-xs font-medium text-slate-500">{question.topic}</p>
                )}
              </div>
              {question.qr_base64 && (
                <button
                  type="button"
                  onClick={() => setQrZoom(true)}
                  aria-label="Phóng to mã QR"
                  className="group flex shrink-0 flex-col items-center rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs transition hover:border-blue-400"
                >
                  <img
                    src={question.qr_base64}
                    alt={`QR ${question.short_id}`}
                    className="h-20 w-20 sm:h-24 sm:w-24"
                  />
                  <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600">
                    <Maximize2 className="h-3 w-3" /> Phóng to QR
                  </span>
                </button>
              )}
            </div>

            {/* Vùng đề dẫn (ưu tiên ảnh cắt gốc cho đề upload) */}
            <div className="mt-4">
              <QuestionStem
                shortId={question.short_id}
                contentLatex={question.content_latex}
                imageUrls={question.image_urls}
                isAiGenerated={question.is_ai_generated ?? true}
              />
            </div>

            {/* 4 lựa chọn A B C D */}
            {question.question_type === "mcq" && (
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {Object.entries(question.options).map(([key, val]) => {
                  const isSelected = selectedChoice === key;
                  const isRightOption = Boolean(result) && correctMcq === key.toUpperCase();
                  const isWrongSelected = Boolean(result) && isSelected && !isRightOption;

                  let cardClass = "border-slate-200 bg-white hover:border-slate-300";
                  let badgeClass = "bg-slate-100 text-slate-700";
                  if (isRightOption) {
                    cardClass = "border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500";
                    badgeClass = "bg-emerald-600 text-white";
                  } else if (isWrongSelected) {
                    cardClass = "border-rose-400 bg-rose-50/70 ring-1 ring-rose-400";
                    badgeClass = "bg-rose-600 text-white";
                  } else if (isSelected) {
                    cardClass = "border-blue-600 bg-blue-50/80 ring-1 ring-blue-600";
                    badgeClass = "bg-blue-600 text-white";
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedChoice(key)}
                      className={`flex min-h-[50px] items-center gap-3 rounded-xl border p-3 text-left transition active:scale-[0.99] ${cardClass}`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeClass}`}
                      >
                        {key}
                      </span>
                      <MathText text={val} className="text-sm leading-snug" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4 mệnh đề Đúng / Sai */}
            {question.question_type === "true_false" && (
              <div className="mt-5 space-y-2.5">
                {Object.entries(question.options).map(([key, val]) => {
                  const correctBool =
                    result && typeof result.correct_answer[key] === "boolean"
                      ? Boolean(result.correct_answer[key])
                      : null;
                  return (
                    <div
                      key={key}
                      className="flex flex-col gap-2.5 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="text-sm leading-relaxed">
                        <strong className="mr-1.5 uppercase text-blue-700">{key})</strong>
                        <MathText text={val} />
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {[true, false].map((boolVal) => {
                          const chosen = tfAnswers[key] === boolVal;
                          let btnStyle = "border-slate-200 bg-slate-50 text-slate-700";
                          if (correctBool !== null && correctBool === boolVal) {
                            btnStyle = "border-emerald-600 bg-emerald-600 text-white";
                          } else if (correctBool !== null && chosen && correctBool !== boolVal) {
                            btnStyle = "border-rose-500 bg-rose-500 text-white";
                          } else if (chosen) {
                            btnStyle = "border-blue-600 bg-blue-600 text-white";
                          }
                          return (
                            <button
                              key={String(boolVal)}
                              type="button"
                              onClick={() => setTfAnswers((prev) => ({ ...prev, [key]: boolVal }))}
                              className={`min-h-[38px] min-w-[66px] rounded-lg border px-3 text-xs font-semibold transition ${btnStyle}`}
                            >
                              {boolVal ? "Đúng" : "Sai"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Trả lời ngắn */}
            {question.question_type === "short_answer" && (
              <div className="mt-5">
                <label
                  htmlFor="short-ans-input"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Nhập đáp số (số nguyên, thập phân hoặc phân số)
                </label>
                <input
                  id="short-ans-input"
                  type="text"
                  inputMode="decimal"
                  value={shortInput}
                  onChange={(e) => setShortInput(e.target.value)}
                  placeholder="Ví dụ: 12,5 hoặc 25/2"
                  className="mt-2 min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-semibold outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
                />
              </div>
            )}

            {/* Kết quả & Lời giải chi tiết */}
            {result && (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 sm:p-5">
                <div className="flex items-center gap-2 font-bold">
                  {result.is_correct ? (
                    <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" /> Chính xác!
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-rose-600">
                      <XCircle className="h-5 w-5" /> Chưa đúng — Đáp án đúng:{" "}
                      {question.question_type === "true_false"
                        ? (["a", "b", "c", "d"] as const)
                            .map((k) => `${k})${result.correct_answer[k] ? "Đ" : "S"}`)
                            .join(" · ")
                        : String(result.correct_answer.correct ?? result.correct_answer.value ?? "")}
                    </span>
                  )}
                </div>
                <div className="mt-3 border-t border-slate-200 pt-3 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  <strong className="mb-1.5 block text-slate-900">Lời giải chi tiết:</strong>
                  <MathText text={result.solution_latex} />
                </div>
              </div>
            )}

            {/* Điều hướng Câu trước / Câu tiếp trong cùng đề */}
            {(question.prev_short_id || question.next_short_id) && (
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                {question.prev_short_id ? (
                  <Link
                    href={`/q/${encodeURIComponent(question.prev_short_id)}${examQuerySuffix}`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ChevronLeft className="h-4 w-4" /> Câu trước
                  </Link>
                ) : (
                  <span />
                )}
                {question.next_short_id ? (
                  <Link
                    href={`/q/${encodeURIComponent(question.next_short_id)}${examQuerySuffix}`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Câu tiếp <ChevronRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <span />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      {question && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur-md pb-safe">
          <div className="mx-auto flex max-w-2xl gap-2.5">
            <button
              type="button"
              onClick={handleCheck}
              disabled={!canSubmit || checking}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-40"
            >
              {checking && <Loader2 className="h-4 w-4 animate-spin" />}
              Kiểm tra đáp án
            </button>
            <button
              type="button"
              onClick={handleRevealSolution}
              disabled={checking}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Eye className="h-4 w-4" />
              Lời giải
            </button>
          </div>
        </div>
      )}

      {/* Modal phóng to QR */}
      {qrZoom && question?.qr_base64 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Mã QR phóng to"
          onClick={() => setQrZoom(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-blue-700">{question.short_id}</span>
              <button
                type="button"
                onClick={() => setQrZoom(false)}
                aria-label="Đóng mã QR"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={question.qr_base64}
              alt={`QR ${question.short_id}`}
              className="mx-auto mt-3 h-60 w-60 rounded-xl border border-slate-100"
            />
            <p className="mt-3 text-xs text-slate-500">Quét mã để mở nhanh câu hỏi này</p>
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
