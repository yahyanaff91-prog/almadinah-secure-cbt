"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, RotateCcw, PauseCircle, PlayCircle, MonitorCheck } from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";

interface SessionRow {
  id: string;
  status: string;
  violation_count: number;
  is_seb: boolean;
  answered_count: number;
  total_questions: number;
  last_heartbeat_at: string | null;
  students?: {
    nis: string;
    participant_number: string;
    full_name: string;
    classes?: { name: string } | null;
  } | null;
  exams?: { id: string; title: string } | null;
}

export default function AdminMonitoringPage() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [exams, setExams] = useState<{ id: string; title: string }[]>([]);
  const [examId, setExamId] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/proctor/monitoring${examId ? `?exam_id=${examId}` : ""}`
      );
      const json = await res.json();
      setExams(json.exams ?? []);
      setSessions(json.sessions ?? []);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 15000);
    return () => clearInterval(timer);
  }, [loadData]);

  async function doAction(
    action: "pause_session" | "resume_session" | "approve_recovery",
    sessionId: string
  ) {
    const res = await fetch("/api/proctor/session-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        session_id: sessionId,
        extra_minutes: action === "approve_recovery" ? 5 : 0,
      }),
    });
    const json = await res.json();
    setFeedback(json.message || json.error);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Monitoring Ujian</h1>
          <p className="text-sm text-slate-600">
            Pantau status peserta secara real-time, jeda/lanjutkan sesi, dan berikan izin pemulihan teknis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">Semua Ujian</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-800 text-white text-sm font-medium"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-navy-50 border border-navy-200 text-navy-900 text-sm">
          {feedback}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Peserta</th>
              <th className="px-4 py-3">Ujian</th>
              <th className="px-4 py-3">Progres</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Pelanggaran</th>
              <th className="px-4 py-3">Aktivitas Terakhir</th>
              <th className="px-4 py-3 text-right">Kontrol</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Belum ada sesi ujian aktif.
                </td>
              </tr>
            ) : (
              sessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {s.students?.full_name ?? "-"}
                    </div>
                    <div className="text-xs text-slate-500">
                      NIS {s.students?.nis} • {s.students?.classes?.name ?? "-"}
                    </div>
                    {s.is_seb && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                        <MonitorCheck className="h-3 w-3" /> SEB Aktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{s.exams?.title ?? "-"}</td>
                  <td className="px-4 py-3">
                    {s.answered_count} / {s.total_questions}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800">
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-bold text-red-600">
                    {s.violation_count}x
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDateTimeID(s.last_heartbeat_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {s.status !== "submitted" && s.status !== "timed_out" && (
                      <div className="inline-flex gap-1.5">
                        {s.status === "paused_by_proctor" ? (
                          <button
                            type="button"
                            onClick={() => doAction("resume_session", s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-xs"
                          >
                            <PlayCircle className="h-3.5 w-3.5" /> Lanjut
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => doAction("pause_session", s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-white text-xs"
                          >
                            <PauseCircle className="h-3.5 w-3.5" /> Jeda
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => doAction("approve_recovery", s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-navy-800 text-white text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Pulihkan
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
