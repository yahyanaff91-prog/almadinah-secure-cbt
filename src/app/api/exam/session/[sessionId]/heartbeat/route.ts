import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireRole(["student"]);
    const { sessionId } = await context.params;
    const sessionToken = req.headers.get("x-exam-session-token");

    const admin = createAdminClient();
    const { data: session } = await admin
      .from("student_sessions")
      .select("id, student_id, session_token, status, server_end_time, violation_count, exams(status)")
      .eq("id", sessionId)
      .single();

    if (!session || session.student_id !== ctx.studentId) {
      return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
    }

    if (sessionToken && session.session_token !== sessionToken) {
      return NextResponse.json(
        {
          valid: false,
          code: "SESSION_TOKEN_MISMATCH",
          error: "Sesi aktif telah dipindahkan atau dipulihkan oleh pengawas.",
        },
        { status: 409 }
      );
    }

    const now = Date.now();
    await admin
      .from("student_sessions")
      .update({ last_heartbeat_at: new Date(now).toISOString() })
      .eq("id", session.id);

    const remainingSeconds = session.server_end_time
      ? Math.max(0, Math.floor((new Date(session.server_end_time).getTime() - now) / 1000))
      : 0;

    const examObj = Array.isArray(session.exams) ? session.exams[0] : session.exams;

    return NextResponse.json({
      valid: true,
      status: session.status,
      exam_status: (examObj as { status?: string } | null)?.status ?? "active",
      remaining_seconds: remainingSeconds,
      violation_count: session.violation_count,
      server_now: new Date(now).toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
