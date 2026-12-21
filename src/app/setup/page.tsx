"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, AlertTriangle, Lock } from "lucide-react";

export default function InitialSetupPage() {
  const [status, setStatus] = useState<{
    loading: boolean;
    configured: boolean;
    initialized: boolean;
    message?: string;
  }>({ loading: true, configured: false, initialized: false });

  const [adminName, setAdminName] = useState("Administrator Almadinah");
  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminPassword, setAdminPassword] = useState("AdminCBT2026!");
  const [createDemo, setCreateDemo] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAccounts, setCreatedAccounts] = useState<
    { role: string; username: string; password: string }[] | null
  >(null);

  useEffect(() => {
    fetch("/api/setup/init")
      .then((r) => r.json())
      .then((j) =>
        setStatus({
          loading: false,
          configured: Boolean(j.configured),
          initialized: Boolean(j.initialized),
          message: j.message || j.error,
        })
      )
      .catch(() =>
        setStatus({
          loading: false,
          configured: false,
          initialized: false,
          message: "Gagal memeriksa status server.",
        })
      );
  }, []);

  async function handleInit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/setup/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          admin_name: adminName,
          admin_username: adminUsername,
          admin_password: adminPassword,
          create_demo_accounts: createDemo,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal membuat akun awal.");
        return;
      }
      setCreatedAccounts(json.accounts);
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-navy-800 px-6 py-5 text-white flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-amber-300 shrink-0" />
          <div>
            <h1 className="text-lg font-bold">Aktivasi Awal ALMADINAH SECURE CBT</h1>
            <p className="text-xs text-navy-200">
              Pembuatan akun Administrator pertama (hanya dapat dijalankan satu kali)
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {status.loading ? (
            <p className="text-sm text-slate-600 text-center py-6">
              Memeriksa koneksi database Supabase...
            </p>
          ) : createdAccounts ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <CheckCircle2 className="h-6 w-6" />
                Akun Awal Berhasil Dibuat!
              </div>
              <p className="text-sm text-slate-600">
                Catat kredensial di bawah ini. Halaman setup kini otomatis terkunci demi keamanan.
              </p>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden text-sm">
                {createdAccounts.map((acc) => (
                  <div key={acc.username} className="p-3 bg-slate-50 flex justify-between gap-2">
                    <span className="font-semibold text-navy-900">{acc.role}</span>
                    <span className="font-mono text-xs">
                      {acc.username} / <strong>{acc.password}</strong>
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-navy-800 bg-navy-50 p-3 rounded-lg border border-navy-200">
                Token ujian demo siap pakai: <strong className="font-mono">ALM202</strong>
              </p>
              <Link
                href="/login"
                className="block w-full text-center py-3 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-sm"
              >
                Lanjut ke Halaman Login →
              </Link>
            </div>
          ) : !status.configured ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-5 w-5" /> Environment Variables Belum Terpasang
              </div>
              <p>{status.message}</p>
              <p className="text-xs">
                Pastikan <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, dan{" "}
                <code>SUPABASE_SERVICE_ROLE_KEY</code> sudah diisi di Vercel Project Settings.
              </p>
            </div>
          ) : status.initialized ? (
            <div className="text-center space-y-4 py-4">
              <Lock className="h-10 w-10 text-navy-800 mx-auto" />
              <h2 className="font-bold text-navy-900">Aplikasi Sudah Diaktifkan</h2>
              <p className="text-sm text-slate-600">
                Akun administrator sudah tersedia sehingga halaman setup ini dikunci.
              </p>
              <Link
                href="/login"
                className="inline-block px-6 py-2.5 rounded-xl bg-navy-800 text-white font-semibold text-sm"
              >
                Masuk ke Halaman Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleInit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Administrator
                </label>
                <input
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username Admin
                </label>
                <input
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Admin (min. 8 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createDemo}
                  onChange={(e) => setCreateDemo(e.target.checked)}
                />
                Sekalian buat akun demo Proktor (<code>proktor01</code>) & Siswa (<code>siswa001</code>)
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-sm"
              >
                {submitting ? "Membuat Akun..." : "Buat Akun Admin & Aktifkan Aplikasi"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
