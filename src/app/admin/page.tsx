"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  Clock,
  CheckCircle2,
  Hourglass,
  ShieldAlert,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";
import { VIOLATION_LABELS } from "@/lib/security/anti-cheat";
import type { ViolationType } from "@/lib/exam/types";

interface DashboardData {
  stats: {
    totalRegisteredStudents: number;
    totalExamParticipants: number;
    inProgressCount: number;
    completedCount: number;
    notStartedCount: number;
    suspiciousCount: number;
  };
  recentExams: {
    id: string;
    title: string;
    status: string;
    duration_minutes: number;
    start_time: string;
    subjects?: { name: string } | null;
  }[];
  recentViolations: {
    id: string;
    student_name: string;
    student_nis: string;
    class_name: string;
    violation_type: ViolationType;
    warning_number: number;
    proctor_status: string;
    occurred_at: string;
  }[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/dashboard");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat dashboard");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const stats = data?.stats;

  const cards = [
    {
      label: "Siswa Terdaftar",
      value: stats?.totalRegisteredStudents ?? 0,
      icon: Users,
      accent: "bg-navy-800 text-white",
    },
    {
      label: "Peserta Ujian",
      value: stats?.totalExamParticipants ?? 0,
      icon: UserCheck,
      accent: "bg-blue-600 text-white",
    },
    {
      label: "Sedang Mengerjakan",
      value: stats?.inProgressCount ?? 0,
      icon: Clock,
      accent: "bg-amber-500 text-white",
    },
    {
      label: "Sudah Selesai",
      value: stats?.completedCount ?? 0,
      icon: CheckCircle2,
      accent: "bg-emerald-600 text-white",
    },
    {
      label: "Belum Memulai",
      value: stats?.notStartedCount ?? 0,
      icon: Hourglass,
      accent: "bg-slate-600 text-white",
    },
    {
      label: "Aktivitas Mencurigakan",
      value: stats?.suspiciousCount ?? 0,
      icon: ShieldAlert,
      accent: "bg-red-600 text-white",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Dashboard Utama</h1>
          <p className="text-sm text-slate-600">
            Ringkasan pelaksanaan ujian, status peserta, dan pemantauan keamanan.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-medium"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Segarkan Data
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {c.label}
                </p>
                <p className="text-3xl font-bold text-navy-900 mt-1">
                  {loading ? "—" : c.value}
                </p>
              </div>
              <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${c.accent}`}>
                <Icon className="h-6 w-6" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Exams */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-navy-900">Jadwal Ujian Terbaru</h2>
            <Link
              href="/admin/exams"
              className="text-xs font-semibold text-navy-700 hover:underline inline-flex items-center gap-1"
            >
              Kelola Ujian <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentExams ?? []).length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Belum ada jadwal ujian dibuat.</p>
            ) : (
              data?.recentExams.map((exam) => (
                <div key={exam.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{exam.title}</p>
                    <p className="text-xs text-slate-500">
                      {exam.subjects?.name ?? "-"} • {exam.duration_minutes} menit •{" "}
                      {formatDateTimeID(exam.start_time)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                      exam.status === "active"
                        ? "bg-emerald-100 text-emerald-800"
                        : exam.status === "paused"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {exam.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Security Violations */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-navy-900">Log Pelanggaran Terbaru</h2>
            <Link
              href="/admin/violations"
              className="text-xs font-semibold text-navy-700 hover:underline inline-flex items-center gap-1"
            >
              Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentViolations ?? []).length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                Tidak ada aktivitas pelanggaran tercatat.
              </p>
            ) : (
              data?.recentViolations.map((v) => (
                <div key={v.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">
                      {v.student_name}{" "}
                      <span className="font-normal text-slate-500">
                        ({v.student_nis} • {v.class_name})
                      </span>
                    </p>
                    <p className="text-xs text-red-700 font-medium mt-0.5">
                      {VIOLATION_LABELS[v.violation_type] ?? v.violation_type}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatDateTimeID(v.occurred_at)}
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-md text-xs font-bold bg-red-50 text-red-700 border border-red-200 shrink-0">
                    Peringatan {v.warning_number}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
