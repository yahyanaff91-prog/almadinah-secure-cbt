"use client";

import React, { useState } from "react";
import { ZoomIn, X } from "lucide-react";
import type { AnswerPayload, StudentExamQuestion } from "@/lib/exam/types";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";

interface QuestionRendererProps {
  question: StudentExamQuestion;
  value: AnswerPayload;
  onChange: (next: AnswerPayload) => void;
  disabled?: boolean;
}

export default function QuestionRenderer({
  question,
  value,
  onChange,
  disabled = false,
}: QuestionRendererProps) {
  const [zoomOpen, setZoomOpen] = useState(false);

  const wordCount =
    question.question_type === "essay" && value.text
      ? value.text.trim().split(/\s+/).filter(Boolean).length
      : 0;

  return (
    <div className="space-y-6">
      {/* Question Header Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg bg-navy-800 text-white font-bold text-sm">
            SOAL NO. {question.display_number}
          </span>
          <span className="px-3 py-1 rounded-md bg-navy-50 text-navy-800 text-xs font-semibold border border-navy-100">
            {QUESTION_TYPE_LABELS[question.question_type] ?? question.question_type}
          </span>
        </div>
        <span className="text-xs font-medium text-slate-500">
          Bobot: {question.points} poin
        </span>
      </div>

      {/* Question Prompt (Non-selectable) */}
      <div className="exam-no-select text-base sm:text-lg leading-relaxed text-slate-900 whitespace-pre-line font-normal">
        {question.prompt}
      </div>

      {/* Supporting Image */}
      {question.image_url && (
        <div className="space-y-2">
          <div className="relative inline-block border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={question.image_url}
              alt={`Gambar soal ${question.display_number}`}
              className="max-h-72 object-contain"
              draggable={false}
            />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-900/80 text-white text-xs font-medium"
            >
              <ZoomIn className="h-3.5 w-3.5" /> Perbesar
            </button>
          </div>
          {zoomOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
              onClick={() => setZoomOpen(false)}
            >
              <div className="relative max-w-4xl max-h-[90vh]">
                <button
                  type="button"
                  onClick={() => setZoomOpen(false)}
                  className="absolute -top-10 right-0 text-white flex items-center gap-1 text-sm"
                >
                  <X className="h-5 w-5" /> Tutup
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={question.image_url}
                  alt="Perbesaran gambar soal"
                  className="max-h-[85vh] rounded-lg bg-white"
                  draggable={false}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1. MULTIPLE CHOICE (A - E) */}
      {question.question_type === "multiple_choice" && (
        <div className="space-y-3 exam-no-select">
          {question.options.map((opt) => {
            const selected = value.selected_option_id === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ selected_option_id: opt.id })}
                className={`w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition-colors ${
                  selected
                    ? "bg-navy-50 border-navy-800 shadow-sm"
                    : "bg-white border-slate-200 hover:border-navy-300 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`h-8 w-8 rounded-full shrink-0 flex items-center justify-center font-bold text-sm border-2 ${
                    selected
                      ? "bg-navy-800 text-white border-navy-800"
                      : "bg-white text-navy-900 border-slate-300"
                  }`}
                >
                  {opt.display_label}
                </span>
                <span className="text-base text-slate-900 pt-0.5 leading-relaxed">
                  {opt.option_text}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 2. COMPLEX MULTIPLE CHOICE (Checkbox multi-select) */}
      {question.question_type === "complex_multiple_choice" && (
        <div className="space-y-3 exam-no-select">
          <p className="text-xs font-semibold text-navy-700 bg-navy-50 px-3 py-2 rounded-lg border border-navy-100">
            Petunjuk: Anda dapat memilih lebih dari satu jawaban yang benar.
          </p>
          {question.options.map((opt) => {
            const currentIds = value.selected_option_ids ?? [];
            const checked = currentIds.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = checked
                    ? currentIds.filter((x) => x !== opt.id)
                    : [...currentIds, opt.id];
                  onChange({ selected_option_ids: next });
                }}
                className={`w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition-colors ${
                  checked
                    ? "bg-navy-50 border-navy-800"
                    : "bg-white border-slate-200 hover:border-navy-300"
                }`}
              >
                <span
                  className={`h-7 w-7 rounded-md shrink-0 flex items-center justify-center font-bold text-sm border-2 ${
                    checked
                      ? "bg-navy-800 text-white border-navy-800"
                      : "bg-white text-slate-400 border-slate-300"
                  }`}
                >
                  {checked ? "✓" : opt.display_label}
                </span>
                <span className="text-base text-slate-900 pt-0.5">
                  {opt.option_text}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. TRUE / FALSE MATRIX */}
      {question.question_type === "true_false" && (
        <div className="overflow-x-auto border border-slate-200 rounded-xl exam-no-select">
          <table className="w-full text-sm sm:text-base text-left">
            <thead className="bg-navy-800 text-white">
              <tr>
                <th className="px-4 py-3">Pernyataan</th>
                <th className="px-4 py-3 text-center w-28">Benar</th>
                <th className="px-4 py-3 text-center w-28">Salah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {(question.metadata.statements ?? []).map((stmt) => {
                const map = value.answers ?? {};
                const current = map[stmt.id];
                return (
                  <tr key={stmt.id}>
                    <td className="px-4 py-3.5 text-slate-900">{stmt.text}</td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onChange({
                            answers: { ...map, [stmt.id]: true },
                          })
                        }
                        className={`px-4 py-2 rounded-lg font-bold text-sm border-2 ${
                          current === true
                            ? "bg-navy-800 text-white border-navy-800"
                            : "bg-white text-slate-700 border-slate-300 hover:border-navy-500"
                        }`}
                      >
                        Benar
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onChange({
                            answers: { ...map, [stmt.id]: false },
                          })
                        }
                        className={`px-4 py-2 rounded-lg font-bold text-sm border-2 ${
                          current === false
                            ? "bg-navy-800 text-white border-navy-800"
                            : "bg-white text-slate-700 border-slate-300 hover:border-navy-500"
                        }`}
                      >
                        Salah
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. MATCHING (MENJODOHKAN) */}
      {question.question_type === "matching" && (
        <div className="space-y-3 exam-no-select">
          <p className="text-xs font-semibold text-navy-700 bg-navy-50 px-3 py-2 rounded-lg border border-navy-100">
            Petunjuk: Pilih pasangan yang paling tepat untuk setiap pernyataan di sebelah kiri.
          </p>
          {(question.metadata.left_items ?? []).map((left) => {
            const pairs = value.pairs ?? {};
            return (
              <div
                key={left.id}
                className="p-4 rounded-xl border border-slate-200 bg-white grid grid-cols-1 md:grid-cols-2 gap-3 items-center"
              >
                <div className="font-semibold text-slate-900 text-base">
                  {left.text}
                </div>
                <select
                  disabled={disabled}
                  value={pairs[left.id] ?? ""}
                  onChange={(e) =>
                    onChange({
                      pairs: { ...pairs, [left.id]: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-3 rounded-lg border-2 border-slate-300 focus:border-navy-800 text-sm sm:text-base bg-white"
                >
                  <option value="">-- Pilih Pasangan Jawaban --</option>
                  {(question.metadata.right_items ?? []).map((right) => (
                    <option key={right.id} value={right.id}>
                      {right.text}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. SHORT ANSWER (ISIAN SINGKAT) */}
      {question.question_type === "short_answer" && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-700">
            Ketik Jawaban Singkat Anda:
          </label>
          <input
            type="text"
            disabled={disabled}
            value={value.text ?? ""}
            onChange={(e) => onChange({ text: e.target.value })}
            onPaste={(e) => e.preventDefault()}
            placeholder={
              question.metadata.placeholder ?? "Ketik jawaban singkat di sini..."
            }
            className="w-full px-4 py-3.5 text-base sm:text-lg rounded-xl border-2 border-slate-300 focus:outline-none focus:border-navy-800 bg-white"
          />
        </div>
      )}

      {/* 6. ESSAY (ESAI) */}
      {question.question_type === "essay" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-semibold text-slate-700">
              Tuliskan Jawaban Uraian Anda:
            </label>
            <span className="text-xs text-slate-500">
              {wordCount} kata
              {question.metadata.max_words
                ? ` / maks. ${question.metadata.max_words} kata`
                : ""}
            </span>
          </div>
          <textarea
            rows={7}
            disabled={disabled}
            value={value.text ?? ""}
            onChange={(e) => onChange({ text: e.target.value })}
            onPaste={(e) => e.preventDefault()}
            placeholder="Tuliskan penjelasan jawaban Anda dengan rapi dan jelas..."
            className="w-full px-4 py-3.5 text-base rounded-xl border-2 border-slate-300 focus:outline-none focus:border-navy-800 bg-white leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}
