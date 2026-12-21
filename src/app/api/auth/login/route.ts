import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getHomePathForRole } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-response";
import type { UserRole } from "@/lib/exam/types";

const loginSchema = z.object({
  identifier: z.string().trim().min(2, "Username atau email wajib diisi"),
  password: z.string().min(4, "Password minimal 4 karakter"),
  expectedRole: z.enum(["admin", "proctor", "teacher", "student"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          error:
            "Supabase belum dikonfigurasi. Lengkapi file .env.local sesuai panduan README.",
        },
        { status: 503 }
      );
    }

    const body = loginSchema.parse(await req.json());
    const admin = createAdminClient();

    // Support login via username OR email
    let resolvedEmail = body.identifier;
    if (!body.identifier.includes("@")) {
      const { data: userRow, error: lookupErr } = await admin
        .from("users")
        .select("email, is_active, role")
        .ilike("username", body.identifier)
        .single();

      if (lookupErr || !userRow) {
        return NextResponse.json(
          { error: "Username atau password tidak sesuai." },
          { status: 401 }
        );
      }

      if (!userRow.is_active) {
        return NextResponse.json(
          { error: "Akun Anda sedang dinonaktifkan. Hubungi Administrator." },
          { status: 403 }
        );
      }

      resolvedEmail = userRow.email;
    }

    const supabase = await createServerSupabaseClient();
    const { data: authData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password: body.password,
      });

    if (signInError || !authData.user) {
      return NextResponse.json(
        { error: "Username/email atau password salah." },
        { status: 401 }
      );
    }

    const { data: profile, error: profileErr } = await admin
      .from("users")
      .select("id, username, email, full_name, role, is_active")
      .eq("id", authData.user.id)
      .single();

    if (profileErr || !profile || !profile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Profil pengguna tidak ditemukan atau tidak aktif." },
        { status: 403 }
      );
    }

    // Optional role portal check (e.g. Student trying to sign in on Admin tab)
    if (body.expectedRole) {
      const role = profile.role as UserRole;
      const roleMatches =
        body.expectedRole === role ||
        (body.expectedRole === "admin" && role === "teacher");
      if (!roleMatches) {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            error: `Akun ini terdaftar sebagai ${role.toUpperCase()}. Silakan pilih tab login yang sesuai.`,
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json({
      user: profile,
      redirectTo: getHomePathForRole(profile.role as UserRole),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
