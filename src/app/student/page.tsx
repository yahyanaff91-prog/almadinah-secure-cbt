"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  User,
  KeyRound,
  Clock,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Maximize2,
  MonitorCheck,
} from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";

interface StudentExamItem {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  duration_minutes: number;
  start_time: string;
  end_time: string;
  status: string;
  require_fullscreen: boolean;
  require_seb: boolean;
  subjects?: { code: string; name: string } | null;
  session?: {
    id: string;
    status: string;
    submitted_at: string | null;
    violation_count: number;
  } | null;
}

interface StudentProfile {
  id: string;
  nis: string;
  participant_number: string;
  full_name: string;
  classes?: { name: string; grade_level: string } | null;
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [schoolName, setSchoolName] = useState("ALMADINAH SECURE CBT");
  const [exams, setExams] = useState<StudentExamItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [tokenCode, setTokenCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSeb, setIsSeb] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    setIsSeb(ua.includes("seb/") || ua.includes("safeexambrowser"));

    fetch("/api/student/exams")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setStudent(json.student);
        if (json.settings?.school_name) setSchoolName(json.settings.school_name);
        setExams(json.exams ?? []);
        const firstActive = (json.exams ?? []).find(
          (e: StudentExamItem) =>
            e.status === "active" &&
            e.session?.status !== "submitted" &&
            e.session?.status !== "timed_out"
        );
        if (firstActive) setSelectedExamId(firstActive.id);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat data."))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleStartExam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedExamId) {
      setError("Pilih mata ujian terlebih dahulu.");
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const existingToken =
        window.sessionStorage.getItem(`cbt_session_token_${selectedExamId}`) ??
        window.localStorage.getItem(`cbt_session_token_${selectedExamId}`);

      const res = await fetch("/api/exam/verify-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_id: selectedExamId,
          token_code: tokenCode.trim().toUpperCase(),
          existing_session_token: existingToken,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Token tidak valid.");
        return;
      }

      // Store session token for single-session validation
      window.sessionStorage.setItem(
        `cbt_session_token_${json.session_id}`,
        json.session_token
      );
      window.localStorage.setItem(
        `cbt_session_token_${selectedExamId}`,
        json.session_token
      );

