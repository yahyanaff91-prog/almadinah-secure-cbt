"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  School,
  BookOpen,
  FileQuestion,
  CalendarClock,
  KeyRound,
  MonitorPlay,
  BarChart3,
  ShieldAlert,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from "lucide-react";

interface AdminShellProps {
  userName: string;
  userRole: string;
  children: React.ReactNode;
}

const ADMIN_MENUS = [
  { href: "/admin", label: "1. Dashboard", icon: LayoutDashboard },
  { href: "/admin/students", label: "2. Data Siswa", icon: Users },
  { href: "/admin/teachers", label: "3. Data Guru", icon: UserCheck },
  { href: "/admin/classes", label: "4. Data Kelas", icon: School },
  { href: "/admin/subjects", label: "5. Mata Pelajaran", icon: BookOpen },
  { href: "/admin/questions", label: "6. Bank Soal", icon: FileQuestion },
  { href: "/admin/exams", label: "7. Jadwal Ujian", icon: CalendarClock },
  { href: "/admin/tokens", label: "8. Manajemen Token", icon: KeyRound },
  { href: "/admin/monitoring", label: "9. Monitoring Ujian", icon: MonitorPlay },
  { href: "/admin/results", label: "10. Rekap Nilai", icon: BarChart3 },
  { href: "/admin/violations", label: "11. Laporan Pelanggaran", icon: ShieldAlert },
  { href: "/admin/settings", label: "12. Pengaturan Aplikasi", icon: Settings },
];

export default function AdminShell({
  userName,
  userRole,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-navy-800 text-white flex flex-col transition-transform lg:translate-x-0 lg:static no-print ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-navy-700">
          <Link href="/admin" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
              <ShieldCheck className="h-5 w-5 text-amber-300" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wide">ALMADINAH CBT</div>
              <div className="text-[11px] text-navy-200">Panel Administrasi</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-navy-200 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {ADMIN_MENUS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-navy-100 hover:bg-navy-700 hover:text-white"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-navy-800" : "text-navy-300"}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-navy-700">
          <div className="px-3 py-2 mb-2 rounded-lg bg-navy-900/60">
            <div className="text-xs text-navy-300 uppercase tracking-wider">
              {userRole}
            </div>
            <div className="text-sm font-semibold truncate">{userName}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-sm font-medium transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-navy-800 hidden sm:inline">
              ALMADINAH SECURE CBT — Sistem Ujian Sekolah Terstandar TKA
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/proctor"
              className="text-xs sm:text-sm font-medium px-3 py-1.5 rounded-lg border border-navy-200 text-navy-800 hover:bg-navy-50"
            >
              Mode Proktor
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
