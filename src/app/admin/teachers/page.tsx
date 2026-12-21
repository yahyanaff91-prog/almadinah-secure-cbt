"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, UserCheck } from "lucide-react";
import type { TeacherRecord } from "@/lib/exam/types";

export default function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    password: "",
    nip: "",
    phone: "",
    specialization: "",
    is_proctor: false,
  });

  async function loadTeachers() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/teachers");
      const json = await res.json();
      setTeachers(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeachers();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Gagal menambahkan guru/proktor.");
      return;
    }
    setForm({
      full_name: "",
      username: "",
      password: "",
      nip: "",
      phone: "",
      specialization: "",
      is_proctor: false,
    });
    setShowForm(false);
    await loadTeachers();
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Hapus akun "${name}"?`)) return;
    await fetch(`/api/admin/teachers?id=${id}`, { method: "DELETE" });
    await loadTeachers();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Data Guru & Pengawas (Proktor)</h1>
          <p className="text-sm text-slate-600">
            Kelola akun guru pengampu mata pelajaran serta hak akses Proktor ujian.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <UserCheck className="h-4 w-4" />
          Tambah Guru / Proktor
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4"
        >
          <h2 className="font-semibold text-navy-900">Tambah Akun Guru / Pengawas</h2>
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Username Login *
              </label>
              <input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP</label>
              <input
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bidang / Mata Pelajaran
              </label>
              <input
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={form.is_proctor}
                  onChange={(e) => setForm({ ...form, is_proctor: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-navy-800"
                />
                Tetapkan sebagai Proktor / Pengawas
              </label>
            </div>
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" /> Simpan
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">NIP</th>
              <th className="px-4 py-3">Bidang</th>
              <th className="px-4 py-3">Peran</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Memuat data guru...
                </td>
              </tr>
            ) : teachers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Belum ada data guru / pengawas.
                </td>
              </tr>
            ) : (
              teachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{t.full_name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{t.users?.username ?? "-"}</td>
                  <td className="px-4 py-3">{t.nip ?? "-"}</td>
                  <td className="px-4 py-3">{t.specialization ?? "-"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        t.is_proctor
                          ? "bg-amber-100 text-amber-800"
                          : "bg-navy-100 text-navy-800"
                      }`}
                    >
                      {t.is_proctor ? "Proktor / Pengawas" : "Guru"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(t.id, t.full_name)}
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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
