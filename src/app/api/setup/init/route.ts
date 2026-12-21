import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig, isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { handleApiError } from "@/lib/api-response";

const initSchema = z.object({
  admin_name: z.string().trim().min(2).default("Administrator Almadinah"),
  admin_username: z.string().trim().min(3).default("admin"),
  admin_password: z.string().min(8, "Password admin minimal 8 karakter"),
  create_demo_accounts: z.boolean().default(true),
});

async function createAuthAndProfile(params: {
  username: string;
  password: string;
  fullName: string;
  role: "admin" | "proctor" | "student";
}) {
  const admin = createAdminClient();
  const { emailDomain } = getSupabaseConfig();
  const cleanUsername = params.username.toLowerCase().replace(/\s+/g, "");
  const email = `${cleanUsername}@${emailDomain}`;

  const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
    email,
    password: params.password,
    email_confirm: true,
    user_metadata: { full_name: params.fullName, role: params.role },
  });

  if (authErr || !authCreated.user) {
    throw new Error(authErr?.message ?? `Gagal membuat akun ${cleanUsername}.`);
  }

  const userId = authCreated.user.id;
  const { error: profErr } = await admin.from("users").insert({
    id: userId,
    username: cleanUsername,
    email,
    full_name: params.fullName,
    role: params.role,
    is_active: true,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(userId);
    throw profErr;
  }

  return { userId, username: cleanUsername, email };
}

export async function GET() {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({
        configured: false,
        initialized: false,
        message: "Environment variables Supabase belum diatur di Vercel / .env.local.",
      });
    }

    const admin = createAdminClient();
    const { count, error } = await admin
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");

    if (error) throw error;

    return NextResponse.json({
      configured: true,
      initialized: (count ?? 0) > 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { error: "Environment variables Supabase belum lengkap di server." },
        { status: 503 }
      );
    }

    const admin = createAdminClient();

    // SECURITY GUARD: Only runs once when ZERO admin accounts exist
    const { count } = await admin
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");

    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Inisialisasi awal sudah pernah dilakukan. Halaman setup telah dikunci demi keamanan.",
        },
        { status: 403 }
      );
    }

    const body = initSchema.parse(await req.json());

    // 1. Create primary Admin
    const createdAdmin = await createAuthAndProfile({
      username: body.admin_username,
      password: body.admin_password,
      fullName: body.admin_name,
      role: "admin",
    });

    const accounts: { role: string; username: string; password: string }[] = [
      {
        role: "Admin",
        username: createdAdmin.username,
        password: body.admin_password,
      },
    ];

    // 2. Optionally create Demo Proctor + Demo Student so school can immediately test
    if (body.create_demo_accounts) {
      const proctor = await createAuthAndProfile({
        username: "proktor01",
        password: "ProktorCBT2026!",
        fullName: "Pengawas Ruang 1",
        role: "proctor",
      });

      await admin.from("teachers").upsert(
        {
          user_id: proctor.userId,
          nip: "198501012010011001",
          full_name: "Pengawas Ruang 1",
          specialization: "Pengawas Ujian CBT",
          is_proctor: true,
        },
        { onConflict: "user_id" }
      );

      accounts.push({
        role: "Proktor / Pengawas",
        username: proctor.username,
        password: "ProktorCBT2026!",
      });

      const student = await createAuthAndProfile({
        username: "siswa001",
        password: "SiswaCBT2026!",
        fullName: "Ahmad Fauzan",
        role: "student",
      });

      const { data: cls } = await admin
        .from("classes")
        .select("id")
        .eq("name", "9A SMP")
        .single();

      await admin.from("students").upsert(
        {
          user_id: student.userId,
          nis: "2026001",
          nisn: "0091234567",
          participant_number: "26-09-001",
          full_name: "Ahmad Fauzan",
          class_id: cls?.id ?? null,
          gender: "L",
        },
        { onConflict: "user_id" }
      );

      accounts.push({
        role: "Siswa Demo (Kelas 9A SMP)",
        username: student.username,
        password: "SiswaCBT2026!",
      });
    }

    return NextResponse.json(
      {
        ok: true,
        accounts,
        demo_token: "ALM202",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
