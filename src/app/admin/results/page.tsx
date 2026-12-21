"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Download, Printer, CheckCircle2, FileSpreadsheet } from "lucide-react";
import type {
  ClassSummaryRow,
  ItemAnalysisRow,
  StudentResultRow,
} from "@/lib/reports/excel-export";
import type { ExamRecord } from "@/lib/exam/types";

interface EssaySub {
  answer_id: string;
  question_number: number;
  question_prompt: string;
  rubric: string;
  max_points: number;
  student_name: string;
  student_nis: string;
  class_name: string;
  answer_text: string;
  score_earned: number;
  is_graded: boolean;
  grader_notes: string;
}

interface ReportResponse {
  exam: { id: string; title: string; passing_grade: number; subjects?: { name: string } | null };
  student_rows: StudentResultRow[];
  class_summary: ClassSummaryRow[];
  item_analysis: ItemAnalysisRow[];
  essay_submissions: EssaySub[];
}

export default function AdminResultsPage() {
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"students" | "classes" | "items" | "essays">(
    "students"
  );
  const [classFilter, setClassFilter] = useState("");
  const [essayScores, setEssayScores] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/admin/exams")
      .then((r) => r.json())
      .then((j) => {
        const list = (j.data ?? []) as ExamRecord[];
        setExams(list);
        if (list.length > 0) setSelectedExamId(list[0].id);
      });
  }, []);

  const loadReport = useCallback(async (eid: string) => {
    if (!eid) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reports/${eid}`);
      const json = await res.json();
      if (res.ok) {
        setReport(json);
        const map: Record<string, number> = {};
        for (const es of json.essay_submissions ?? []) {
          map[es.answer_id] = es.score_earned;
        }
        setEssayScores(map);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(selectedExamId);
  }, [selectedExamId, loadReport]);

  async function gradeEssay(answerId: string) {
    const score = essayScores[answerId] ?? 0;
    await fetch("/api/admin/grading/essay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer_id: answerId, score_earned: score }),
    });
    await loadReport(selectedExamId);
  }

  const filteredStudents = (report?.student_rows ?? []).filter(
    (r) => !classFilter || r.class_name === classFilter
  );

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Rekap Nilai & Analisis Hasil</h1>
          <p className="text-sm text-slate-600">
            Penilaian otomatis server-side, rekap per kelas, analisis benar/salah, koreksi esai, ekspor Excel, dan cetak laporan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white min-w-[240px]"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>

          {selectedExamId && (
            <>
              <a
                href={`/api/admin/reports/${selectedExamId}/export`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                <Download className="h-4 w-4" /> Ekspor Excel (.xlsx)
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
              >
                <Printer className="h-4 w-4" /> Cetak Laporan
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      {report && (
        <div className="hidden print:block border-b-2 border-navy-900 pb-3 mb-4">
          <h1 className="text-xl font-bold">LAPORAN HASIL UJIAN — ALMADINAH SECURE CBT</h1>
          <p className="text-sm">
            Ujian: {report.exam.title} • Mapel: {report.exam.subjects?.name ?? "-"} • KKM:{" "}
            {report.exam.passing_grade}
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 no-print">
        {[
          { id: "students", label: `Rekap Nilai (${report?.student_rows.length ?? 0})` },
          { id: "classes", label: `Rekap Per Kelas (${report?.class_summary.length ?? 0})` },
          { id: "items", label: `Analisis Benar/Salah (${report?.item_analysis.length ?? 0})` },
          { id: "essays", label: `Penilaian Esai (${report?.essay_submissions.length ?? 0})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() =>
              setActiveTab(tab.id as "students" | "classes" | "items" | "essays")
            }
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-navy-800 text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500">
          Memuat laporan hasil ujian...
        </div>
      ) : !report ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500">
          <FileSpreadsheet className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          Pilih ujian untuk melihat rekap nilai.
        </div>
      ) : (
        <>
          {/* TAB 1: STUDENT SCORES */}
          {activeTab === "students" && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between no-print">
                <span className="font-semibold text-navy-900 text-sm">
                  Daftar Nilai Peserta — {report.exam.title}
                </span>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">Semua Kelas</option>
                  {report.class_summary.map((c) => (
                    <option key={c.class_name} value={c.class_name}>
                      {c.class_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">NIS</th>
                      <th className="px-4 py-3">Nama Siswa</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3 text-center">Benar</th>
                      <th className="px-4 py-3 text-center">Salah</th>
                      <th className="px-4 py-3 text-center">Nilai Akhir</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Pelanggaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          Belum ada peserta yang menyelesaikan ujian ini.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((r) => (
                        <tr key={`${r.nis}-${r.participant_number}`} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-xs">{r.nis}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {r.full_name}
                          </td>
                          <td className="px-4 py-3">{r.class_name}</td>
                          <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                            {r.correct_count}
                          </td>
                          <td className="px-4 py-3 text-center text-red-600 font-semibold">
                            {r.wrong_count}
                          </td>
                          <td className="px-4 py-3 text-center font-extrabold text-navy-900">
                            {r.final_score.toFixed(1)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                r.passed
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {r.passed ? "LULUS" : "REMIDIAL"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center font-semibold text-slate-700">
                            {r.violation_count}x
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: REKAP PER KELAS */}
          {activeTab === "classes" && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3 text-center">Peserta</th>
                    <th className="px-4 py-3 text-center">Rata-rata</th>
                    <th className="px-4 py-3 text-center">Tertinggi</th>
                    <th className="px-4 py-3 text-center">Terendah</th>
                    <th className="px-4 py-3 text-center">Ketuntasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.class_summary.map((c) => (
                    <tr key={c.class_name}>
                      <td className="px-4 py-3 font-semibold text-navy-900">{c.class_name}</td>
                      <td className="px-4 py-3 text-center">{c.total_participants}</td>
                      <td className="px-4 py-3 text-center font-bold">{c.average_score}</td>
                      <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                        {c.highest_score}
                      </td>
                      <td className="px-4 py-3 text-center text-red-600 font-semibold">
                        {c.lowest_score}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold">
                        {c.passed_count}/{c.total_participants} ({c.pass_rate_percent}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: ANALISIS BUTIR SOAL */}
          {activeTab === "items" && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Cuplikan Pertanyaan</th>
                    <th className="px-4 py-3 text-center">Benar</th>
                    <th className="px-4 py-3 text-center">Salah</th>
                    <th className="px-4 py-3 text-center">% Benar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.item_analysis.map((it) => (
                    <tr key={it.question_number}>
                      <td className="px-4 py-3 font-bold">#{it.question_number}</td>
                      <td className="px-4 py-3 text-xs">{it.question_type}</td>
                      <td className="px-4 py-3 text-slate-700">{it.prompt_excerpt}</td>
                      <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                        {it.correct_count}
                      </td>
                      <td className="px-4 py-3 text-center text-red-600 font-semibold">
                        {it.wrong_count}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-navy-900">
                        {it.accuracy_percent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 4: ESSAY MANUAL GRADING */}
          {activeTab === "essays" && (
            <div className="space-y-4">
              {report.essay_submissions.length === 0 ? (
                <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
                  Tidak ada jawaban esai pada ujian ini.
                </div>
              ) : (
                report.essay_submissions.map((es) => (
                  <div
                    key={es.answer_id}
                    className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-navy-900">
                          {es.student_name} ({es.student_nis} • {es.class_name})
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          Soal #{es.question_number} (Maks {es.max_points} poin)
                        </span>
                      </div>
                      {es.is_graded && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Sudah Dinilai
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      <strong>Pertanyaan:</strong> {es.question_prompt}
                    </p>
                    {es.rubric && (
                      <p className="text-xs text-navy-700 bg-navy-50 px-3 py-2 rounded-lg">
                        <strong>Rubrik:</strong> {es.rubric}
                      </p>
                    )}
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 whitespace-pre-line">
                      {es.answer_text || "(Kosong)"}
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-semibold text-slate-700">
                        Skor (0 - {es.max_points}):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={es.max_points}
                        step={0.5}
                        value={essayScores[es.answer_id] ?? 0}
                        onChange={(e) =>
                          setEssayScores({
                            ...essayScores,
                            [es.answer_id]: Number(e.target.value),
                          })
                        }
                        className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => gradeEssay(es.answer_id)}
                        className="px-4 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold"
                      >
                        Simpan Nilai Esai
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
