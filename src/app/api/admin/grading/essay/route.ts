import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeFullExam } from "@/lib/exam/scoring";
import { handleApiError } from "@/lib/api-response";
import type { ExamQuestionFull, StudentAnswerState } from "@/lib/exam/types";

const gradeEssaySchema = z.object({
  answer_id: z.string().uuid(),
  score_earned: z.number().min(0),
  grader_notes: z.string().max(500).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "teacher"]);
    const body = gradeEssaySchema.parse(await req.json());
    const admin = createAdminClient();

    const { data: ans, error: ansErr } = await admin
      .from("student_answers")
      .select("id, session_id, question_id, exam_questions(points, exam_id)")
      .eq("id", body.answer_id)
      .single();

    if (ansErr || !ans) {
      return NextResponse.json({ error: "Jawaban esai tidak ditemukan." }, { status: 404 });
    }

    const qObj = Array.isArray(ans.exam_questions)
      ? ans.exam_questions[0]
      : ans.exam_questions;
    const maxPts = Number(qObj?.points ?? 10);
    const boundedScore = Math.min(maxPts, Math.max(0, body.score_earned));

    await admin
      .from("student_answers")
      .update({
        score_earned: boundedScore,
        is_correct: boundedScore >= maxPts * 0.6,
        graded_by: ctx.user.id,
        grader_notes: body.grader_notes ?? null,
      })
      .eq("id", ans.id);

    // Recalculate exam_results for this session
    const { data: session } = await admin
      .from("student_sessions")
      .select("id, exam_id, student_id, exams(passing_grade), students(class_id)")
      .eq("id", ans.session_id)
      .single();

    if (session) {
      const [questionsRes, allAnswersRes] = await Promise.all([
        admin
          .from("exam_questions")
          .select("*, answer_options(*)")
          .eq("exam_id", session.exam_id),
        admin
          .from("student_answers")
          .select("*")
          .eq("session_id", session.id),
      ]);

      const examObj = Array.isArray(session.exams) ? session.exams[0] : session.exams;
      const stuObj = Array.isArray(session.students) ? session.students[0] : session.students;

      const summary = gradeFullExam(
        (questionsRes.data ?? []) as unknown as ExamQuestionFull[],
        (allAnswersRes.data ?? []) as unknown as (StudentAnswerState & {
          score_earned?: number;
          is_correct?: boolean | null;
          graded_by?: string | null;
        })[],
        Number(examObj?.passing_grade ?? 75)
      );

      await admin
        .from("exam_results")
        .upsert(
          {
            session_id: session.id,
            exam_id: session.exam_id,
            student_id: session.student_id,
            class_id: stuObj?.class_id ?? null,
            total_questions: summary.total_questions,
            answered_count: summary.answered_count,
            correct_count: summary.correct_count,
            wrong_count: summary.wrong_count,
            essay_pending_count: summary.essay_pending_count,
            raw_score: summary.raw_score,
            max_score: summary.max_score,
            final_score: summary.final_score,
            passed: summary.passed,
            graded_at: new Date().toISOString(),
          },
          { onConflict: "session_id" }
        );
    }

    return NextResponse.json({ ok: true, score_earned: boundedScore });
  } catch (error) {
    return handleApiError(error);
  }
}
