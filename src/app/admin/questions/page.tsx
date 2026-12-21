"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, CheckCircle2 } from "lucide-react";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";
import type { ExamRecord, QuestionType, SubjectRecord } from "@/lib/exam/types";

interface QuestionRow {
  id: string;
  question_number: number;
  question_type: QuestionType;
  prompt: string;
  image_url: string | null;
  points: number;
  subjects?: { name: string } | null;
  exams?: { title: string } | null;
  answer_options?: { id: string; option_label: string; option_text: string; is_correct: boolean }[];
}

export default function AdminQuestionsPage() {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [filterExamId, setFilterExamId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Builder state supporting all 6 question types
  const [examId, setExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [questionNumber, setQuestionNumber] = useState(1);
  const [questionType, setQuestionType] = useState<QuestionType>("multiple_choice");
  const [prompt, setPrompt] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [points, setPoints] = useState(10);

  // Options for multiple_choice & complex_multiple_choice
  const [options, setOptions] = useState([
    { option_label: "A", option_text: "", is_correct: true },
    { option_label: "B", option_text: "", is_correct: false },
    { option_label: "C", option_text: "", is_correct: false },
    { option_label: "D", option_text: "", is_correct: false },
    { option_label: "E", option_text: "", is_correct: false },
  ]);

  // True/False statements
  const [tfStatements, setTfStatements] = useState([
    { id: "s1", text: "", is_true: true },
    { id: "s2", text: "", is_true: false },
  ]);

  // Matching pairs
  const [matchingPairs, setMatchingPairs] = useState([
    { left_id: "l1", left_text: "", right_id: "r1", right_text: "" },
    { left_id: "l2", left_text: "", right_id: "r2", right_text: "" },
  ]);

  // Short answer & Essay
  const [acceptedAnswers, setAcceptedAnswers] = useState("");
  const [essayRubric, setEssayRubric] = useState("");

  async function loadAll(selectedExam = filterExamId) {
    const [qRes, eRes, sRes] = await Promise.all([
      fetch(`/api/admin/questions${selectedExam ? `?exam_id=${selectedExam}` : ""}`),
      fetch("/api/admin/exams"),
      fetch("/api/admin/subjects"),
    ]);
    setQuestions((await qRes.json()).data ?? []);
    setExams((await eRes.json()).data ?? []);
    setSubjects((await sRes.json()).data ?? []);
  }

  useEffect(() => {
    loadAll(filterExamId);
  }, [filterExamId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let metadata: Record<string, unknown> = {};
    let correctAnswerData: Record<string, unknown> | null = null;
    let payloadOptions: { option_label: string; option_text: string; is_correct: boolean; sort_order: number }[] = [];

    if (questionType === "multiple_choice" || questionType === "complex_multiple_choice") {
      payloadOptions = options
        .filter((o) => o.option_text.trim().length > 0)
        .map((o, i) => ({ ...o, sort_order: i + 1 }));
      if (payloadOptions.length < 2) {
        setError("Minimal isi 2 opsi jawaban.");
        return;
      }
      if (!payloadOptions.some((o) => o.is_correct)) {
        setError("Pilih minimal 1 kunci jawaban benar.");
        return;
      }
      if (questionType === "complex_multiple_choice") {
        correctAnswerData = { partial_credit: true };
      }
    } else if (questionType === "true_false") {
      const valid = tfStatements.filter((s) => s.text.trim().length > 0);
      metadata = { statements: valid.map((s) => ({ id: s.id, text: s.text })) };
      correctAnswerData = {
        statements: valid.map((s) => ({ id: s.id, is_true: s.is_true })),
      };
    } else if (questionType === "matching") {
      const valid = matchingPairs.filter(
        (p) => p.left_text.trim().length > 0 && p.right_text.trim().length > 0
      );
      metadata = {
        left_items: valid.map((p) => ({ id: p.left_id, text: p.left_text })),
        right_items: valid.map((p) => ({ id: p.right_id, text: p.right_text })),
      };
      correctAnswerData = {
        pairs: valid.map((p) => ({ left_id: p.left_id, right_id: p.right_id })),
      };
    } else if (questionType === "short_answer") {
      const list = acceptedAnswers
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      metadata = { placeholder: "Ketik jawaban singkat Anda..." };
      correctAnswerData = { accepted_answers: list, case_sensitive: false };
    } else if (questionType === "essay") {
      metadata = { max_words: 300 };
      correctAnswerData = { rubric: essayRubric };
    }

    const res = await fetch("/api/admin/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        exam_id: examId || null,
        subject_id: subjectId,
        question_number: questionNumber,
        question_type: questionType,
        prompt,
        image_url: imageUrl || null,
        points,
        metadata,
        correct_answer_data: correctAnswerData,
        options: payloadOptions,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Gagal menyimpan soal.");
      return;
    }

    setPrompt("");
    setImageUrl("");
    setQuestionNumber((n) => n + 1);
    setShowForm(false);
    await loadAll();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus soal ini dari bank soal?")) return;
    await fetch(`/api/admin/questions?id=${id}`, { method: "DELETE" });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Bank Soal</h1>
          <p className="text-sm text-slate-600">
            Mendukung 6 tipe soal standar TKA: Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, dan Esai.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filterExamId}
            onChange={(e) => setFilterExamId(e.target.value)}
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
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-sm font-semibold"
          >
            <Plus className="h-4 w-4" /> Tambah Soal
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4"
        >
          <h2 className="font-semibold text-navy-900">Editor Soal Baru</h2>
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ujian
              </label>
              <select
                value={examId}
                onChange={(e) => {
                  const eid = e.target.value;
                  setExamId(eid);
                  const found = exams.find((x) => x.id === eid);
                  if (found) setSubjectId(found.subject_id);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Bank Soal Umum --</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran *
              </label>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Pilih Mapel --</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jenis Soal *
              </label>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as QuestionType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="multiple_choice">Pilihan Ganda (A–E)</option>
                <option value="complex_multiple_choice">Pilihan Ganda Kompleks</option>
                <option value="true_false">Benar / Salah</option>
                <option value="matching">Menjodohkan</option>
                <option value="short_answer">Isian Singkat</option>
                <option value="essay">Esai</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  No. Soal
                </label>
                <input
                  type="number"
                  min={1}
                  value={questionNumber}
                  onChange={(e) => setQuestionNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bobot Poin
                </label>
                <input
                  type="number"
                  min={1}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Teks Pertanyaan *
            </label>
            <textarea
              required
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Tuliskan pertanyaan ujian di sini..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL Gambar Pendukung (Opsional)
            </label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {/* Dynamic Answer Key Builder per Question Type */}
          {(questionType === "multiple_choice" ||
            questionType === "complex_multiple_choice") && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700">
                Opsi Jawaban & Kunci ({questionType === "multiple_choice" ? "Pilih 1 Benar" : "Centang Semua Benar"})
              </p>
              {options.map((opt, idx) => (
                <div key={opt.option_label} className="flex items-center gap-2">
                  <input
                    type={questionType === "multiple_choice" ? "radio" : "checkbox"}
                    name="correct_opt"
                    checked={opt.is_correct}
                    onChange={(e) => {
                      setOptions((prev) =>
                        prev.map((o, i) =>
                          questionType === "multiple_choice"
                            ? { ...o, is_correct: i === idx }
                            : i === idx
                            ? { ...o, is_correct: e.target.checked }
                            : o
                        )
                      );
                    }}
                    className="h-4 w-4"
                  />
                  <span className="w-6 font-bold text-navy-800 text-sm">
                    {opt.option_label}.
                  </span>
                  <input
                    value={opt.option_text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) =>
                          i === idx ? { ...o, option_text: e.target.value } : o
                        )
                      )
                    }
                    placeholder={`Teks pilihan ${opt.option_label}`}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          {questionType === "true_false" && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700">
                Daftar Pernyataan Benar / Salah
              </p>
              {tfStatements.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    value={st.text}
                    onChange={(e) =>
                      setTfStatements((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, text: e.target.value } : item
                        )
                      )
                    }
                    placeholder={`Pernyataan ${idx + 1}`}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                  <select
                    value={st.is_true ? "true" : "false"}
                    onChange={(e) =>
                      setTfStatements((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, is_true: e.target.value === "true" }
                            : item
                        )
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="true">Benar</option>
                    <option value="false">Salah</option>
                  </select>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setTfStatements((prev) => [
                    ...prev,
                    { id: `s${prev.length + 1}`, text: "", is_true: true },
                  ])
                }
                className="text-xs font-semibold text-navy-700 hover:underline"
              >
                + Tambah Pernyataan
              </button>
            </div>
          )}

          {questionType === "matching" && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700">
                Pasangan Menjodohkan (Kiri → Pasangan Benar di Kanan)
              </p>
              {matchingPairs.map((p, idx) => (
                <div key={p.left_id} className="grid grid-cols-2 gap-2">
                  <input
                    value={p.left_text}
                    onChange={(e) =>
                      setMatchingPairs((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, left_text: e.target.value } : item
                        )
                      )
                    }
                    placeholder={`Premis Kiri ${idx + 1}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    value={p.right_text}
                    onChange={(e) =>
                      setMatchingPairs((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, right_text: e.target.value } : item
                        )
                      )
                    }
                    placeholder={`Jawaban Kanan ${idx + 1}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setMatchingPairs((prev) => [
                    ...prev,
                    {
                      left_id: `l${prev.length + 1}`,
                      left_text: "",
                      right_id: `r${prev.length + 1}`,
                      right_text: "",
                    },
                  ])
                }
                className="text-xs font-semibold text-navy-700 hover:underline"
              >
                + Tambah Pasangan
              </button>
            </div>
          )}

          {questionType === "short_answer" && (
            <div className="border-t border-slate-100 pt-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kunci Jawaban Diterima (pisahkan koma jika ada beberapa variasi)
              </label>
              <input
                value={acceptedAnswers}
                onChange={(e) => setAcceptedAnswers(e.target.value)}
                placeholder="Contoh: Jakarta, DKI Jakarta"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          )}

          {questionType === "essay" && (
            <div className="border-t border-slate-100 pt-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rubrik Penilaian Guru (Disimpan di server, tidak dikirim ke siswa)
              </label>
              <textarea
                rows={2}
                value={essayRubric}
                onChange={(e) => setEssayRubric(e.target.value)}
                placeholder="Poin-poin kunci yang harus dijawab siswa..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          )}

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
              Simpan Soal
            </button>
          </div>
        </form>
      )}

      {/* Question Bank List */}
      <div className="space-y-3">
        {questions.length === 0 ? (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
            Belum ada soal pada filter ini.
          </div>
        ) : (
          questions.map((q) => (
            <div
              key={q.id}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded bg-navy-800 text-white text-xs font-bold">
                    No. {q.question_number}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-navy-50 text-navy-800 text-xs font-semibold">
                    {QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}
                  </span>
                  <span className="text-xs text-slate-500">
                    {q.subjects?.name} • {q.points} poin
                    {q.exams?.title ? ` • ${q.exams.title}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(q.id)}
                  className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm text-slate-900 font-medium whitespace-pre-line">
                {q.prompt}
              </p>
              {q.answer_options && q.answer_options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {q.answer_options.map((o) => (
                    <div
                      key={o.id}
                      className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-2 ${
                        o.is_correct
                          ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                          : "bg-slate-50 border-slate-200 text-slate-700"
                      }`}
                    >
                      {o.is_correct && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span>
                        <strong>{o.option_label}.</strong> {o.option_text}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
