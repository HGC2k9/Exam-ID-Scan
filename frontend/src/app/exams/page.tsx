"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Download,
  ExternalLink,
  Calendar,
  FileText,
  Sparkles,
  Trash2,
  Search,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { getAuthHeaders } from "@/lib/supabase";

interface ExamSummary {
  id: string;
  title: string;
  source_type: "upload" | "generated";
  school_or_source?: string | null;
  exam_year?: number | null;
  created_at?: string | null;
  question_count: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function formatDate(iso?: string | null): string {
  if (!iso) return "Vừa tạo";
  try {
    return new Date(iso).toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default function ExamsListPage() {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [sourceFilter, setSourceFilter] = useState<"all" | "upload" | "generated">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ExamSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`${API_BASE}/api/exams/${encodeURIComponent(pendingDelete.id)}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok) throw new Error("Không thể xóa đề thi.");
      setExams((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi xóa đề.");
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const qs = sourceFilter === "all" ? "" : `?source_type=${sourceFilter}`;
    getAuthHeaders()
      .then((authHeaders) => fetch(`${API_BASE}/api/exams${qs}`, { headers: authHeaders }))
      .then(async (res) => {
        if (!res.ok) throw new Error("Không tải được danh sách kho đề.");
        return res.json();
      })
      .then((data) => {
        setExams(data.exams || []);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Lỗi tải kho đề."))
      .finally(() => setLoading(false));
  }, [sourceFilter]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.school_or_source || "").toLowerCase().includes(q)
    );
  }, [exams, searchQuery]);

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-safe">
      <AppHeader />

      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Kho đề đã lưu
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Chọn đề để làm thử 90 phút trực tuyến, tra cứu ID từng câu hoặc xuất PDF kèm QR.
            </p>
          </div>
        </div>

        {/* Tìm kiếm + Bộ lọc nguồn đề */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1 shadow-2xs focus-within:border-blue-600">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              aria-label="Tìm kiếm đề thi"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên đề hoặc trường/sở..."
              className="min-h-[40px] w-full bg-transparent text-base outline-none"
            />
          </div>

          <div className="flex gap-2">
            {[
              { key: "all", label: "Tất cả" },
              { key: "upload", label: "Đã upload" },
              { key: "generated", label: "AI sinh" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSourceFilter(tab.key as "all" | "upload" | "generated")}
                className={`min-h-[40px] flex-1 rounded-xl border px-3 text-xs font-semibold transition sm:text-sm ${
                  sourceFilter === tab.key
                    ? "border-blue-600 bg-blue-600 text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="mt-5 space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-4" />
            ))}
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && !error && filteredExams.length === 0 && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <FolderOpen className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-700">
              {searchQuery ? "Không tìm thấy đề phù hợp." : "Chưa có đề nào trong kho."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link
                href="/upload"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Upload đề PDF
              </Link>
              <Link
                href="/generate"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sinh đề 12+4+6
              </Link>
            </div>
          </div>
        )}

        {!loading && filteredExams.length > 0 && (
          <div className="mt-5 space-y-3">
            {filteredExams.map((exam) => (
              <div
                key={exam.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      exam.source_type === "upload"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {exam.source_type === "upload" ? (
                      <>
                        <FileText className="h-3 w-3" /> Đề Upload
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" /> Đề AI Sinh
                      </>
                    )}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {exam.question_count} câu
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Calendar className="h-3 w-3" />
                    {formatDate(exam.created_at)}
                  </span>
                </div>

                <h2 className="mt-2 text-base font-bold text-slate-900 leading-snug">
                  {exam.title}
                </h2>
                {exam.school_or_source && (
                  <p className="mt-1 text-xs text-slate-500">{exam.school_or_source}</p>
                )}

                <div className="mt-3.5 flex gap-2">
                  <Link
                    href={`/exams/${encodeURIComponent(exam.id)}`}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 sm:text-sm"
                  >
                    Xem &amp; Làm đề <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <a
                    href={`${API_BASE}/api/exams/${encodeURIComponent(exam.id)}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                  >
                    <Download className="h-4 w-4" />
                    PDF
                  </a>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(exam)}
                    aria-label={`Xóa đề ${exam.title}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title || ""}
        deleting={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
