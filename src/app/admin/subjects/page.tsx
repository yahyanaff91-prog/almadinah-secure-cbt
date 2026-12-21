"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { SubjectRecord } from "@/lib/exam/types";

export default function AdminSubjectsPage() {
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("SMP");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function loadSubjects() {
    const res = await fetch("/api/admin/subjects");
    const json = await res.json();
    setSubjects(json.data ?? []);
  }

  useEffect(() => {
    loadSubjects();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, grade_level: gradeLevel, description }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error);
      return;
    }
    setCode("");
    setName("");
    setDescription("");
    await loadSubjects();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus mata pelajaran ini?")) return;
    await fetch(`/api/admin/subjects?id=${id}`, { method: "DELETE" });
    await loadSubjects();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Mata Pelajaran</h1>
        <p className="text-sm text-slate-600">
          Kelola daftar mata pelajaran untuk pengelompokan bank soal dan ujian.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Kode Mapel *
          </label>
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="MTK-09"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm uppercase"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Mata Pelajaran *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Matematika"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Jenjang
          </label>
          <input
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <Plus className="h-4 w-4" /> Tambah
        </button>
        {error && <p className="md:col-span-5 text-xs text-red-600">{error}</p>}
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Mata Pelajaran</th>
              <th className="px-4 py-3">Jenjang</th>
              <th className="px-4 py-3">Keterangan</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {subjects.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono font-semibold text-navy-800">{s.code}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                <td className="px-4 py-3">{s.grade_level}</td>
                <td className="px-4 py-3 text-slate-500">{s.description ?? "-"}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
