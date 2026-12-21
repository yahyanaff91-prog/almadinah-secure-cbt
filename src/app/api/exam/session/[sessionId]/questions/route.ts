import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeQuestionsForStudent } from "@/lib/exam/sanitizer";
import { handleApiError } from "@/lib/api-response";
import type { ExamQuestionFull } from "@/lib/exam/types";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireRole(["student"]);
    const { sessionId } = await context.params;
    const sessionToken = req.headers.get("x-exam-session-token");

    const admin = createAdminClient();
    const { data: session, error: sessErr } = await admin
      .from("student_sessions")
      .select(
        "*, exams(id, title, duration_minutes, instructions, require_fullscreen, require_seb, show_result_immediately, status, max_violations_flag, subjects(name)), students(id, full_name, nis, participant_number, classes(name))"
      )
      .eq("id", sessionId)
      .single();

    if (sessErr || !session || session.student_id !== ctx.studentId) {
      return NextResponse.json(
        { error: "Sesi ujian tidak ditemukan atau bukan milik Anda." },
        { status: 404 }
      );
    }

    if (sessionToken && session.session_token !== sessionToken) {
      return NextResponse.json(
        {
          error:
            "Sesi Anda telah berpindah atau dipulihkan dari perangkat lain. Silakan muat ulang atau hubungi pengawas.",
          code: "SESSION_TOKEN_MISMATCH",
        },
        { status: 409 }
      );
    }

    if (session.status === "submitted" || session.status === "timed_out") {
      return NextResponse.json(
        {
          error: "Ujian telah selesai.",
          code: "SESSION_COMPLETED",
          status: session.status,
        },
        { status: 410 }
      );
    }

    const [questionsRes, answersRes, settingsRes] = await Promise.all([
      admin
        .from("exam_questions")
        .select(
          "id, exam_id, subject_id, question_number, question_type, prompt, image_url, points, metadata, answer_options(id, question_id, option_label, option_text, image_url, sort_order)"
        )
        .eq("exam_id", session.exam_id),
      admin
        .from("student_answers")
        .select("question_id, answer_payload, is_flagged_doubt, updated_at")
        .eq("session_id", session.id),
      admin
        .from("app_settings")
        .select("school_name, school_logo_url")
        .eq("id", 1)
        .single(),
    ]);

    if (questionsRes.error) throw questionsRes.error;

    // STRICTLY STRIP ALL ANSWER KEYS BEFORE RETURNING TO STUDENT BROWSER
    const sanitizedQuestions = sanitizeQuestionsForStudent(
      (questionsRes.data ?? []) as unknown as ExamQuestionFull[],
      Array.isArray(session.question_order) ? session.question_order : [],
      (session.option_orders ?? {}) as Record<string, string[]>
    );

    const serverNow = new Date().toISOString();
    const remainingSeconds = session.server_end_time
      ? Math.max(
          0,
          Math.floor(
            (new Date(session.server_end_time).getTime() - Date.now()) / 1000
          )
        )
      : 0;

    return NextResponse.json({
      session: {
        id: session.id,
        status: session.status,
        violation_count: session.violation_count,
        started_at: session.started_at,
        server_end_time: session.server_end_time,
        server_now: serverNow,
        remaining_seconds: remainingSeconds,
        is_seb: session.is_seb,
      },
      exam: session.exams,
      student: session.students,
      school: settingsRes.data,
      questions: sanitizedQuestions,
      answers: answersRes.data ?? [],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
