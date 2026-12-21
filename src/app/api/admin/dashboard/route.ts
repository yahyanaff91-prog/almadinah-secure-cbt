import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const admin = createAdminClient();

    const [
      studentsRes,
      sessionsRes,
      examsRes,
      violationsRes,
    ] = await Promise.all([
      admin.from("students").select("id, is_active", { count: "exact" }),
      admin
        .from("student_sessions")
        .select("id, exam_id, student_id, status, violation_count, last_heartbeat_at"),
      admin
        .from("exams")
        .select("id, title, status, start_time, end_time, duration_minutes, subjects(name)")
        .order("created_at", { ascending: false })
        .limit(8),
      admin
        .from("violation_logs")
        .select("id, student_name, student_nis, class_name, violation_type, warning_number, proctor_status, occurred_at")
        .order("occurred_at", { ascending: false })
        .limit(10),
    ]);

    const totalRegisteredStudents = studentsRes.count ?? 0;
    const sessions = sessionsRes.data ?? [];

    const inProgressCount = sessions.filter(
      (s) => s.status === "in_progress" || s.status === "paused_by_proctor" || s.status === "flagged"
    ).length;
    const completedCount = sessions.filter(
      (s) => s.status === "submitted" || s.status === "timed_out"
    ).length;
    const suspiciousCount = sessions.filter(
      (s) => s.violation_count > 0 || s.status === "flagged"
    ).length;

    const totalExamParticipants = sessions.length;
    const notStartedCount = Math.max(
      0,
      totalRegisteredStudents - inProgressCount - completedCount
    );

    return NextResponse.json({
      stats: {
        totalRegisteredStudents,
        totalExamParticipants,
        inProgressCount,
        completedCount,
        notStartedCount,
        suspiciousCount,
      },
      recentExams: examsRes.data ?? [],
      recentViolations: violationsRes.data ?? [],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
