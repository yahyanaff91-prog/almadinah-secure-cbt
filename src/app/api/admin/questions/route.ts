import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const optionInputSchema = z.object({
  option_label: z.string().min(1),
  option_text: z.string().min(1),
  image_url: z.string().optional().nullable(),
  is_correct: z.boolean().default(false),
  sort_order: z.number().int().default(0),
});

const questionInputSchema = z.object({
  exam_id: z.string().uuid().nullable().optional(),
  subject_id: z.string().uuid(),
  question_number: z.number().int().min(1).default(1),
  question_type: z.enum([
    "multiple_choice",
    "complex_multiple_choice",
    "true_false",
    "matching",
    "short_answer",
    "essay",
  ]),
  prompt: z.string().trim().min(3, "Teks pertanyaan wajib diisi"),
  image_url: z.string().optional().nullable(),
  points: z.number().positive().default(1),
  metadata: z.record(z.unknown()).optional().default({}),
  correct_answer_data: z.record(z.unknown()).optional().nullable(),
  options: z.array(optionInputSchema).optional().default([]),
});

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin", "teacher"]);
    const admin = createAdminClient();
    const examId = req.nextUrl.searchParams.get("exam_id");
    const subjectId = req.nextUrl.searchParams.get("subject_id");

    let query = admin
      .from("exam_questions")
      .select("*, subjects(name, code), exams(title), answer_options(*)")
      .order("question_number", { ascending: true })
      .order("created_at", { ascending: true });

    if (examId) query = query.eq("exam_id", examId);
    if (subjectId) query = query.eq("subject_id", subjectId);

    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "teacher"]);
    const body = questionInputSchema.parse(await req.json());
    const admin = createAdminClient();

    const { data: question, error } = await admin
      .from("exam_questions")
      .insert({
        exam_id: body.exam_id ?? null,
        subject_id: body.subject_id,
        question_number: body.question_number,
        question_type: body.question_type,
        prompt: body.prompt,
        image_url: body.image_url || null,
        points: body.points,
        metadata: body.metadata ?? {},
        correct_answer_data: body.correct_answer_data ?? null,
        created_by: ctx.user.id,
      })
      .select("*")
      .single();

    if (error) throw error;

    if (
      (body.question_type === "multiple_choice" ||
        body.question_type === "complex_multiple_choice") &&
      body.options.length > 0
    ) {
      const { error: optErr } = await admin.from("answer_options").insert(
        body.options.map((opt, idx) => ({
          question_id: question.id,
          option_label: opt.option_label,
          option_text: opt.option_text,
          image_url: opt.image_url || null,
          is_correct: opt.is_correct,
          sort_order: idx + 1,
        }))
      );
      if (optErr) throw optErr;
    }

    return NextResponse.json({ data: question }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireRole(["admin", "teacher"]);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID soal wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("exam_questions").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
