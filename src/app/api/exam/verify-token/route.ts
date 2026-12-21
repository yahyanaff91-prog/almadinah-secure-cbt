import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { deterministicShuffle } from "@/lib/exam/shuffle";
import { detectDeviceEnvironment } from "@/lib/security/anti-cheat";
import { handleApiError } from "@/lib/api-response";

const verifySchema = z.object({
  exam_id: z.string().uuid(),
  token_code: z.string().trim().min(4, "Token ujian wajib diisi"),
  existing_session_token: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["student"]);
    if (!ctx.studentId) {
      return NextResponse.json({ error: "Profil siswa tidak ditemukan." }, { status: 404 });
    }

    const body = verifySchema.parse(await req.json());
    const admin = createAdminClient();

    // 1. Validate Exam
    const { data: exam, error: examErr } = await admin
      .from("exams")
      .select("*, exam_classes(class_id)")
      .eq("id", body.exam_id)
      .single();

    if (examErr || !exam) {
      return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
    }

    if (exam.status !== "active") {
      return NextResponse.json(
        { error: `Ujian belum/tidak aktif (status saat ini: ${exam.status}). Hubungi pengawas.` },
        { status: 403 }
      );
    }

    const now = new Date();
    if (now < new Date(exam.start_time) || now > new Date(exam.end_time)) {
      return NextResponse.json(
        { error: "Waktu pelaksanaan ujian di luar jadwal yang ditentukan." },
        { status: 403 }
      );
    }

    // Verify class eligibility
    const assignedClasses = exam.exam_classes ?? [];
    if (
      assignedClasses.length > 0 &&
      !assignedClasses.some((c: { class_id: string }) => c.class_id === ctx.studentClassId)
    ) {
      return NextResponse.json(
        { error: "Kelas Anda tidak terdaftar sebagai peserta ujian ini." },
        { status: 403 }
      );
    }

    // 2. Check Safe Exam Browser if required
    const ua = req.headers.get("user-agent") ?? "";
    const sebHeader = Boolean(
      req.headers.get("x-safeexambrowser-requesthash") ||
        req.headers.get("x-safeexambrowser-configkeyhash")
    );
    const deviceEnv = detectDeviceEnvironment(ua, sebHeader);

    if (exam.require_seb && !deviceEnv.isSafeExamBrowser) {
      return NextResponse.json(
        {
          error:
            "Ujian ini mewajibkan penggunaan Safe Exam Browser (SEB). Silakan buka melalui file konfigurasi .seb dari pengawas.",
        },
        { status: 403 }
      );
    }

    // 3. Server-Side Token Validation
    const { data: tokenRow, error: tokenErr } = await admin
      .from("exam_tokens")
      .select("*")
      .eq("exam_id", exam.id)
      .eq("token_code", body.token_code.toUpperCase())
      .eq("is_active", true)
      .single();

    if (tokenErr || !tokenRow) {
      return NextResponse.json(
        { error: "Token ujian tidak valid atau sudah dinonaktifkan." },
        { status: 400 }
      );
    }

    if (new Date(tokenRow.expires_at) < now) {
      return NextResponse.json(
        { error: "Token ujian sudah kedaluwarsa. Minta token terbaru kepada pengawas." },
        { status: 400 }
      );
    }

    // 4. Single-Session Security Check
    const { data: existingSession } = await admin
      .from("student_sessions")
      .select("*")
      .eq("exam_id", exam.id)
      .eq("student_id", ctx.studentId)
      .single();

    if (existingSession) {
      if (
        existingSession.status === "submitted" ||
        existingSession.status === "timed_out"
      ) {
        return NextResponse.json(
          { error: "Anda sudah menyelesaikan ujian ini dan tidak dapat mengerjakannya ulang." },
          { status: 403 }
        );
      }

      if (existingSession.status === "paused_by_proctor") {
        return NextResponse.json(
          { error: "Sesi ujian Anda sedang dijeda oleh pengawas." },
          { status: 403 }
        );
      }

      // Check if another active device holds the session lock
      const lastBeatMs = existingSession.last_heartbeat_at
        ? new Date(existingSession.last_heartbeat_at).getTime()
        : 0;
      const recentlyActive = Date.now() - lastBeatMs < 90_000; // active within 90s
      const sameDeviceToken =
        body.existing_session_token &&
        body.existing_session_token === existingSession.session_token;

      if (existingSession.is_locked && !sameDeviceToken && recentlyActive) {
        // Log duplicate session attempt without deleting answers
        const { data: stu } = await admin
          .from("students")
          .select("full_name, nis, classes(name)")
          .eq("id", ctx.studentId)
          .single();

        const classObj = Array.isArray(stu?.classes) ? stu?.classes[0] : stu?.classes;
        await admin.from("violation_logs").insert({
          session_id: existingSession.id,
          exam_id: exam.id,
          student_id: ctx.studentId,
          student_name: stu?.full_name ?? ctx.user.full_name,
          student_nis: stu?.nis ?? "-",
          class_name: (classObj as { name?: string } | null)?.name ?? "-",
          violation_type: "duplicate_session",
          warning_number: existingSession.violation_count + 1,
          details: "Percobaan login bersamaan dari perangkat/browser lain.",
        });

        return NextResponse.json(
          {
            error:
              "Akun Anda masih aktif pada sesi perangkat lain. Minta Proktor/Pengawas memberikan Izin Pemulihan Sesi apabila terjadi gangguan teknis.",
          },
          { status: 409 }
        );
      }

      // Resume existing session (either same browser or proctor unlocked via recovery)
      const activeToken = existingSession.is_locked
        ? existingSession.session_token
        : existingSession.session_token;

      await admin
        .from("student_sessions")
        .update({
          is_locked: true,
          is_seb: deviceEnv.isSafeExamBrowser,
          last_heartbeat_at: now.toISOString(),
        })
        .eq("id", existingSession.id);

      return NextResponse.json({
        session_id: existingSession.id,
        session_token: activeToken,
        resumed: true,
      });
    }

    // 5. Initialize brand-new session with shuffled question & option order
    const { data: questions, error: qErr } = await admin
      .from("exam_questions")
      .select("id, question_number, answer_options(id, sort_order)")
      .eq("exam_id", exam.id)
      .order("question_number", { ascending: true });

    if (qErr || !questions || questions.length === 0) {
      return NextResponse.json(
        { error: "Belum ada soal yang tersedia untuk ujian ini." },
        { status: 400 }
      );
    }

    const sessionToken = crypto.randomUUID();
    const rawQuestionIds = questions.map((q) => q.id);
    const questionOrder = exam.shuffle_questions
      ? deterministicShuffle(rawQuestionIds, `${sessionToken}:questions`)
      : rawQuestionIds;

    const optionOrders: Record<string, string[]> = {};
    for (const q of questions) {
      const opts = (q.answer_options ?? [])
        .slice()
        .sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order)
        .map((o: { id: string }) => o.id);
      if (opts.length > 0) {
        optionOrders[q.id] = exam.shuffle_options
          ? deterministicShuffle(opts, `${sessionToken}:opt:${q.id}`)
          : opts;
      }
    }

    const examHardEndMs = new Date(exam.end_time).getTime();
    const durationEndMs = now.getTime() + exam.duration_minutes * 60_000;
    const serverEndTime = new Date(Math.min(examHardEndMs, durationEndMs)).toISOString();

    const { data: createdSession, error: sessErr } = await admin
      .from("student_sessions")
      .insert({
        exam_id: exam.id,
        student_id: ctx.studentId,
        session_token: sessionToken,
        status: "in_progress",
        started_at: now.toISOString(),
        server_end_time: serverEndTime,
        last_heartbeat_at: now.toISOString(),
        question_order: questionOrder,
        option_orders: optionOrders,
        is_locked: true,
        is_seb: deviceEnv.isSafeExamBrowser,
        device_info: { userAgent: ua.slice(0, 250) },
        ip_address: req.headers.get("x-forwarded-for") ?? "unknown",
      })
      .select("id, session_token")
      .single();

    if (sessErr || !createdSession) throw sessErr;

    return NextResponse.json({
      session_id: createdSession.id,
      session_token: createdSession.session_token,
      resumed: false,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
