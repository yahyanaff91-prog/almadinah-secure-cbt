"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert, RefreshCw } from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";
import { VIOLATION_LABELS } from "@/lib/security/anti-cheat";
import type { ViolationLogRecord } from "@/lib/exam/types";

export default function AdminViolationsPage() {
  const [logs, setLogs] = useState<ViolationLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadLogs() {
    setLoading(true);
    try {
      const res = await fetch("/api/proctor/monitoring");
      const json = await res.json();
      setLogs(json.violations ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  async function updateStatus(
    id: string,
    status: "reviewed" | "cleared" | "flagged_for_action"
  ) {
    await fetch(`/api/proctor/violations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proctor_status: status }),
    });
    await loadLogs();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Laporan Pelanggaran Keamanan</h1>
          <p className="text-sm text-slate-600">
            Catatan audit lengkap: Nama siswa, NIS, kelas, waktu kejadian, jenis pelanggaran, jumlah peringatan, dan status penanganan pengawas.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-800 text-white text-sm font-medium"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Segarkan
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Waktu Kejadian</th>
              <th className="px-4 py-3">Nama Siswa</th>
              <th className="px-4 py-3">NIS</th>
              <th className="px-4 py-3">Kelas</th>
              <th className="px-4 py-3">Jenis Pelanggaran</th>
              <th className="px-4 py-3">Peringatan Ke-</th>
              <th className="px-4 py-3">Status Pengawas</th>
              <th className="px-4 py-3 text-right">Penanganan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  <ShieldAlert className="h-6 w-6 mx-auto mb-2 text-slate-300" />
                  Belum ada catatan pelanggaran.
                </td>
              </tr>
            ) : (
              logs.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTimeID(v.occurred_at)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {v.student_name}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{v.student_nis}</td>
                  <td className="px-4 py-3">{v.class_name}</td>
                  <td className="px-4 py-3 text-red-700 font-medium">
                    {VIOLATION_LABELS[v.violation_type] ?? v.violation_type}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-bold text-xs">
                      #{v.warning_number}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {v.proctor_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => updateStatus(v.id, "reviewed")}
                        className="px-2 py-1 text-xs rounded border border-slate-300 hover:bg-slate-50"
                      >
                        Ditinjau
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(v.id, "cleared")}
                        className="px-2 py-1 text-xs rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                      >
                        Cleared
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(v.id, "flagged_for_action")}
                        className="px-2 py-1 text-xs rounded bg-red-50 text-red-700 border border-red-200"
                      >
                        Tindak Lanjut
                      </button>
                    </div>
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
