import * as XLSX from "xlsx";

export interface StudentResultRow {
  nis: string;
  participant_number: string;
  full_name: string;
  class_name: string;
  answered_count: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  essay_pending_count: number;
  raw_score: number;
  max_score: number;
  final_score: number;
  passed: boolean;
  violation_count: number;
  submitted_at: string | null;
}

export interface ClassSummaryRow {
  class_name: string;
  total_participants: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
  passed_count: number;
  pass_rate_percent: number;
}

export interface ItemAnalysisRow {
  question_number: number;
  question_type: string;
  prompt_excerpt: string;
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  accuracy_percent: number;
}

export function buildClassSummary(rows: StudentResultRow[]): ClassSummaryRow[] {
  const byClass = new Map<string, StudentResultRow[]>();
  for (const r of rows) {
    const key = r.class_name || "Tanpa Kelas";
    const list = byClass.get(key) ?? [];
    list.push(r);
    byClass.set(key, list);
  }

  return Array.from(byClass.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([className, list]) => {
      const scores = list.map((x) => Number(x.final_score));
      const sum = scores.reduce((acc, v) => acc + v, 0);
      const passedCount = list.filter((x) => x.passed).length;
      return {
        class_name: className,
        total_participants: list.length,
        average_score: Number((sum / list.length).toFixed(2)),
        highest_score: Math.max(...scores),
        lowest_score: Math.min(...scores),
        passed_count: passedCount,
        pass_rate_percent: Number(((passedCount / list.length) * 100).toFixed(1)),
      };
    });
}

export function generateExamExcelBuffer(params: {
  examTitle: string;
  subjectName: string;
  studentRows: StudentResultRow[];
  classSummary: ClassSummaryRow[];
  itemAnalysis: ItemAnalysisRow[];
}): Buffer {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Nilai Peserta
  const studentSheetData = params.studentRows.map((r, i) => ({
    No: i + 1,
    NIS: r.nis,
    "Nomor Peserta": r.participant_number,
    "Nama Siswa": r.full_name,
    Kelas: r.class_name,
    Dijawab: `${r.answered_count}/${r.total_questions}`,
    Benar: r.correct_count,
    Salah: r.wrong_count,
    "Esai Pending": r.essay_pending_count,
    "Skor Mentah": `${r.raw_score}/${r.max_score}`,
    "Nilai Akhir": r.final_score,
    Status: r.passed ? "LULUS" : "BELUM LULUS",
    "Jml Pelanggaran": r.violation_count,
    "Waktu Selesai": r.submitted_at
      ? new Date(r.submitted_at).toLocaleString("id-ID")
      : "-",
  }));

  const ws1 = XLSX.utils.json_to_sheet(
    studentSheetData.length > 0
      ? studentSheetData
      : [{ Keterangan: "Belum ada peserta yang menyelesaikan ujian." }]
  );
  XLSX.utils.book_append_sheet(wb, ws1, "Rekap Nilai");

  // Sheet 2: Rekap Per Kelas
  const classSheetData = params.classSummary.map((c) => ({
    Kelas: c.class_name,
    "Jumlah Peserta": c.total_participants,
    "Rata-rata": c.average_score,
    "Nilai Tertinggi": c.highest_score,
    "Nilai Terendah": c.lowest_score,
    "Jumlah Lulus": c.passed_count,
    "Persentase Lulus (%)": c.pass_rate_percent,
  }));

  const ws2 = XLSX.utils.json_to_sheet(
    classSheetData.length > 0
      ? classSheetData
      : [{ Keterangan: "Belum ada data kelas." }]
  );
  XLSX.utils.book_append_sheet(wb, ws2, "Rekap Per Kelas");

  // Sheet 3: Analisis Butir Soal
  const itemSheetData = params.itemAnalysis.map((it) => ({
    "No Soal": it.question_number,
    "Tipe Soal": it.question_type,
    "Cuplikan Soal": it.prompt_excerpt,
    "Total Menjawab": it.answered_count,
    "Jumlah Benar": it.correct_count,
    "Jumlah Salah": it.wrong_count,
    "Tingkat Benar (%)": it.accuracy_percent,
  }));

  const ws3 = XLSX.utils.json_to_sheet(
    itemSheetData.length > 0
      ? itemSheetData
      : [{ Keterangan: "Belum ada analisis soal." }]
  );
  XLSX.utils.book_append_sheet(wb, ws3, "Analisis Soal");

  const arrayBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return Buffer.from(arrayBuffer);
}
