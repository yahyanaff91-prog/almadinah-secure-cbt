import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const examSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Judul ujian wajib diisi"),
  subject_id: z.string().uuid("Mata pelajaran wajib dipilih"),
  class_ids: z.array(z.string().uuid()).default([]),
  description: z.string().optional().nullable(),
  instructions: z.string().optional().nullable(),
  duration_minutes: z.number().int().min(5).max(360),
  start_time: z.string(),
  end_time: z.string(),
  status: z.enum(["draft", "scheduled", "active", "paused", "completed"]).default("draft"),
  shuffle_questions: z.boolean().default(true),
  shuffle_options: z.boolean().default(true),
  show_result_immediately: z.boolean().default(false),
  require_fullscreen: z.boolean().default(true),
  require_seb: z.boolean().default(false),
  passing_grade: z.number().min(0).max(100).default(75),
  max_violations_flag: z.number().int().min(3).max(10).default(3),
});

export async function GET() {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("exams")
      .select("*, subjects(id, code, name), exam_classes(class_id, classes(id, name))")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "teacher"]);
    const body = examSchema.parse(await req.json());
    const admin = createAdminClient();

    const { data: exam, error } = await admin
      .from("exams")
      .insert({
        title: body.title,
        subject_id: body.subject_id,
        created_by: ctx.user.id,
        description: body.description ?? null,
        instructions:
          body.instructions ||
          "Bacalah soal dengan teliti. Ujian menggunakan mode layar penuh (fullscreen) dan tersimpan otomatis.",
        duration_minutes: body.duration_minutes,
        start_time: new Date(body.start_time).toISOString(),
        end_time: new Date(body.end_time).toISOString(),
        status: body.status,
        shuffle_questions: body.shuffle_questions,
        shuffle_options: body.shuffle_options,
        show_result_immediately: body.show_result_immediately,
        require_fullscreen: body.require_fullscreen,
        require_seb: body.require_seb,
        passing_grade: body.passing_grade,
        max_violations_flag: body.max_violations_flag,
      })
      .select("*")
      .single();

    if (error) throw error;

    if (body.class_ids.length > 0) {
      await admin.from("exam_classes").insert(
        body.class_ids.map((cid) => ({
          exam_id: exam.id,
          class_id: cid,
        }))
      );
    }

    return NextResponse.json({ data: exam }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const body = z
      .object({
        id: z.string().uuid(),
        status: z.enum(["draft", "scheduled", "active", "paused", "completed"]).optional(),
        show_result_immediately: z.boolean().optional(),
        require_seb: z.boolean().optional(),
        duration_minutes: z.number().int().min(5).max(360).optional(),
      })
      .parse(await req.json());

    const admin = createAdminClient();
    const { id, ...updates } = body;
    const { data, error } = await admin
      .from("exams")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID ujian wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("exams").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
