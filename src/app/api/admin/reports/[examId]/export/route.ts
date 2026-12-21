import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildClassSummary,
  generateExamExcelBuffer,
  type ItemAnalysisRow,
  type StudentResultRow,
} from "@/lib/reports/excel-export";
import { QUESTION_TYPE_LABELS } from "@/lib/utils";
import { handleApiError } from "@/lib/api-response";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  try {
    await requireRole(["admin", "teacher"]);
    const { examId } = await context.params;
    const admin = createAdminClient();

    const { data: exam, error: examErr } = await admin
      .from("exams")
      .select("id, title, subjects(name)")
      .eq("id", examId)
      .single();

    if (examErr || !exam) {
      return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
    }

    const [resultsRes, questionsRes, answersRes] = await Promise.all([
      admin
        .from("exam_results")
        .select(
          "*, students(nis, participant_number, full_name, classes(name)), student_sessions(submitted_at, violation_count)"
        )
        .eq("exam_id", examId)
        .order("final_score", { ascending: false }),
      admin
        .from("exam_questions")
        .select("id, question_number, question_type, prompt")
        .eq("exam_id", examId)
        .order("question_number", { ascending: true }),
      admin
        .from("student_answers")
        .select("question_id, is_correct, student_sessions!inner(exam_id)")
        .eq("student_sessions.exam_id", examId),
    ]);

    const studentRows: StudentResultRow[] = (resultsRes.data ?? []).map((r) => {
      const stu = Array.isArray(r.students) ? r.students[0] : r.students;
      const cls = Array.isArray(stu?.classes) ? stu?.classes[0] : stu?.classes;
      const sess = Array.isArray(r.student_sessions)
        ? r.student_sessions[0]
        : r.student_sessions;
      return {
        nis: stu?.nis ?? "-",
        participant_number: stu?.participant_number ?? "-",
        full_name: stu?.full_name ?? "-",
        class_name: cls?.name ?? "Tanpa Kelas",
        answered_count: r.answered_count,
        total_questions: r.total_questions,
        correct_count: r.correct_count,
        wrong_count: r.wrong_count,
        essay_pending_count: r.essay_pending_count,
        raw_score: Number(r.raw_score),
        max_score: Number(r.max_score),
        final_score: Number(r.final_score),
        passed: Boolean(r.passed),
        violation_count: sess?.violation_count ?? 0,
        submitted_at: sess?.submitted_at ?? r.graded_at,
      };
    });

    const classSummary = buildClassSummary(studentRows);

    const answers = answersRes.data ?? [];
    const itemAnalysis: ItemAnalysisRow[] = (questionsRes.data ?? []).map((q) => {
      const qAns = answers.filter((a) => a.question_id === q.id);
      const correctCount = qAns.filter((a) => a.is_correct === true).length;
      const wrongCount = qAns.filter((a) => a.is_correct === false).length;
      const gradedTotal = correctCount + wrongCount;
      return {
        question_number: q.question_number,
        question_type: QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type,
        prompt_excerpt: q.prompt.slice(0, 80),
        answered_count: qAns.length,
        correct_count: correctCount,
        wrong_count: wrongCount,
        accuracy_percent:
          gradedTotal > 0 ? Number(((correctCount / gradedTotal) * 100).toFixed(1)) : 0,
      };
    });

    const subjObj = Array.isArray(exam.subjects) ? exam.subjects[0] : exam.subjects;
    const buffer = generateExamExcelBuffer({
      examTitle: exam.title,
      subjectName: (subjObj as { name?: string } | null)?.name ?? "-",
      studentRows,
      classSummary,
      itemAnalysis,
    });

    const slug = exam.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="rekap-nilai-${slug || examId}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
