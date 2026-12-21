import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildClassSummary,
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
    await requireRole(["admin", "teacher", "proctor"]);
    const { examId } = await context.params;
    const admin = createAdminClient();

    const { data: exam, error: examErr } = await admin
      .from("exams")
      .select("id, title, passing_grade, subjects(name)")
      .eq("id", examId)
      .single();

    if (examErr || !exam) {
      return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
    }

    const [resultsRes, sessionsRes, questionsRes, answersRes] = await Promise.all([
      admin
        .from("exam_results")
        .select(
          "*, students(nis, participant_number, full_name, classes(name)), student_sessions(submitted_at, violation_count)"
        )
        .eq("exam_id", examId)
        .order("final_score", { ascending: false }),
      admin
        .from("student_sessions")
        .select("id")
        .eq("exam_id", examId),
      admin
        .from("exam_questions")
        .select("id, question_number, question_type, prompt, points, correct_answer_data")
        .eq("exam_id", examId)
        .order("question_number", { ascending: true }),
      admin
        .from("student_answers")
        .select(
          "id, session_id, question_id, answer_payload, is_correct, score_earned, graded_by, grader_notes, student_sessions!inner(exam_id, students(full_name, nis, classes(name)))"
        )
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

    // Item analysis (Benar / Salah per question)
    const answersList = answersRes.data ?? [];
    const answersByQuestion = new Map<string, typeof answersList>();
    for (const a of answersList) {
      const arr = answersByQuestion.get(a.question_id) ?? [];
      arr.push(a);
      answersByQuestion.set(a.question_id, arr);
    }

    const questionsList = questionsRes.data ?? [];
    const itemAnalysis: ItemAnalysisRow[] = questionsList.map((q) => {
      const qAnswers = answersByQuestion.get(q.id) ?? [];
      const correctCount = qAnswers.filter((a) => a.is_correct === true).length;
      const wrongCount = qAnswers.filter((a) => a.is_correct === false).length;
      const gradedTotal = correctCount + wrongCount;
      const accuracy =
        gradedTotal > 0 ? Number(((correctCount / gradedTotal) * 100).toFixed(1)) : 0;

      return {
        question_number: q.question_number,
        question_type: QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type,
        prompt_excerpt: q.prompt.length > 90 ? `${q.prompt.slice(0, 90)}...` : q.prompt,
        answered_count: qAnswers.length,
        correct_count: correctCount,
        wrong_count: wrongCount,
        accuracy_percent: accuracy,
      };
    });

    // Essay grading queue
    const essayQuestionMap = new Map(
      questionsList
        .filter((q) => q.question_type === "essay")
        .map((q) => [q.id, q])
    );
    const essaySubmissions = answersList
      .filter((a) => essayQuestionMap.has(a.question_id))
      .map((a) => {
        const q = essayQuestionMap.get(a.question_id)!;
        const sess = Array.isArray(a.student_sessions)
          ? a.student_sessions[0]
          : a.student_sessions;
        const stu = Array.isArray(sess?.students) ? sess?.students[0] : sess?.students;
        const cls = Array.isArray(stu?.classes) ? stu?.classes[0] : stu?.classes;
        return {
          answer_id: a.id,
          session_id: a.session_id,
          question_id: a.question_id,
          question_number: q.question_number,
          question_prompt: q.prompt,
          rubric: (q.correct_answer_data as { rubric?: string } | null)?.rubric ?? "",
          max_points: Number(q.points),
          student_name: stu?.full_name ?? "-",
          student_nis: stu?.nis ?? "-",
          class_name: cls?.name ?? "-",
          answer_text: (a.answer_payload as { text?: string } | null)?.text ?? "",
          score_earned: Number(a.score_earned ?? 0),
          is_graded: Boolean(a.graded_by),
          grader_notes: a.grader_notes ?? "",
        };
      });

    return NextResponse.json({
      exam,
      total_sessions: (sessionsRes.data ?? []).length,
      student_rows: studentRows,
      class_summary: classSummary,
      item_analysis: itemAnalysis,
      essay_submissions: essaySubmissions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
