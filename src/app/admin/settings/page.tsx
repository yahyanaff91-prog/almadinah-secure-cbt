"use client";

import React, { useEffect, useState } from "react";
import { Save, Shield, Info } from "lucide-react";
import type { AppSettingsRecord } from "@/lib/exam/types";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AppSettingsRecord>({
    id: 1,
    school_name: "ALMADINAH SECURE CBT",
    school_subtitle: "Sistem Ujian Sekolah Berbasis Komputer SD & SMP",
    school_logo_url: "",
    academic_year: "2026/2027",
    show_score_default: false,
    allow_kiosk_mode: true,
    seb_download_url: "https://safeexambrowser.org/download_en.html",
    warning_threshold: 3,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((j) => {
        if (j.data) setSettings(j.data);
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setMessage("Pengaturan aplikasi berhasil disimpan.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Pengaturan Aplikasi</h1>
        <p className="text-sm text-slate-600">
          Konfigurasi identitas sekolah, tampilan nilai, dan integrasi perangkat Kiosk / Safe Exam Browser.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg bg-navy-50 border border-navy-200 text-navy-900 text-sm font-medium">
          {message}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Sekolah / Aplikasi
            </label>
            <input
              required
              value={settings.school_name}
              onChange={(e) =>
                setSettings({ ...settings, school_name: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Ajaran Aktif
            </label>
            <input
              required
              value={settings.academic_year}
              onChange={(e) =>
                setSettings({ ...settings, academic_year: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subjudul / Deskripsi Instansi
            </label>
            <input
              value={settings.school_subtitle}
              onChange={(e) =>
                setSettings({ ...settings, school_subtitle: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL Logo Sekolah (Opsional)
            </label>
            <input
              value={settings.school_logo_url ?? ""}
              onChange={(e) =>
                setSettings({ ...settings, school_logo_url: e.target.value })
              }
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ambang Peringatan Tandai Pengawas
            </label>
            <input
              type="number"
              min={3}
              max={10}
              value={settings.warning_threshold}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  warning_threshold: Number(e.target.value) || 3,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.show_score_default}
              onChange={(e) =>
                setSettings({ ...settings, show_score_default: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            Tampilkan nilai otomatis kepada siswa setelah menyelesaikan ujian (default)
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allow_kiosk_mode}
              onChange={(e) =>
                setSettings({ ...settings, allow_kiosk_mode: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            Aktifkan dukungan integrasi Safe Exam Browser (SEB) & Kiosk Mode
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <Save className="h-4 w-4" />
          {saving ? "Menyimpan..." : "Simpan Pengaturan"}
        </button>
      </form>

      {/* Transparent Security Boundary Documentation */}
      <section className="bg-navy-50 border border-navy-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-navy-900 font-semibold">
          <Shield className="h-5 w-5 text-navy-800" />
          Integrasi Safe Exam Browser (SEB) & Batasan Keamanan Browser Web
        </div>
        <div className="text-sm text-slate-700 space-y-2 leading-relaxed">
          <p>
            Aplikasi web <strong>ALMADINAH SECURE CBT</strong> secara aktif mendeteksi dan mencatat seluruh aktivitas yang dapat diamati browser (mode fullscreen, perpindahan tab, kehilangan fokus jendela, blokir copy/paste/klik kanan/seleksi teks, serta penguncian sesi tunggal di server).
          </p>
          <div className="flex items-start gap-2 bg-white p-3.5 rounded-lg border border-navy-100 text-xs text-slate-700">
            <Info className="h-4 w-4 text-navy-700 shrink-0 mt-0.5" />
            <p>
              <strong>Catatan Keamanan Jujur:</strong> Browser web biasa tidak dapat memblokir aplikasi sistem operasi lain, tangkapan layar tingkat OS (PrintScreen / Snipping Tool), atau shortcut sistem seperti Alt+Tab / Win+Tab. Untuk perlindungan penuh tingkat perangkat seperti TKA/ANBK, unduh berkas konfigurasi <code>.seb</code> pada menu <strong>Jadwal Ujian</strong> dan jalankan melalui <strong>Safe Exam Browser</strong> atau <strong>Windows / Chromebook Kiosk Mode</strong>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
