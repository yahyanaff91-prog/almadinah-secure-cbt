import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const subjectSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2, "Kode mata pelajaran wajib diisi"),
  name: z.string().trim().min(2, "Nama mata pelajaran wajib diisi"),
  grade_level: z.string().trim().default("Umum"),
  description: z.string().optional().nullable(),
});

export async function GET() {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("subjects")
      .select("*")
      .order("code", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = subjectSchema.parse(await req.json());
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("subjects")
      .insert({
        code: body.code.toUpperCase(),
        name: body.name,
        grade_level: body.grade_level,
        description: body.description ?? null,
      })
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = subjectSchema.extend({ id: z.string().uuid() }).parse(await req.json());
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("subjects")
      .update({
        code: body.code.toUpperCase(),
        name: body.name,
        grade_level: body.grade_level,
        description: body.description ?? null,
      })
      .eq("id", body.id)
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
      return NextResponse.json({ error: "ID mata pelajaran wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("subjects").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
