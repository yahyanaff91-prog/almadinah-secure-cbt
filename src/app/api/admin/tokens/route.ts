import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateExamToken } from "@/lib/utils";
import { handleApiError } from "@/lib/api-response";

const createTokenSchema = z.object({
  exam_id: z.string().uuid(),
  valid_minutes: z.number().int().min(5).max(1440).default(120),
  custom_code: z.string().trim().min(5).max(10).optional(),
});

export async function GET() {
  try {
    await requireRole(["admin", "proctor"]);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("exam_tokens")
      .select("*, exams(id, title, status)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRole(["admin", "proctor"]);
    const body = createTokenSchema.parse(await req.json());
    const admin = createAdminClient();

    // Deactivate previous tokens for the same exam
    await admin
      .from("exam_tokens")
      .update({ is_active: false })
      .eq("exam_id", body.exam_id);

    const tokenCode = (body.custom_code || generateExamToken(6)).toUpperCase();
    const expiresAt = new Date(Date.now() + body.valid_minutes * 60_000).toISOString();

    const { data, error } = await admin
      .from("exam_tokens")
      .insert({
        exam_id: body.exam_id,
        token_code: tokenCode,
        is_active: true,
        expires_at: expiresAt,
        generated_by: ctx.user.id,
      })
      .select("*, exams(id, title, status)")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin", "proctor"]);
    const body = z
      .object({
        id: z.string().uuid(),
        is_active: z.boolean(),
      })
      .parse(await req.json());

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("exam_tokens")
      .update({ is_active: body.is_active })
      .eq("id", body.id)
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}
