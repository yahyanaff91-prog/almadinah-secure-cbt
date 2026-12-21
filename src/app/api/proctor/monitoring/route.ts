import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin", "proctor"]);
    const admin = createAdminClient();
    const examId = req.nextUrl.searchParams.get("exam_id");

    const { data: exams } = await admin
      .from("exams")
      .select("id, title, status, duration_minutes, start_time, end_time, subjects(name)")
      .order("created_at", { ascending: false });

    let sessionQuery = admin
      .from("student_sessions")
      .select(
        "*, students(id, nis, participant_number, full_name, classes(name)), exams(id, title, status, duration_minutes)"
      )
      .order("updated_at", { ascending: false });

    if (examId) {
      sessionQuery = sessionQuery.eq("exam_id", examId);
    }

    let violationQuery = admin
      .from("violation_logs")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(100);

    if (examId) {
      violationQuery = violationQuery.eq("exam_id", examId);
    }

    const [sessionsRes, violationsRes] = await Promise.all([
      sessionQuery,
      violationQuery,
    ]);

    if (sessionsRes.error) throw sessionsRes.error;
    if (violationsRes.error) throw violationsRes.error;

    // Fetch answer counts per session
    const sessionIds = (sessionsRes.data ?? []).map((s) => s.id);
    const answerCounts = new Map<string, number>();
    if (sessionIds.length > 0) {
      const { data: answers } = await admin
        .from("student_answers")
        .select("session_id")
        .in("session_id", sessionIds);
      for (const a of answers ?? []) {
        answerCounts.set(a.session_id, (answerCounts.get(a.session_id) ?? 0) + 1);
      }
    }

    const enrichedSessions = (sessionsRes.data ?? []).map((s) => ({
      ...s,
      answered_count: answerCounts.get(s.id) ?? 0,
      total_questions: Array.isArray(s.question_order) ? s.question_order.length : 0,
    }));

    return NextResponse.json({
      exams: exams ?? [],
      sessions: enrichedSessions,
      violations: violationsRes.data ?? [],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
