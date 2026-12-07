"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, ExternalLink, CheckCircle2, Trash2 } from "lucide-react";
import { MathText } from "@/components/MathText";
import { SafeImage } from "@/components/SafeImage";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { getAuthHeaders } from "@/lib/supabase";

interface ExamQuestionItem {
  short_id: string;
  question_type: "mcq" | "true_false" | "short_answer";
  content_latex: string;
  image_urls?: string[];
  topic?: string;
  is_math_verified?: boolean;
  section?: number;
  order_index?: number;
}

interface ExamDetail {
  exam_id: string;
  title: string;
  source_type?: string;
  school_or_source?: string | null;
  questions: ExamQuestionItem[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function ExamDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const examId = decodeURIComponent(params.id || "");

  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-safe">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <Link
            href="/exams"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Kho đề
          </Link>
          {exam && (
            <div className="flex items-center gap-2">
              <a
                href={`${API_BASE}/api/exams/${encodeURIComponent(exam.exam_id)}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-4 w-4" />
                Tải PDF
              </a>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                aria-label="Xóa đề thi"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-rose-600 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-5 sm:px-6">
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
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{exam.title}</h1>
              <p className="mt-1 text-xs text-slate-500">
                {exam.questions.length} câu hỏi · Bấm vào mã ID từng câu để làm thử &amp; xem lời giải
              </p>
            </div>

            {exam.questions.map((q, idx) => (
              <div
                key={q.short_id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/q/${encodeURIComponent(q.short_id)}?examId=${encodeURIComponent(exam.exam_id)}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      Câu {idx + 1} · {q.short_id}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    {q.is_math_verified && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> SymPy
                      </span>
                    )}
                    {q.topic && <span className="text-xs text-slate-500">{q.topic}</span>}
                  </div>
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
          </div>
        )}
      </div>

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
