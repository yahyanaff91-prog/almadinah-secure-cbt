import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeFullExam } from "@/lib/exam/scoring";
import { handleApiError } from "@/lib/api-response";
import type { ExamQuestionFull, StudentAnswerState } from "@/lib/exam/types";

const submitSchema = z
  .object({
    reason: z.enum(["manual", "timeout"]).default("manual"),
    pending_answers: z
      .array(
        z.object({
          question_id: z.string().uuid(),
          answer_payload: z.record(z.unknown()),
          is_flagged_doubt: z.boolean().default(false),
        })
      )
      .optional(),
  })
  .optional();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireRole(["student"]);
    const { sessionId } = await context.params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = submitSchema.parse(rawBody);
    const body = {
      reason: parsed?.reason ?? ("manual" as const),
      pending_answers: parsed?.pending_answers ?? [],
    };

    const admin = createAdminClient();
    const { data: session, error: sessErr } = await admin
      .from("student_sessions")
      .select(
        "*, exams(id, title, passing_grade, show_result_immediately), students(id, class_id)"
      )
      .eq("id", sessionId)
      .single();

    if (sessErr || !session || session.student_id !== ctx.studentId) {
      return NextResponse.json({ error: "Sesi ujian tidak ditemukan." }, { status: 404 });
    }

    const examObj = Array.isArray(session.exams) ? session.exams[0] : session.exams;
    const stuObj = Array.isArray(session.students) ? session.students[0] : session.students;

    // If already submitted, return existing receipt
    if (session.status === "submitted" || session.status === "timed_out") {
      const { data: existingResult } = await admin
        .from("exam_results")
        .select("*")
        .eq("session_id", session.id)
        .single();

      return NextResponse.json({
        already_submitted: true,
        submitted_at: session.submitted_at,
        show_result: Boolean(examObj?.show_result_immediately),
        result: examObj?.show_result_immediately ? existingResult : null,
      });
    }

    // Flush any last-second unsynced offline answers before locking the session
    const nowIso = new Date().toISOString();
    if (body.pending_answers && body.pending_answers.length > 0) {
      await admin.from("student_answers").upsert(
        body.pending_answers.map((a) => ({
          session_id: session.id,
          question_id: a.question_id,
          answer_payload: a.answer_payload,
          is_flagged_doubt: a.is_flagged_doubt,
          answered_at: nowIso,
        })),
        { onConflict: "session_id,question_id" }
      );
    }

    // Fetch full questions WITH answer keys on server ONLY for server-side grading
    const [questionsRes, answersRes] = await Promise.all([
      admin
        .from("exam_questions")
        .select("*, answer_options(*)")
        .eq("exam_id", session.exam_id),
      admin
        .from("student_answers")
        .select("*")
        .eq("session_id", session.id),
    ]);

    const questions = (questionsRes.data ?? []) as unknown as ExamQuestionFull[];
    const answers = (answersRes.data ?? []) as unknown as StudentAnswerState[];

    const gradeSummary = gradeFullExam(
      questions,
      answers,
      Number(examObj?.passing_grade ?? 75)
    );

    // 1. Lock session permanently FIRST
    const finalStatus = body.reason === "timeout" ? "timed_out" : "submitted";
    await admin
      .from("student_sessions")
      .update({
        status: finalStatus,
        submitted_at: nowIso,
        is_locked: false,
      })
      .eq("id", session.id);

    // 2. Store per-question grading scores on student_answers
    for (const item of gradeSummary.per_question) {
      if (item.is_answered) {
        await admin
          .from("student_answers")
          .update({
            is_correct: item.is_correct,
            score_earned: item.score_earned,
          })
          .eq("session_id", session.id)
          .eq("question_id", item.question_id);
      }
    }

    // 3. Upsert exam_results
    const { data: resultRow, error: resErr } = await admin
      .from("exam_results")
      .upsert(
        {
          session_id: session.id,
          exam_id: session.exam_id,
          student_id: session.student_id,
          class_id: stuObj?.class_id ?? null,
          total_questions: gradeSummary.total_questions,
          answered_count: gradeSummary.answered_count,
          correct_count: gradeSummary.correct_count,
          wrong_count: gradeSummary.wrong_count,
          essay_pending_count: gradeSummary.essay_pending_count,
          raw_score: gradeSummary.raw_score,
          max_score: gradeSummary.max_score,
          final_score: gradeSummary.final_score,
          passed: gradeSummary.passed,
          graded_at: nowIso,
        },
        { onConflict: "session_id" }
      )
      .select("*")
      .single();

    if (resErr) throw resErr;

    const showResult = Boolean(examObj?.show_result_immediately);
    return NextResponse.json({
      ok: true,
      submitted_at: nowIso,
      status: finalStatus,
      answered_count: gradeSummary.answered_count,
      total_questions: gradeSummary.total_questions,
      show_result: showResult,
      result: showResult ? resultRow : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
