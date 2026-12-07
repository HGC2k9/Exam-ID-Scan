"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Upload, Sparkles, QrCode, Camera, Share, FolderOpen, LogIn, LogOut, User } from "lucide-react";
import { QrScannerModal } from "@/components/QrScannerModal";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function HomePage() {
  const [questionId, setQuestionId] = useState("M27-DEMO");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });
  }, []);

  const handleLogout = async () => {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    await sb.auth.signOut();
    setUserEmail(null);
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = questionId.trim().toUpperCase();
    if (cleaned) {
      router.push(`/q/${encodeURIComponent(cleaned)}`);
    }
  };

  const handleQrDetected = useCallback(
    (detectedId: string) => {
      setScannerOpen(false);
      router.push(`/q/${encodeURIComponent(detectedId)}`);
    },
    [router]
  );

  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 pt-safe pb-safe">
      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-12">
        {/* Top Auth Bar */}
        <div className="mb-5 flex items-center justify-end">
          {userEmail ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm">
              <User className="h-3.5 w-3.5 text-indigo-600" />
              <span className="max-w-[160px] truncate font-medium">{userEmail}</span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Đăng xuất"
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-200"
              >
                <LogOut className="h-3 w-3" /> Thoát
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-indigo-300"
            >
              <LogIn className="h-3.5 w-3.5 text-indigo-600" />
              Đăng nhập / Tạo tài khoản
            </Link>
          )}
        </div>

        {/* Header */}
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <QrCode className="h-3.5 w-3.5" />
            THPTQG Chuẩn Chương Trình Mới
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Tra cứu bài tập & Lời giải
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Nhập mã ID in trên đề hoặc quét mã QR để làm thử và xem lời giải chi tiết.
          </p>
        </div>

        {/* Form tra cứu ID + Nút Quét QR (Mobile-first cho iPhone) */}
        <form onSubmit={handleLookup} className="mt-7 space-y-3">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
            <Search className="ml-2.5 h-5 w-5 shrink-0 text-slate-400" />
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={questionId}
              onChange={(e) => setQuestionId(e.target.value)}
              placeholder="Nhập mã ID (VD: M27-DEMO)"
              className="min-h-[44px] w-full bg-transparent px-1 text-base font-semibold uppercase tracking-wider outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="submit"
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] hover:bg-indigo-700"
            >
              <Search className="h-4 w-4" />
              Kiểm tra ID
            </button>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700 transition active:scale-[0.99] hover:bg-indigo-100"
            >
              <Camera className="h-4 w-4" />
              Quét mã QR
            </button>
          </div>
        </form>

        {/* Hướng dẫn cài PWA trên iPhone */}
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/80 p-3.5 text-xs text-slate-600">
          <Share className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <p className="leading-relaxed">
            <strong className="text-slate-800">Cài lên iPhone:</strong> Mở bằng Safari → bấm nút{" "}
            <strong className="text-slate-800">Chia sẻ</strong> → chọn{" "}
            <strong className="text-slate-800">Thêm vào MH chính</strong> để dùng như app thật.
          </p>
        </div>

        {/* 2 luồng tính năng chính */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
          <Link
            href="/upload"
            className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 active:scale-[0.99]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Upload className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-base font-semibold">Upload đề PDF</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Tự động tách từng câu hỏi, chuyển công thức sang LaTeX, cắt hình vẽ và cấp mã ID + QR riêng.
            </p>
          </Link>

          <Link
            href="/generate"
            className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 active:scale-[0.99]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-base font-semibold">Sinh đề chuẩn 12 + 4 + 6</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Tạo đề thi thử THPTQG mới từ kho câu hỏi hoặc AI biến thể có kiểm chứng SymPy, xuất PDF kèm QR.
            </p>
          </Link>

          <Link
            href="/exams"
            className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 active:scale-[0.99] sm:col-span-2"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Kho đề đã lưu</h2>
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                  Xem lại đề đã upload hoặc đã sinh, mở nhanh ID từng câu và tải PDF kèm QR.
                </p>
              </div>
            </div>
          </Link>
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
