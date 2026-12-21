"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, Download, PlayCircle, PauseCircle } from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";
import type { ClassRecord, ExamRecord, SubjectRecord } from "@/lib/exam/types";

export default function AdminExamsPage() {
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nowIso = new Date().toISOString().slice(0, 16);
  const tomorrowIso = new Date(Date.now() + 24 * 3600_000).toISOString().slice(0, 16);

  const [form, setForm] = useState({
    title: "",
    subject_id: "",
    class_ids: [] as string[],
    description: "",
    duration_minutes: 60,
    start_time: nowIso,
    end_time: tomorrowIso,
    status: "active" as "draft" | "scheduled" | "active",
    shuffle_questions: true,
    shuffle_options: true,
    show_result_immediately: false,
    require_fullscreen: true,
    require_seb: false,
    passing_grade: 75,
  });

  async function loadAll() {
    const [eRes, sRes, cRes] = await Promise.all([
      fetch("/api/admin/exams"),
      fetch("/api/admin/subjects"),
      fetch("/api/admin/classes"),
    ]);
    setExams((await eRes.json()).data ?? []);
    setSubjects((await sRes.json()).data ?? []);
    setClasses((await cRes.json()).data ?? []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function toggleClass(cid: string) {
    setForm((prev) => ({
      ...prev,
      class_ids: prev.class_ids.includes(cid)
        ? prev.class_ids.filter((x) => x !== cid)
        : [...prev.class_ids, cid],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Gagal membuat jadwal ujian");
      return;
    }
    setShowForm(false);
    setForm({ ...form, title: "", description: "", class_ids: [] });
    await loadAll();
  }

  async function handleToggleStatus(exam: ExamRecord) {
    const nextStatus = exam.status === "active" ? "paused" : "active";
    await fetch("/api/admin/exams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: exam.id, status: nextStatus }),
    });
    await loadAll();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus jadwal ujian beserta soal dan sesinya?")) return;
    await fetch(`/api/admin/exams?id=${id}`, { method: "DELETE" });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Jadwal Ujian</h1>
          <p className="text-sm text-slate-600">
            Atur jadwal, durasi server-side, kelas peserta, pengacakan soal, serta unduh profil Safe Exam Browser (.seb).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <Plus className="h-4 w-4" /> Buat Jadwal Ujian
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4"
        >
          <h2 className="font-semibold text-navy-900">Buat Jadwal Ujian Baru</h2>
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Ujian *
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Penilaian Akhir Semester Matematika Kelas 9"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran *
              </label>
              <select
                required
                value={form.subject_id}
                onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Pilih Mapel --</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Durasi (Menit) *
              </label>
              <input
                type="number"
                min={5}
                max={360}
                required
                value={form.duration_minutes}
                onChange={(e) =>
                  setForm({ ...form, duration_minutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Waktu Mulai *
              </label>
              <input
                type="datetime-local"
                required
                value={form.start_time}
                onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Waktu Selesai *
              </label>
              <input
                type="datetime-local"
                required
                value={form.end_time}
                onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                KKM / Passing Grade
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.passing_grade}
                onChange={(e) =>
                  setForm({ ...form, passing_grade: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Kelas Peserta Ujian
            </label>
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => (
                <label
                  key={c.id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    form.class_ids.includes(c.id)
                      ? "bg-navy-800 text-white border-navy-800"
                      : "bg-slate-50 text-slate-700 border-slate-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.class_ids.includes(c.id)}
                    onChange={() => toggleClass(c.id)}
                    className="sr-only"
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.shuffle_questions}
                onChange={(e) =>
                  setForm({ ...form, shuffle_questions: e.target.checked })
                }
              />
              Acak urutan soal
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.shuffle_options}
                onChange={(e) =>
                  setForm({ ...form, shuffle_options: e.target.checked })
                }
              />
              Acak opsi jawaban
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.require_fullscreen}
                onChange={(e) =>
                  setForm({ ...form, require_fullscreen: e.target.checked })
                }
              />
              Wajib mode Fullscreen
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.show_result_immediately}
                onChange={(e) =>
                  setForm({ ...form, show_result_immediately: e.target.checked })
                }
              />
              Tampilkan nilai ke siswa
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.require_seb}
                onChange={(e) =>
                  setForm({ ...form, require_seb: e.target.checked })
                }
              />
              Wajib Safe Exam Browser (SEB)
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
            >
              Simpan Jadwal Ujian
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Judul Ujian</th>
              <th className="px-4 py-3">Mapel & Kelas</th>
              <th className="px-4 py-3">Durasi & Jadwal</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {exams.map((ex) => (
              <tr key={ex.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{ex.title}</div>
                  <div className="text-xs text-slate-500">
                    {ex.require_fullscreen ? "Fullscreen" : "Bebas"} •{" "}
                    {ex.require_seb ? "Wajib SEB" : "Web + SEB Opsional"} • KKM {ex.passing_grade}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{ex.subjects?.name ?? "-"}</div>
                  <div className="text-xs text-slate-500">
                    {(ex.exam_classes ?? [])
                      .map((ec) => ec.classes?.name)
                      .filter(Boolean)
                      .join(", ") || "Semua kelas"}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div className="font-semibold text-slate-800">
                    {ex.duration_minutes} menit
                  </div>
                  <div>{formatDateTimeID(ex.start_time)}</div>
                  <div>s/d {formatDateTimeID(ex.end_time)}</div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                      ex.status === "active"
                        ? "bg-emerald-100 text-emerald-800"
                        : ex.status === "paused"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {ex.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(ex)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 hover:bg-slate-100 text-xs font-medium"
                    >
                      {ex.status === "active" ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-amber-600" /> Jeda
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> Aktifkan
                        </>
                      )}
                    </button>
                    <a
                      href={`/api/admin/exams/${ex.id}/seb-config`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy-50 text-navy-800 border border-navy-200 hover:bg-navy-100 text-xs font-medium"
                      title="Unduh file konfigurasi Safe Exam Browser (.seb)"
                    >
                      <Download className="h-3.5 w-3.5" /> .seb
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(ex.id)}
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
