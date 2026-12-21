import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const singleAnswerSchema = z.object({
  question_id: z.string().uuid(),
  answer_payload: z.record(z.unknown()),
  is_flagged_doubt: z.boolean().default(false),
});

const bodySchema = z.union([
  singleAnswerSchema,
  z.object({
    answers: z.array(singleAnswerSchema).min(1).max(100),
  }),
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireRole(["student"]);
    const { sessionId } = await context.params;
    const sessionToken = req.headers.get("x-exam-session-token");

    const parsed = bodySchema.parse(await req.json());
    const items = "answers" in parsed ? parsed.answers : [parsed];

    const admin = createAdminClient();
    const { data: session, error: sessErr } = await admin
      .from("student_sessions")
      .select("id, student_id, session_token, status, server_end_time")
      .eq("id", sessionId)
      .single();

    if (sessErr || !session || session.student_id !== ctx.studentId) {
      return NextResponse.json({ error: "Sesi tidak valid." }, { status: 404 });
    }

    if (sessionToken && session.session_token !== sessionToken) {
      return NextResponse.json(
        { error: "Token sesi tidak cocok.", code: "SESSION_TOKEN_MISMATCH" },
        { status: 409 }
      );
    }

    if (session.status === "submitted" || session.status === "timed_out") {
      return NextResponse.json(
        { error: "Jawaban tidak dapat diubah karena ujian sudah selesai." },
        { status: 403 }
      );
    }

    if (session.status === "paused_by_proctor") {
      return NextResponse.json(
        { error: "Sesi ujian sedang dijeda oleh pengawas." },
        { status: 423 }
      );
    }

    // Allow a small 15-second network grace buffer for final auto-save before submit
    if (
      session.server_end_time &&
      Date.now() > new Date(session.server_end_time).getTime() + 15_000
    ) {
      return NextResponse.json(
        { error: "Waktu ujian telah habis.", code: "TIME_EXPIRED" },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const rows = items.map((item) => ({
      session_id: session.id,
      question_id: item.question_id,
      answer_payload: item.answer_payload,
      is_flagged_doubt: item.is_flagged_doubt,
      answered_at: nowIso,
    }));

    const { error: upsertErr } = await admin
      .from("student_answers")
      .upsert(rows, { onConflict: "session_id,question_id" });

    if (upsertErr) throw upsertErr;

    await admin
      .from("student_sessions")
      .update({ last_heartbeat_at: nowIso })
      .eq("id", session.id);

    return NextResponse.json({
      ok: true,
      saved_count: rows.length,
      saved_at: nowIso,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
