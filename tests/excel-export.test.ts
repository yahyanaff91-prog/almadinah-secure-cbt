import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildClassSummary,
  generateExamExcelBuffer,
  type StudentResultRow,
} from "@/lib/reports/excel-export";

describe("Excel Export & Class Summary Analytics", () => {
  const sampleRows: StudentResultRow[] = [
    {
      nis: "2026001",
      participant_number: "26-09-001",
      full_name: "Ahmad Fauzan",
      class_name: "9A SMP",
      answered_count: 10,
      total_questions: 10,
      correct_count: 9,
      wrong_count: 1,
      essay_pending_count: 0,
      raw_score: 90,
      max_score: 100,
      final_score: 90,
      passed: true,
      violation_count: 0,
      submitted_at: "2026-12-21T03:00:00Z",
    },
    {
      nis: "2026002",
      participant_number: "26-09-002",
      full_name: "Siti Aisyah",
      class_name: "9A SMP",
      answered_count: 10,
      total_questions: 10,
      correct_count: 7,
      wrong_count: 3,
      essay_pending_count: 0,
      raw_score: 70,
      max_score: 100,
      final_score: 70,
      passed: false,
      violation_count: 1,
      submitted_at: "2026-12-21T03:05:00Z",
    },
  ];

  it("computes per-class averages and pass rates", () => {
    const summary = buildClassSummary(sampleRows);
    expect(summary).toHaveLength(1);
    expect(summary[0].class_name).toBe("9A SMP");
    expect(summary[0].average_score).toBe(80);
    expect(summary[0].highest_score).toBe(90);
    expect(summary[0].lowest_score).toBe(70);
    expect(summary[0].pass_rate_percent).toBe(50);
  });

  it("generates a valid multi-sheet .xlsx buffer", () => {
    const classSummary = buildClassSummary(sampleRows);
    const buf = generateExamExcelBuffer({
      examTitle: "Tryout TKA IPA 2026",
      subjectName: "IPA",
      studentRows: sampleRows,
      classSummary,
      itemAnalysis: [
        {
          question_number: 1,
          question_type: "Pilihan Ganda",
          prompt_excerpt: "Organel fotosintesis?",
          answered_count: 2,
          correct_count: 2,
          wrong_count: 0,
          accuracy_percent: 100,
        },
      ],
    });

    const wb = XLSX.read(buf, { type: "buffer" });
    expect(wb.SheetNames).toEqual([
      "Rekap Nilai",
      "Rekap Per Kelas",
      "Analisis Soal",
    ]);
  });
});
