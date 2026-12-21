"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Copy, Check, Power } from "lucide-react";
import { formatDateTimeID } from "@/lib/utils";
import type { ExamRecord } from "@/lib/exam/types";

interface TokenRow {
  id: string;
  exam_id: string;
  token_code: string;
  is_active: boolean;
  expires_at: string;
  created_at: string;
  exams?: { title: string; status: string } | null;
}

export default function AdminTokensPage() {
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [validMinutes, setValidMinutes] = useState(120);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function loadAll() {
    const [tRes, eRes] = await Promise.all([
      fetch("/api/admin/tokens"),
      fetch("/api/admin/exams"),
    ]);
    setTokens((await tRes.json()).data ?? []);
    setExams((await eRes.json()).data ?? []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedExamId) return;
    await fetch("/api/admin/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        exam_id: selectedExamId,
        valid_minutes: validMinutes,
      }),
    });
    await loadAll();
  }

  async function handleToggle(t: TokenRow) {
    await fetch("/api/admin/tokens", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, is_active: !t.is_active }),
    });
    await loadAll();
  }

  function copyCode(t: TokenRow) {
    navigator.clipboard.writeText(t.token_code);
    setCopiedId(t.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Manajemen Token Ujian</h1>
        <p className="text-sm text-slate-600">
          Buat token akses ujian 6 karakter tervalidasi server untuk mencegah siswa memulai ujian sebelum waktunya.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Pilih Ujian *
          </label>
          <select
            required
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">-- Pilih Ujian --</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Masa Berlaku (Menit)
          </label>
          <input
            type="number"
            min={10}
            max={1440}
            value={validMinutes}
            onChange={(e) => setValidMinutes(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
        >
          <KeyRound className="h-4 w-4" /> Buat Token Baru
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tokens.map((t) => (
          <div
            key={t.id}
            className={`bg-white p-5 rounded-xl border shadow-sm space-y-3 ${
              t.is_active ? "border-navy-300" : "border-slate-200 opacity-70"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                {t.exams?.title ?? "-"}
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  t.is_active
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {t.is_active ? "AKTIF" : "NONAKTIF"}
              </span>
            </div>

            <div className="flex items-center justify-between bg-navy-50 border border-navy-200 rounded-lg px-4 py-3">
              <span className="font-mono text-2xl font-extrabold tracking-widest text-navy-900">
                {t.token_code}
              </span>
              <button
                type="button"
                onClick={() => copyCode(t)}
                className="p-2 rounded-md bg-white border border-navy-200 text-navy-800 hover:bg-navy-100"
                title="Salin token"
              >
                {copiedId === t.id ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Berlaku s/d {formatDateTimeID(t.expires_at)}</span>
              <button
                type="button"
                onClick={() => handleToggle(t)}
                className="inline-flex items-center gap-1 font-semibold text-navy-800 hover:underline"
              >
                <Power className="h-3.5 w-3.5" />
                {t.is_active ? "Nonaktifkan" : "Aktifkan"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
