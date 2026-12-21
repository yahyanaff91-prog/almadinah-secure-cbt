import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateWarningEscalation } from "@/lib/security/anti-cheat";
import { handleApiError } from "@/lib/api-response";

const violationSchema = z.object({
  violation_type: z.enum([
    "fullscreen_exit",
    "tab_switch",
    "window_blur",
    "visibility_hidden",
    "copy_attempt",
    "paste_attempt",
    "context_menu",
    "shortcut_blocked",
    "duplicate_session",
    "seb_mismatch",
  ]),
  details: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireRole(["student"]);
    const { sessionId } = await context.params;
    const body = violationSchema.parse(await req.json());

    const admin = createAdminClient();
    const { data: session, error: sessErr } = await admin
      .from("student_sessions")
      .select(
        "id, exam_id, student_id, status, violation_count, exams(max_violations_flag), students(full_name, nis, classes(name))"
      )
      .eq("id", sessionId)
      .single();

    if (sessErr || !session || session.student_id !== ctx.studentId) {
      return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
    }

    if (session.status === "submitted" || session.status === "timed_out") {
      return NextResponse.json({ ignored: true });
    }

    const newCount = (session.violation_count ?? 0) + 1;
    const examObj = Array.isArray(session.exams) ? session.exams[0] : session.exams;
    const threshold = (examObj as { max_violations_flag?: number } | null)?.max_violations_flag ?? 3;
    const warning = evaluateWarningEscalation(newCount, threshold);

    const stuObj = Array.isArray(session.students) ? session.students[0] : session.students;
    const clsObj = Array.isArray(stuObj?.classes) ? stuObj?.classes[0] : stuObj?.classes;

    // 1. Insert detailed security log
    await admin.from("violation_logs").insert({
      session_id: session.id,
      exam_id: session.exam_id,
      student_id: session.student_id,
      student_name: (stuObj as { full_name?: string } | null)?.full_name ?? ctx.user.full_name,
      student_nis: (stuObj as { nis?: string } | null)?.nis ?? "-",
      class_name: (clsObj as { name?: string } | null)?.name ?? "-",
      violation_type: body.violation_type,
      warning_number: newCount,
      details: body.details ?? null,
      proctor_status: "pending",
    });

    // 2. Increment counter & flag session at threshold (NEVER delete answers or auto-disqualify)
    await admin
      .from("student_sessions")
      .update({
        violation_count: newCount,
        status: warning.shouldFlagForProctor ? "flagged" : session.status,
      })
      .eq("id", session.id);

    return NextResponse.json({
      violation_count: newCount,
      warning,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
