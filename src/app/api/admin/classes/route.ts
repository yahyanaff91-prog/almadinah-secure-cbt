import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const classSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Nama kelas wajib diisi"),
  grade_level: z.string().trim().min(1, "Tingkat kelas wajib diisi"),
  academic_year: z.string().trim().min(4).default("2026/2027"),
});

export async function GET() {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("classes")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = classSchema.parse(await req.json());
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("classes")
      .insert({
        name: body.name,
        grade_level: body.grade_level,
        academic_year: body.academic_year,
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
    const body = classSchema.extend({ id: z.string().uuid() }).parse(await req.json());
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("classes")
      .update({
        name: body.name,
        grade_level: body.grade_level,
        academic_year: body.academic_year,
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
      return NextResponse.json({ error: "ID kelas wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("classes").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
