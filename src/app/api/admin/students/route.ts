import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { handleApiError } from "@/lib/api-response";

const createStudentSchema = z.object({
  full_name: z.string().trim().min(2),
  username: z.string().trim().min(3),
  password: z.string().min(6, "Password minimal 6 karakter"),
  nis: z.string().trim().min(2),
  nisn: z.string().trim().optional().nullable(),
  participant_number: z.string().trim().min(2),
  class_id: z.string().uuid().nullable().optional(),
  gender: z.enum(["L", "P"]).optional().nullable(),
});

const updateStudentSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(2).optional(),
  nis: z.string().trim().min(2).optional(),
  nisn: z.string().trim().optional().nullable(),
  participant_number: z.string().trim().min(2).optional(),
  class_id: z.string().uuid().nullable().optional(),
  gender: z.enum(["L", "P"]).optional().nullable(),
  is_active: z.boolean().optional(),
  new_password: z.string().min(6).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin", "proctor", "teacher"]);
    const admin = createAdminClient();
    const classId = req.nextUrl.searchParams.get("class_id");

    let query = admin
      .from("students")
      .select("*, classes(id, name, grade_level), users(username, email)")
      .order("full_name", { ascending: true });

    if (classId) {
      query = query.eq("class_id", classId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = createStudentSchema.parse(await req.json());
    const admin = createAdminClient();
    const { emailDomain } = getSupabaseConfig();

    const cleanUsername = body.username.toLowerCase().replace(/\s+/g, "");
    const email = `${cleanUsername}@${emailDomain}`;

    // 1. Create Supabase Auth user
    const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: true,
      user_metadata: {
        full_name: body.full_name,
        role: "student",
      },
    });

    if (authErr || !authCreated.user) {
      throw new Error(authErr?.message ?? "Gagal membuat akun auth siswa.");
    }

    const userId = authCreated.user.id;

    // 2. Insert public.users profile
    const { error: profileErr } = await admin.from("users").insert({
      id: userId,
      username: cleanUsername,
      email,
      full_name: body.full_name,
      role: "student",
      is_active: true,
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(userId);
      throw profileErr;
    }

    // 3. Insert public.students row
    const { data: student, error: studentErr } = await admin
      .from("students")
      .insert({
        user_id: userId,
        nis: body.nis,
        nisn: body.nisn || null,
        participant_number: body.participant_number,
        full_name: body.full_name,
        class_id: body.class_id || null,
        gender: body.gender || null,
      })
      .select("*, classes(id, name, grade_level), users(username, email)")
      .single();

    if (studentErr) {
      await admin.auth.admin.deleteUser(userId);
      throw studentErr;
    }

    return NextResponse.json({ data: student }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = updateStudentSchema.parse(await req.json());
    const admin = createAdminClient();

    const { data: existing, error: findErr } = await admin
      .from("students")
      .select("id, user_id")
      .eq("id", body.id)
      .single();

    if (findErr || !existing) {
      return NextResponse.json({ error: "Data siswa tidak ditemukan." }, { status: 404 });
    }

    const updates: Record<string, unknown> = {};
    if (body.full_name !== undefined) updates.full_name = body.full_name;
    if (body.nis !== undefined) updates.nis = body.nis;
    if (body.nisn !== undefined) updates.nisn = body.nisn;
    if (body.participant_number !== undefined) updates.participant_number = body.participant_number;
    if (body.class_id !== undefined) updates.class_id = body.class_id;
    if (body.gender !== undefined) updates.gender = body.gender;
    if (body.is_active !== undefined) updates.is_active = body.is_active;

    const { data, error } = await admin
      .from("students")
      .update(updates)
      .eq("id", body.id)
      .select("*, classes(id, name, grade_level), users(username, email)")
      .single();

    if (error) throw error;

    if (body.full_name !== undefined || body.is_active !== undefined) {
      await admin
        .from("users")
        .update({
          ...(body.full_name !== undefined ? { full_name: body.full_name } : {}),
          ...(body.is_active !== undefined ? { is_active: body.is_active } : {}),
        })
        .eq("id", existing.user_id);
    }

    if (body.new_password) {
      await admin.auth.admin.updateUserById(existing.user_id, {
        password: body.new_password,
      });
    }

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
      return NextResponse.json({ error: "ID siswa wajib disertakan." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { data: student } = await admin
      .from("students")
      .select("user_id")
      .eq("id", id)
      .single();

    if (student?.user_id) {
      await admin.auth.admin.deleteUser(student.user_id);
    } else {
      await admin.from("students").delete().eq("id", id);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
