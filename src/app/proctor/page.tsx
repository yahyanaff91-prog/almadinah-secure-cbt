"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  RefreshCw,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  MonitorCheck,
} from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";
import { VIOLATION_LABELS } from "@/lib/security/anti-cheat";
import type { ViolationType } from "@/lib/exam/types";

interface MonitoringSession {
  id: string;
  exam_id: string;
  status: string;
  violation_count: number;
  is_locked: boolean;
  is_seb: boolean;
  started_at: string | null;
  submitted_at: string | null;
  last_heartbeat_at: string | null;
  answered_count: number;
  total_questions: number;
  students?: {
    nis: string;
    participant_number: string;
    full_name: string;
    classes?: { name: string } | null;
  } | null;
  exams?: { id: string; title: string; status: string } | null;
}

interface MonitoringViolation {
  id: string;
  student_name: string;
  student_nis: string;
  class_name: string;
  violation_type: ViolationType;
  warning_number: number;
  details: string | null;
  proctor_status: string;
  proctor_notes: string | null;
  occurred_at: string;
}

interface MonitoringExam {
  id: string;
  title: string;
  status: string;
}

export default function ProctorPortalPage() {
  const router = useRouter();
  const [exams, setExams] = useState<MonitoringExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [sessions, setSessions] = useState<MonitoringSession[]>([]);
  const [violations, setViolations] = useState<MonitoringViolation[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMonitoring = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedExamId ? `?exam_id=${selectedExamId}` : "";
      const res = await fetch(`/api/proctor/monitoring${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setExams(json.exams ?? []);
      setSessions(json.sessions ?? []);
      setViolations(json.violations ?? []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Gagal memuat data monitoring.");
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    loadMonitoring();
    const timer = setInterval(loadMonitoring, 15000);
    return () => clearInterval(timer);
  }, [loadMonitoring]);

  async function handleSessionAction(
    action: "pause_session" | "resume_session" | "approve_recovery",
    sessionId: string,
    extraMinutes = 0
  ) {
    setNotice(null);
    const res = await fetch("/api/proctor/session-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        session_id: sessionId,
        extra_minutes: extraMinutes,
      }),
    });
    const json = await res.json();
    setNotice(json.message || json.error);
    await loadMonitoring();
  }

  async function handleToggleExam(examId: string, currentStatus: string) {
    const nextStatus = currentStatus === "active" ? "paused" : "active";
    const res = await fetch("/api/proctor/session-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_exam_status",
        exam_id: examId,
        exam_status: nextStatus,
      }),
    });
    const json = await res.json();
    setNotice(json.message || json.error);
    await loadMonitoring();
  }

  async function handleViolationStatus(
    violationId: string,
    proctorStatus: "reviewed" | "cleared" | "flagged_for_action"
  ) {
    await fetch(`/api/proctor/violations/${violationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proctor_status: proctorStatus }),
    });
    await loadMonitoring();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const filteredSessions = sessions.filter((s) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "suspicious") return s.violation_count > 0 || s.status === "flagged";
    if (statusFilter === "completed") return s.status === "submitted" || s.status === "timed_out";
    return s.status === statusFilter;
  });

  const activeCount = sessions.filter((s) => s.status === "in_progress").length;
  const flaggedCount = sessions.filter((s) => s.status === "flagged" || s.violation_count >= 3).length;
  const finishedCount = sessions.filter((s) => s.status === "submitted" || s.status === "timed_out").length;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-navy-800 text-white border-b-4 border-amber-400">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-amber-300" />
            <div>
              <h1 className="font-bold text-base sm:text-lg">
                PANEL PROKTOR / PENGAWAS UJIAN
              </h1>
              <p className="text-xs text-navy-200">
                ALMADINAH SECURE CBT • Pemantauan Real-Time & Pemulihan Sesi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadMonitoring}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-sm font-medium"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {notice && (
          <div className="p-3.5 rounded-lg bg-navy-50 border border-navy-200 text-navy-900 text-sm font-medium">
            {notice}
          </div>
        )}

        {/* Quick Stats & Exam Activation Controls */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Peserta Sesi</p>
            <p className="text-2xl font-bold text-navy-900 mt-1">{sessions.length}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Sedang Mengerjakan</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{activeCount}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Selesai Ujian</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{finishedCount}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Perlu Pemeriksaan</p>
            <p className="text-2xl font-bold text-red-600 mt-1">{flaggedCount}</p>
          </div>
        </div>

        {/* Exam Control Strip */}
        <section className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-semibold text-slate-700">Filter Ujian:</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">Semua Ujian</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.status})
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="all">Semua Status</option>
              <option value="in_progress">Sedang Mengerjakan</option>
              <option value="suspicious">Aktivitas Mencurigakan</option>
              <option value="paused_by_proctor">Dijeda Pengawas</option>
              <option value="completed">Sudah Selesai</option>
            </select>
          </div>

          {selectedExamId && (
            <div className="flex items-center gap-2">
              {(() => {
                const ex = exams.find((x) => x.id === selectedExamId);
                if (!ex) return null;
                return (
                  <button
                    type="button"
                    onClick={() => handleToggleExam(ex.id, ex.status)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white ${
                      ex.status === "active"
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    {ex.status === "active" ? (
                      <>
                        <PauseCircle className="h-4 w-4" /> Nonaktifkan Sesi Ujian
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-4 w-4" /> Aktifkan Sesi Ujian
                      </>
                    )}
                  </button>
                );
              })()}
            </div>
          )}
        </section>

        {/* Participant Table */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-navy-900">Daftar Peserta & Status Sesi</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Peserta</th>
                  <th className="px-4 py-3">Ujian</th>
                  <th className="px-4 py-3">Progres</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pelanggaran</th>
                  <th className="px-4 py-3">Heartbeat</th>
                  <th className="px-4 py-3 text-right">Aksi Proktor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Belum ada peserta pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {s.students?.full_name ?? "-"}
                        </div>
                        <div className="text-xs text-slate-500">
                          NIS: {s.students?.nis} • No: {s.students?.participant_number} •{" "}
                          {s.students?.classes?.name ?? "-"}
                        </div>
                        {s.is_seb && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium mt-0.5">
                            <MonitorCheck className="h-3 w-3" /> Safe Exam Browser
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {s.exams?.title ?? "-"}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {s.answered_count} / {s.total_questions} soal
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            s.status === "submitted" || s.status === "timed_out"
                              ? "bg-emerald-100 text-emerald-800"
                              : s.status === "flagged"
                              ? "bg-red-100 text-red-800"
                              : s.status === "paused_by_proctor"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-bold ${
                            s.violation_count >= 3
                              ? "text-red-600"
                              : s.violation_count > 0
                              ? "text-amber-600"
                              : "text-slate-500"
                          }`}
                        >
                          {s.violation_count}x
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTimeID(s.last_heartbeat_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {s.status !== "submitted" && s.status !== "timed_out" ? (
                          <div className="inline-flex items-center gap-1.5">
                            {s.status === "paused_by_proctor" ? (
                              <button
                                type="button"
                                onClick={() => handleSessionAction("resume_session", s.id)}
                                className="px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                              >
                                Lanjutkan
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSessionAction("pause_session", s.id)}
                                className="px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium"
                              >
                                Jeda
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSessionAction("approve_recovery", s.id, 5)}
                              title="Buka kunci sesi dan beri izin pemulihan (+5 menit jika dibutuhkan)"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy-800 hover:bg-navy-700 text-white text-xs font-medium"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Pulihkan Sesi
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                            <CheckCircle2 className="h-4 w-4" /> Selesai
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Suspicious Activity / Violations Queue */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <h2 className="font-semibold text-navy-900">Aktivitas Mencurigakan & Penanganan</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {violations.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Belum ada log pelanggaran yang perlu ditinjau.
              </p>
            ) : (
              violations.map((v) => (
                <div
                  key={v.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900 text-sm">
                      {v.student_name} • NIS {v.student_nis} • {v.class_name}
                    </div>
                    <div className="text-xs text-red-700 font-medium mt-0.5">
                      Peringatan #{v.warning_number}:{" "}
                      {VIOLATION_LABELS[v.violation_type] ?? v.violation_type}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatDateTimeID(v.occurred_at)} {v.details ? `— ${v.details}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {v.proctor_status}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleViolationStatus(v.id, "reviewed")}
                      className="px-2.5 py-1 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-medium"
                    >
                      Ditinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViolationStatus(v.id, "cleared")}
                      className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-xs font-medium"
                    >
                      Aman / Cleared
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViolationStatus(v.id, "flagged_for_action")}
                      className="px-2.5 py-1 rounded-md bg-red-50 text-red-800 border border-red-200 hover:bg-red-100 text-xs font-medium"
                    >
                      Tindak Lanjut
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
