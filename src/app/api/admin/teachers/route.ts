import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { handleApiError } from "@/lib/api-response";

const createTeacherSchema = z.object({
  full_name: z.string().trim().min(2),
  username: z.string().trim().min(3),
  password: z.string().min(6),
  nip: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  specialization: z.string().trim().optional().nullable(),
  is_proctor: z.boolean().default(false),
});

export async function GET() {
  try {
    await requireRole(["admin", "proctor"]);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("teachers")
      .select("*, users(username, email, role)")
      .order("full_name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = createTeacherSchema.parse(await req.json());
    const admin = createAdminClient();
    const { emailDomain } = getSupabaseConfig();

    const cleanUsername = body.username.toLowerCase().replace(/\s+/g, "");
    const email = `${cleanUsername}@${emailDomain}`;
    const role = body.is_proctor ? "proctor" : "teacher";

    const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: true,
      user_metadata: { full_name: body.full_name, role },
    });

    if (authErr || !authCreated.user) {
      throw new Error(authErr?.message ?? "Gagal membuat akun guru/pengawas.");
    }

    const userId = authCreated.user.id;
    const { error: profileErr } = await admin.from("users").insert({
      id: userId,
      username: cleanUsername,
      email,
      full_name: body.full_name,
      role,
      is_active: true,
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(userId);
      throw profileErr;
    }

    const { data: teacher, error: teacherErr } = await admin
      .from("teachers")
      .insert({
        user_id: userId,
        nip: body.nip || null,
        full_name: body.full_name,
        phone: body.phone || null,
        specialization: body.specialization || null,
        is_proctor: body.is_proctor,
      })
      .select("*, users(username, email, role)")
      .single();

    if (teacherErr) {
      await admin.auth.admin.deleteUser(userId);
      throw teacherErr;
    }

    return NextResponse.json({ data: teacher }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = z
      .object({
        id: z.string().uuid(),
        full_name: z.string().trim().min(2).optional(),
        nip: z.string().trim().nullable().optional(),
        phone: z.string().trim().nullable().optional(),
        specialization: z.string().trim().nullable().optional(),
        is_proctor: z.boolean().optional(),
        is_active: z.boolean().optional(),
      })
      .parse(await req.json());

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("teachers")
      .select("user_id")
      .eq("id", body.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Data guru tidak ditemukan." }, { status: 404 });
    }

    const { data, error } = await admin
      .from("teachers")
      .update({
        ...(body.full_name !== undefined ? { full_name: body.full_name } : {}),
        ...(body.nip !== undefined ? { nip: body.nip } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.specialization !== undefined ? { specialization: body.specialization } : {}),
        ...(body.is_proctor !== undefined ? { is_proctor: body.is_proctor } : {}),
        ...(body.is_active !== undefined ? { is_active: body.is_active } : {}),
      })
      .eq("id", body.id)
      .select("*, users(username, email, role)")
      .single();

    if (error) throw error;

    await admin
      .from("users")
      .update({
        ...(body.full_name !== undefined ? { full_name: body.full_name } : {}),
        ...(body.is_proctor !== undefined
          ? { role: body.is_proctor ? "proctor" : "teacher" }
          : {}),
        ...(body.is_active !== undefined ? { is_active: body.is_active } : {}),
      })
      .eq("id", existing.user_id);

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
      return NextResponse.json({ error: "ID guru wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { data: teacher } = await admin
      .from("teachers")
      .select("user_id")
      .eq("id", id)
      .single();

    if (teacher?.user_id) {
      await admin.auth.admin.deleteUser(teacher.user_id);
    } else {
      await admin.from("teachers").delete().eq("id", id);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
