"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Upload,
  Sparkles,
  QrCode,
  Camera,
  Share,
  FolderOpen,
  X,
  Clock,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { QrScannerModal } from "@/components/QrScannerModal";

const RECENT_KEY = "examcheck_recent_ids";

export default function HomePage() {
  const [questionId, setQuestionId] = useState("M27-DEMO");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>(["M27-DEMO"]);
  const router = useRouter();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) {
        setRecentIds(saved.slice(0, 5));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveAndOpenId = useCallback(
    (rawId: string) => {
      const cleaned = rawId.trim().toUpperCase();
      if (!cleaned) return;
      try {
        const prev = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
        const list = Array.isArray(prev) ? prev : [];
        const next = [cleaned, ...list.filter((x: string) => x !== cleaned)].slice(0, 5);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      router.push(`/q/${encodeURIComponent(cleaned)}`);
    },
    [router]
  );

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    saveAndOpenId(questionId);
  };

  const handleQrDetected = useCallback(
    (detectedId: string) => {
      setScannerOpen(false);
      saveAndOpenId(detectedId);
    },
    [saveAndOpenId]
  );

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-safe">
      <AppHeader />

      <div className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-12">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-blue-50/40 p-5 shadow-sm sm:p-8">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <QrCode className="h-3.5 w-3.5" />
              Chuẩn Cấu Trúc THPTQG Mới (GDPT 2018)
            </span>
            <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Tra cứu bài tập &amp; Lời giải theo ID
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Nhập mã ID in trên đề hoặc mở camera quét QR để làm thử, chấm điểm tự động và xem lời giải chi tiết từng bước.
            </p>
          </div>

          {/* Search & Scan Form */}
          <form onSubmit={handleLookup} className="mx-auto mt-6 max-w-xl space-y-3">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-3 py-1.5 shadow-2xs transition focus-within:border-blue-600 focus-within:ring-3 focus-within:ring-blue-100">
              <Search className="h-5 w-5 shrink-0 text-slate-400" />
              <input
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Mã ID câu hỏi"
                value={questionId}
                onChange={(e) => setQuestionId(e.target.value)}
                placeholder="Nhập mã ID (VD: M27-DEMO)..."
                className="min-h-[44px] w-full bg-transparent px-1 text-base font-bold uppercase tracking-wider text-slate-900 outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
              />
              {questionId && (
                <button
                  type="button"
                  onClick={() => setQuestionId("")}
                  aria-label="Xóa mã đang nhập"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="submit"
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99]"
              >
                <Search className="h-4 w-4" />
                Kiểm tra ID
              </button>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 active:scale-[0.99]"
              >
                <Camera className="h-4 w-4" />
                Quét mã QR
              </button>
            </div>
          </form>

          {/* Recent IDs */}
          {recentIds.length > 0 && (
            <div className="mx-auto mt-4 flex max-w-xl flex-wrap items-center justify-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" /> Gần đây:
              </span>
              {recentIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => saveAndOpenId(id)}
                  className="min-h-[28px] rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                >
                  {id}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Bento Feature Cards */}
        <section className="mt-6 grid gap-3.5 sm:grid-cols-2 sm:gap-4">
          <Link
            href="/upload"
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-blue-300 hover:shadow-sm active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Upload className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-slate-900">
                Upload &amp; Cắt ảnh đề PDF
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Tự động cắt ảnh sắc nét vùng đề dẫn 22 câu hỏi, bóc 4 lựa chọn A/B/C/D và lấy lời giải từ cuối đề.
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Giữ 100% hình vẽ &amp; bảng biến thiên gốc
            </div>
          </Link>

          <Link
            href="/generate"
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-blue-300 hover:shadow-sm active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Sparkles className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-slate-900">
                Sinh đề chuẩn Bộ GD&amp;ĐT (12+4+6)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Biên soạn đề mới hoặc biến thể RAG có kiểm chứng SymPy, xuất PDF hành chính kèm ID &amp; QR từng câu.
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Đúng chuẩn ma trận &amp; đáp án chi tiết
            </div>
          </Link>

          <Link
            href="/exams"
            className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-blue-300 hover:shadow-sm active:scale-[0.99] sm:col-span-2"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kho đề &amp; Phòng thi thử 90 phút
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Quản lý đề riêng theo tài khoản, làm bài trực tuyến chấm điểm thang 10 chuẩn Bộ GD&amp;ĐT và tải PDF.
                </p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
          </Link>
        </section>

        {/* PWA Install Tip */}
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/75 p-3.5 text-xs text-slate-600">
          <Share className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <p className="leading-relaxed">
            <strong className="text-slate-800">Cài đặt lên iPhone:</strong> Mở bằng Safari → bấm{" "}
            <strong className="text-slate-800">Chia sẻ</strong> → chọn{" "}
            <strong className="text-slate-800">Thêm vào MH chính</strong> để mở toàn màn hình như ứng dụng gốc.
          </p>
        </div>
      </div>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </main>
  );
}
