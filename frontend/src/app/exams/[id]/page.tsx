"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  CheckCircle2,
  Trash2,
  Play,
  BookOpen,
  Clock,
  Award,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import { QuestionStem } from "@/components/QuestionStem";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { getAuthHeaders } from "@/lib/supabase";

interface ExamQuestionItem {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  options?: Record<string, string>;
  image_urls?: string[];
  topic?: string;
  is_ai_generated?: boolean;
  is_math_verified?: boolean;
  section?: number;
  order_index?: number;
}

interface ExamDetail {
  exam_id: string;
  exam_code?: string;
  title: string;
  source_type?: string;
  school_or_source?: string | null;
  questions: ExamQuestionItem[];
}

interface QuestionGradeItem {
  is_correct: boolean;
  earned_points: number;
  max_points: number;
  correct_answer: Record<string, unknown>;
  solution_latex: string;
}

interface GradeSummary {
  total_score: number;
  max_score: number;
  correct_full_count: number;
  total_questions: number;
  results: Record<string, QuestionGradeItem>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function ExamDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const examId = decodeURIComponent(params.id || "");

  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Chế độ làm bài trực tuyến 90 phút
  const [practiceMode, setPracticeMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(90 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [userAnswers, setUserAnswers] = useState<Record<string, Record<string, unknown>>>({});
  const [grading, setGrading] = useState(false);
  const [gradeReport, setGradeReport] = useState<GradeSummary | null>(null);

  useEffect(() => {
    if (!examId) return;
    setLoading(true);
    fetch(`${API_BASE}/api/exams/${encodeURIComponent(examId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Không tìm thấy đề thi này.");
        return res.json();
      })
      .then((data) => {
        setExam(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Lỗi tải đề thi."))
      .finally(() => setLoading(false));
  }, [examId]);

  useEffect(() => {
    if (!practiceMode || !timerRunning || gradeReport) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [practiceMode, timerRunning, gradeReport]);

  const handleConfirmDelete = async () => {
    if (!exam) return;
    setDeleting(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok) throw new Error("Không thể xóa đề thi.");
      router.push("/exams");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi xóa đề.");
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const setMcqAnswer = (sid: string, choice: string) => {
    if (gradeReport) return;
    setUserAnswers((prev) => ({ ...prev, [sid]: { choice } }));
  };

  const setTfAnswer = (sid: string, subKey: string, val: boolean) => {
    if (gradeReport) return;
    setUserAnswers((prev) => ({
      ...prev,
      [sid]: { ...(prev[sid] || {}), [subKey]: val },
    }));
  };

  const setShortAnswer = (sid: string, value: string) => {
    if (gradeReport) return;
    setUserAnswers((prev) => ({ ...prev, [sid]: { value } }));
  };

  const handleSubmitExam = async () => {
    if (!exam || grading) return;
    setGrading(true);
    setTimerRunning(false);
    try {
      const res = await fetch(`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: userAnswers }),
      });
      if (!res.ok) throw new Error("Không thể chấm điểm lúc này.");
      setGradeReport(await res.json());
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi chấm điểm.");
    } finally {
      setGrading(false);
    }
  };

  const handleResetPractice = () => {
    setUserAnswers({});
    setGradeReport(null);
    setSecondsLeft(90 * 60);
    setTimerRunning(true);
  };

  const answeredCount = Object.keys(userAnswers).length;
  const sec1 = (exam?.questions || []).filter((q) => q.question_type === "mcq");
  const sec2 = (exam?.questions || []).filter((q) => q.question_type === "true_false");
  const sec3 = (exam?.questions || []).filter((q) => q.question_type === "short_answer");

  const renderQuestionCard = (q: ExamQuestionItem, localIdx: number) => {
    const uAns = userAnswers[q.short_id] || {};
    const qGrade = gradeReport?.results?.[q.short_id];
    const opts = q.options || {};

    return (
      <div
        key={q.short_id}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
              Câu {localIdx} · {q.short_id}
            </span>
            {q.is_math_verified && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> SymPy
              </span>
            )}
            {q.topic && <span className="text-xs text-slate-500">{q.topic}</span>}
          </div>

          <div className="flex items-center gap-2">
            {qGrade && (
              <span
                className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${
                  qGrade.earned_points === qGrade.max_points
                    ? "bg-emerald-100 text-emerald-800"
                    : qGrade.earned_points > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-700"
                }`}
              >
                +{qGrade.earned_points}/{qGrade.max_points}đ
              </span>
            )}
            <Link
              href={`/q/${encodeURIComponent(q.short_id)}?examId=${encodeURIComponent(exam!.exam_id)}`}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Chi tiết <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <QuestionStem
          shortId={q.short_id}
          contentLatex={q.content_latex}
          imageUrls={q.image_urls}
          isAiGenerated={q.is_ai_generated ?? exam?.source_type !== "upload"}
        />

        {/* Options hiển thị cả ở chế độ Xem lẫn chế độ Làm bài */}
        {q.question_type === "mcq" && Object.keys(opts).length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {Object.entries(opts).map(([k, v]) => {
              const selected = uAns.choice === k;
              const isRight =
                qGrade && String(qGrade.correct_answer.correct ?? "").toUpperCase() === k.toUpperCase();
              const isWrong = qGrade && selected && !isRight;

              let cls = "border-slate-200 bg-slate-50/50";
              if (isRight) cls = "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500";
              else if (isWrong) cls = "border-rose-400 bg-rose-50 ring-1 ring-rose-400";
              else if (selected) cls = "border-blue-600 bg-blue-50 ring-1 ring-blue-600";

              return practiceMode ? (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMcqAnswer(q.short_id, k)}
                  className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border p-2.5 text-left text-sm transition ${cls}`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      selected || isRight ? "bg-blue-600 text-white" : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    {k}
                  </span>
                  <MathText text={v} />
                </button>
              ) : (
                <div
                  key={k}
                  className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-sm"
                >
                  <strong className="text-blue-700">{k}.</strong>
                  <MathText text={v} />
                </div>
              );
            })}
          </div>
        )}

        {q.question_type === "true_false" && Object.keys(opts).length > 0 && (
          <div className="mt-4 space-y-2">
            {Object.entries(opts).map(([k, v]) => {
              const correctBool =
                qGrade && typeof qGrade.correct_answer[k] === "boolean"
                  ? Boolean(qGrade.correct_answer[k])
                  : null;
              return (
                <div
                  key={k}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/40 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <strong className="mr-1.5 text-blue-700">{k})</strong>
                    <MathText text={v} />
                  </div>
                  {practiceMode && (
                    <div className="flex shrink-0 gap-1.5">
                      {[true, false].map((bv) => {
                        const chosen = uAns[k] === bv;
                        let bCls = "border-slate-200 bg-white text-slate-700";
                        if (correctBool !== null && correctBool === bv) {
                          bCls = "border-emerald-600 bg-emerald-600 text-white";
                        } else if (correctBool !== null && chosen && correctBool !== bv) {
                          bCls = "border-rose-500 bg-rose-500 text-white";
                        } else if (chosen) {
                          bCls = "border-blue-600 bg-blue-600 text-white";
                        }
                        return (
                          <button
                            key={String(bv)}
                            type="button"
                            onClick={() => setTfAnswer(q.short_id, k, bv)}
                            className={`min-h-[36px] min-w-[60px] rounded-lg border px-2.5 text-xs font-semibold ${bCls}`}
                          >
                            {bv ? "Đúng" : "Sai"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {q.question_type === "short_answer" && practiceMode && (
          <div className="mt-4">
            <input
              type="text"
              inputMode="decimal"
              disabled={Boolean(gradeReport)}
              value={String(uAns.value ?? "")}
              onChange={(e) => setShortAnswer(q.short_id, e.target.value)}
              placeholder="Nhập đáp số (VD: 12,5 hoặc 25/2)..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base font-semibold outline-none focus:border-blue-600"
            />
          </div>
        )}

        {qGrade && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
            <div className="font-bold text-slate-900">
              Đáp án chuẩn:{" "}
              <span className="text-blue-700">
                {q.question_type === "true_false"
                  ? (["a", "b", "c", "d"] as const)
                      .map((k) => `${k})${qGrade.correct_answer[k] ? "Đ" : "S"}`)
                      .join(" · ")
                  : String(qGrade.correct_answer.correct ?? qGrade.correct_answer.value ?? "")}
              </span>
            </div>
            {qGrade.solution_latex && (
              <div className="mt-2 border-t border-slate-200 pt-2 text-slate-700 whitespace-pre-line">
                <MathText text={qGrade.solution_latex} />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-24">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <Link
            href="/exams"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Kho đề
          </Link>

          {exam && (
            <div className="flex items-center gap-2">
              {practiceMode && !gradeReport && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800">
                  <Clock className="h-3.5 w-3.5" />
                  {formatTimer(secondsLeft)}
                </span>
              )}
              <a
                href={`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </a>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                aria-label="Xóa đề thi"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-rose-600 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Đang tải chi tiết đề thi...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {exam && (
          <div className="space-y-5">
            {/* Banner thông tin đề & Chuyển chế độ Xem / Thi thử 90 phút */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">{exam.title}</h1>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Tổng {exam.questions.length} câu hỏi · Phần I ({sec1.length}) · Phần II ({sec2.length}) · Phần III ({sec3.length})
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !practiceMode;
                    setPracticeMode(next);
                    if (next && !gradeReport) setTimerRunning(true);
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-semibold transition sm:text-sm ${
                    practiceMode
                      ? "border border-slate-200 bg-slate-100 text-slate-800"
                      : "bg-blue-600 text-white shadow-xs hover:bg-blue-700"
                  }`}
                >
                  {practiceMode ? (
                    <>
                      <BookOpen className="h-4 w-4" /> Chuyển về chế độ Xem đề
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" /> Làm cả đề &amp; Chấm điểm (90 phút)
                    </>
                  )}
                </button>

                {practiceMode && gradeReport && (
                  <button
                    type="button"
                    onClick={handleResetPractice}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-700 sm:text-sm"
                  >
                    <RotateCcw className="h-4 w-4" /> Làm lại đề này
                  </button>
                )}
              </div>
            </div>

            {/* Bảng kết quả chấm điểm chuẩn Bộ GD&ĐT */}
            {gradeReport && (
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                    <Award className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                      Kết quả chấm chuẩn Bộ GD&amp;ĐT
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900">
                      {gradeReport.total_score} / {gradeReport.max_score} điểm
                    </p>
                    <p className="text-xs text-slate-600">
                      Đúng trọn vẹn {gradeReport.correct_full_count}/{gradeReport.total_questions} câu · Xem đáp án &amp; lời giải bên dưới
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* PHẦN I */}
            {sec1.length > 0 && (
              <section className="space-y-3">
                <h2 className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-blue-900 sm:text-sm">
                  PHẦN I. Trắc nghiệm 4 phương án lựa chọn ({sec1.length} câu · 0,25đ/câu)
                </h2>
                {sec1.map((q, i) => renderQuestionCard(q, i + 1))}
              </section>
            )}

            {/* PHẦN II */}
            {sec2.length > 0 && (
              <section className="space-y-3">
                <h2 className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-blue-900 sm:text-sm">
                  PHẦN II. Trắc nghiệm Đúng / Sai ({sec2.length} câu · tối đa 1,0đ/câu)
                </h2>
                {sec2.map((q, i) => renderQuestionCard(q, i + 1))}
              </section>
            )}

            {/* PHẦN III */}
            {sec3.length > 0 && (
              <section className="space-y-3">
                <h2 className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-blue-900 sm:text-sm">
                  PHẦN III. Trắc nghiệm Trả lời ngắn ({sec3.length} câu · 0,5đ/câu)
                </h2>
                {sec3.map((q, i) => renderQuestionCard(q, i + 1))}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Thanh nộp bài cố định ở dưới khi đang Thi thử */}
      {exam && practiceMode && !gradeReport && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur-md pb-safe">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="text-xs font-semibold text-slate-600 sm:text-sm">
              Đã trả lời:{" "}
              <strong className="text-blue-700">
                {answeredCount}/{exam.questions.length}
              </strong>
            </div>
            <button
              type="button"
              disabled={grading}
              onClick={handleSubmitExam}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              {grading && <Loader2 className="h-4 w-4 animate-spin" />}
              Nộp bài &amp; Chấm điểm
            </button>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={confirmOpen}
        title={exam?.title || ""}
        deleting={deleting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}

export default function ExamDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          Đang tải đề thi...
        </main>
      }
    >
      <ExamDetailContent />
    </Suspense>
  );
}
