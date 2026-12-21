import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const actionSchema = z.object({
  action: z.enum([
    "pause_session",
    "resume_session",
    "approve_recovery",
    "toggle_exam_status",
  ]),
  session_id: z.string().uuid().optional(),
  exam_id: z.string().uuid().optional(),
  exam_status: z.enum(["active", "paused", "completed", "scheduled"]).optional(),
  extra_minutes: z.number().int().min(0).max(60).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "proctor"]);
    const body = actionSchema.parse(await req.json());
    const admin = createAdminClient();

    if (body.action === "toggle_exam_status") {
      if (!body.exam_id || !body.exam_status) {
        return NextResponse.json(
          { error: "exam_id dan exam_status wajib diisi." },
          { status: 400 }
        );
      }
      const { data, error } = await admin
        .from("exams")
        .update({ status: body.exam_status })
        .eq("id", body.exam_id)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ data, message: "Status ujian diperbarui." });
    }

    if (!body.session_id) {
      return NextResponse.json(
        { error: "session_id wajib diisi." },
        { status: 400 }
      );
    }

    const { data: session, error: findErr } = await admin
      .from("student_sessions")
      .select("*")
      .eq("id", body.session_id)
      .single();

    if (findErr || !session) {
      return NextResponse.json(
        { error: "Sesi peserta tidak ditemukan." },
        { status: 404 }
      );
    }

    if (session.status === "submitted" || session.status === "timed_out") {
      return NextResponse.json(
        { error: "Sesi ujian yang sudah selesai tidak dapat diubah statusnya." },
        { status: 400 }
      );
    }

    if (body.action === "pause_session") {
      const { data, error } = await admin
        .from("student_sessions")
        .update({ status: "paused_by_proctor" })
        .eq("id", body.session_id)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({
        data,
        message: "Sesi peserta berhasil dijeda sementara.",
      });
    }

    if (body.action === "resume_session") {
      const { data, error } = await admin
        .from("student_sessions")
        .update({ status: "in_progress" })
        .eq("id", body.session_id)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({
        data,
        message: "Sesi peserta diaktifkan kembali.",
      });
    }

    // approve_recovery: unlocks duplicate-session lock, issues fresh token, optionally adds recovery minutes
    const newSessionToken = crypto.randomUUID();
    let updatedEndTime = session.server_end_time;
    if (body.extra_minutes && body.extra_minutes > 0 && session.server_end_time) {
      const currentEnd = new Date(session.server_end_time).getTime();
      const now = Date.now();
      const base = Math.max(currentEnd, now);
      updatedEndTime = new Date(base + body.extra_minutes * 60_000).toISOString();
    }

    const { data, error } = await admin
      .from("student_sessions")
      .update({
        status: "in_progress",
        is_locked: false,
        session_token: newSessionToken,
        server_end_time: updatedEndTime,
        recovery_approved_by: ctx.user.id,
        recovery_approved_at: new Date().toISOString(),
      })
      .eq("id", body.session_id)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({
      data,
      message:
        "Izin pemulihan sesi diberikan. Siswa dapat login kembali dan melanjutkan tanpa kehilangan jawaban.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
