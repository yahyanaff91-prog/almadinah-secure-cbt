"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  GraduationCap,
  UserCog,
  Eye,
  Lock,
  AlertTriangle,
  MonitorCheck,
} from "lucide-react";

type LoginTab = "student" | "proctor" | "admin";

export default function LoginPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LoginTab>("student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSeb, setIsSeb] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    setIsSeb(ua.includes("seb/") || ua.includes("safeexambrowser"));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          expectedRole: activeTab,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk ke sistem.");
        return;
      }

      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.");
    } finally {
      setLoading(false);
    }
  }

  const tabs: { id: LoginTab; label: string; icon: React.ReactNode }[] = [
    { id: "student", label: "Siswa", icon: <GraduationCap className="h-4 w-4" /> },
    { id: "proctor", label: "Proktor / Pengawas", icon: <Eye className="h-4 w-4" /> },
    { id: "admin", label: "Admin / Guru", icon: <UserCog className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Top Institutional Bar */}
      <header className="bg-navy-800 text-white border-b-4 border-amber-400">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
              <ShieldCheck className="h-7 w-7 text-amber-300" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-wide">
                ALMADINAH SECURE CBT
              </h1>
              <p className="text-xs text-navy-200">
                Sistem Ujian Sekolah Berbasis Komputer • Standar Keamanan TKA
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium ${
                isSeb
                  ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                  : "bg-white/10 text-navy-100 border border-white/20"
              }`}
            >
              <MonitorCheck className="h-3.5 w-3.5" />
              {isSeb ? "Safe Exam Browser Terdeteksi" : "Mode Browser Standar"}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-navy-800 px-6 py-5 text-white">
            <h2 className="text-lg font-semibold">Masuk Portal Ujian</h2>
            <p className="text-sm text-navy-200 mt-0.5">
              Pilih peran akun dan masukkan kredensial Anda.
            </p>
          </div>

          {/* Role Switcher */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setError(null);
                }}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-3 px-2 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? "border-navy-800 text-navy-800 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="identifier"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                {activeTab === "student"
                  ? "Username / NIS Siswa"
                  : "Username atau Email"}
              </label>
              <input
                id="identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  activeTab === "student"
                    ? "Contoh: siswa001 atau 2026001"
                    : "Masukkan username atau email"
                }
                className="w-full px-4 py-3 text-base rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-navy-700 focus:border-navy-700"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Kata Sandi (Password)
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full px-4 py-3 text-base rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-navy-700 focus:border-navy-700"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 bg-navy-800 hover:bg-navy-700 disabled:bg-slate-400 text-white font-semibold rounded-lg text-base flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Lock className="h-4 w-4" />
              {loading ? "Memverifikasi Akun..." : "Masuk ke Aplikasi"}
            </button>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              <p className="font-medium text-slate-600">Ketentuan Keamanan Ujian:</p>
              <p>
                • Satu akun hanya dapat aktif pada satu sesi perangkat secara bersamaan.
              </p>
              <p>
                • Ujian dilaksanakan dalam mode layar penuh (Fullscreen) dan seluruh aktivitas tercatat otomatis.
              </p>
            </div>
          </form>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 border-t border-slate-200 bg-white">
        © {new Date().getFullYear()} ALMADINAH SECURE CBT • Platform Evaluasi Pendidikan Digital
      </footer>
    </div>
  );
}