      // Request fullscreen immediately on user gesture if supported
      const selectedExam = exams.find((x) => x.id === selectedExamId);
      if (selectedExam?.require_fullscreen && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          // Will prompt inside the exam fullscreen gate if browser blocked transition
        }
      }

      router.push(`/student/exam/${json.session_id}`);
    } catch {
      setError("Terjadi gangguan koneksi saat memverifikasi token.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const selectedExam = exams.find((x) => x.id === selectedExamId);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Header */}
      <header className="bg-navy-800 text-white border-b-4 border-amber-400">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
              <ShieldCheck className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg">{schoolName}</h1>
              <p className="text-xs text-navy-200">Portal Peserta Ujian CBT</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-white/10 border border-white/20">
              <MonitorCheck className="h-3.5 w-3.5 text-amber-300" />
              {isSeb ? "Safe Exam Browser" : "Web Browser"}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs sm:text-sm font-semibold"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {loading ? (
          <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500">
            Memuat data peserta dan jadwal ujian...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Student Identity Card */}
            <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-navy-800 px-5 py-3.5 text-white flex items-center gap-2">
                <User className="h-4 w-4 text-amber-300" />
                <h2 className="font-semibold text-sm">Identitas Peserta Ujian</h2>
              </div>
              <div className="p-5 space-y-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Nama Lengkap</p>
                  <p className="font-bold text-navy-900 text-base">
                    {student?.full_name ?? "-"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">NIS</p>
                    <p className="font-semibold font-mono">{student?.nis ?? "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Nomor Peserta</p>
                    <p className="font-semibold font-mono text-navy-800">
                      {student?.participant_number ?? "-"}
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs text-slate-500">Kelas</p>
                  <p className="font-semibold">
                    {student?.classes?.name ?? "-"} ({student?.classes?.grade_level ?? "-"})
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <p className="font-semibold text-navy-900">Tata Tertib Singkat:</p>
                  <p>1. Pastikan identitas peserta di atas sudah benar.</p>
                  <p>2. Ujian wajib dijalankan dalam mode Layar Penuh (Fullscreen).</p>
                  <p>3. Dilarang berpindah tab, menyalin soal, atau membuka aplikasi lain.</p>
                </div>
              </div>
            </section>

            {/* Exam Selection & Token Entry */}
            <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-navy-800 px-5 py-3.5 text-white flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-300" />
                <h2 className="font-semibold text-sm">Konfirmasi Ujian & Masukkan Token</h2>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {error && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
                    <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                {exams.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-sm border border-dashed border-slate-300 rounded-xl">
                    Belum ada jadwal ujian yang tersedia untuk kelas Anda saat ini.
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      <label className="block text-sm font-semibold text-slate-700">
                        Daftar Ujian Anda
                      </label>
                      {exams.map((ex) => {
                        const completed =
                          ex.session?.status === "submitted" ||
                          ex.session?.status === "timed_out";
                        const isSelected = selectedExamId === ex.id;
                        return (
                          <div
                            key={ex.id}
                            onClick={() => !completed && setSelectedExamId(ex.id)}
                            className={`p-4 rounded-xl border-2 transition-colors ${
                              completed
                                ? "bg-emerald-50/60 border-emerald-200 cursor-default"
                                : isSelected
                                ? "bg-navy-50 border-navy-800 cursor-pointer"
                                : "bg-white border-slate-200 hover:border-navy-300 cursor-pointer"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h3 className="font-bold text-navy-900">{ex.title}</h3>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  {ex.subjects?.name} • Durasi {ex.duration_minutes} menit •{" "}
                                  {formatDateTimeID(ex.start_time)}
                                </p>
                              </div>
                              {completed ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Sudah Selesai
                                </span>
                              ) : (
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                                    ex.status === "active"
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {ex.session ? "Lanjutkan Sesi" : ex.status}
                                </span>
                              )}
                            </div>

                            {completed && ex.session && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(`/student/exam/${ex.session!.id}/completed`)
                                  }
                                  className="text-xs font-semibold text-navy-800 hover:underline"
                                >
                                  Lihat Bukti Penyelesaian →
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {selectedExam && (
                      <form
                        onSubmit={handleStartExam}
                        className="pt-4 border-t border-slate-200 space-y-4"
                      >
                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                          <div className="flex items-center gap-2 font-semibold text-navy-900">
                            <Clock className="h-4 w-4" /> Informasi Ujian Terpilih
                          </div>
                          <p>{selectedExam.instructions}</p>
                          {selectedExam.require_fullscreen && (
                            <p className="flex items-center gap-1.5 text-navy-800 font-medium pt-1">
                              <Maximize2 className="h-3.5 w-3.5" />
                              Ujian ini mewajibkan mode Fullscreen.
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="token"
                            className="block text-sm font-semibold text-slate-800 mb-1.5"
                          >
                            Token Ujian (Diberikan oleh Pengawas)
                          </label>
                          <input
                            id="token"
                            required
                            value={tokenCode}
                            onChange={(e) => setTokenCode(e.target.value.toUpperCase())}
                            placeholder="CONTOH: ALM202"
                            maxLength={10}
                            className="w-full px-4 py-3.5 text-lg font-mono font-bold tracking-widest uppercase rounded-lg border-2 border-slate-300 focus:outline-none focus:border-navy-800"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-4 px-5 rounded-xl bg-navy-800 hover:bg-navy-700 disabled:bg-slate-400 text-white font-bold text-base shadow-sm transition-colors"
                        >
                          {submitting
                            ? "Memverifikasi Token & Menyiapkan Soal..."
                            : selectedExam.session
                            ? "LANJUTKAN UJIAN (MODE FULLSCREEN)"
                            : "MULAI UJIAN SEKARANG"}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
