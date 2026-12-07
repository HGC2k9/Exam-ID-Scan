"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QrCode, FolderOpen, Upload, Sparkles, LogIn, LogOut, User } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const NAV_ITEMS = [
  { href: "/", label: "Tra cứu", icon: QrCode },
  { href: "/exams", label: "Kho đề", icon: FolderOpen },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/generate", label: "Sinh đề", icon: Sparkles },
];

export function AppHeader() {
  const pathname = usePathname();
  const [userEmail, setUserEmail] = useState<string | null>(null);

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

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-[38px] items-center gap-2 font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <QrCode className="h-4 w-4" />
          </span>
          <span className="text-sm sm:text-base">ExamCheck</span>
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 sm:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                  active
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          {userEmail ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
              <User className="h-3.5 w-3.5 text-blue-600 shrink-0" />
              <span className="max-w-[110px] truncate font-medium">{userEmail}</span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Đăng xuất"
                className="inline-flex min-h-[26px] items-center gap-1 rounded-full bg-white px-2 py-0.5 font-semibold text-slate-700 shadow-2xs hover:bg-slate-100"
              >
                <LogOut className="h-3 w-3" />
                <span className="hidden sm:inline">Thoát</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
            >
              <LogIn className="h-3.5 w-3.5 text-blue-600" />
              <span>Tài khoản</span>
            </Link>
          )}
        </div>
      </div>

      {/* Thanh điều hướng phụ gọn trên Mobile portrait */}
      <nav
        aria-label="Điều hướng di động"
        className="grid grid-cols-4 gap-1 border-t border-slate-100 bg-slate-50/70 px-2 py-1.5 sm:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold transition ${
                active
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
