"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ClassRecord } from "@/lib/exam/types";

export default function AdminClassesPage() {
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [name, setName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("SMP Kelas 9");
  const [academicYear, setAcademicYear] = useState("2026/2027");
  const [error, setError] = useState<string | null>(null);

  async function loadClasses() {
    const res = await fetch("/api/admin/classes");
    const json = await res.json();
    setClasses(json.data ?? []);
  }

  useEffect(() => {
    loadClasses();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        grade_level: gradeLevel,
        academic_year: academicYear,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error);
      return;
    }
    setName("");
    await loadClasses();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus kelas ini?")) return;
    await fetch(`/api/admin/classes?id=${id}`, { method: "DELETE" });
    await loadClasses();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Data Kelas</h1>
        <p className="text-sm text-slate-600">
          Kelola daftar rombongan belajar SD dan SMP untuk penugasan ujian.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Kelas *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: 9B SMP"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tingkat *
          </label>
          <select
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option>SD Kelas 1</option>
            <option>SD Kelas 2</option>
            <option>SD Kelas 3</option>
            <option>SD Kelas 4</option>
            <option>SD Kelas 5</option>
            <option>SD Kelas 6</option>
            <option>SMP Kelas 7</option>
            <option>SMP Kelas 8</option>
            <option>SMP Kelas 9</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tahun Ajaran
          </label>
          <input
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <Plus className="h-4 w-4" /> Tambah Kelas
        </button>
        {error && <p className="md:col-span-4 text-xs text-red-600">{error}</p>}
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Nama Kelas</th>
              <th className="px-4 py-3">Tingkat</th>
              <th className="px-4 py-3">Tahun Ajaran</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {classes.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                <td className="px-4 py-3">{c.grade_level}</td>
                <td className="px-4 py-3">{c.academic_year}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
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
