import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { UserProfile, UserRole } from "@/lib/exam/types";

export interface AuthenticatedContext {
  user: UserProfile;
  studentId?: string | null;
  studentClassId?: string | null;
  teacherId?: string | null;
}

export async function getAuthenticatedUser(): Promise<AuthenticatedContext | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("id, username, email, full_name, role, is_active, created_at")
    .eq("id", authUser.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return null;
  }

  let studentId: string | null = null;
  let studentClassId: string | null = null;
  let teacherId: string | null = null;

  if (profile.role === "student") {
    const { data: student } = await admin
      .from("students")
      .select("id, class_id")
      .eq("user_id", profile.id)
      .single();
    studentId = student?.id ?? null;
    studentClassId = student?.class_id ?? null;
  } else if (profile.role === "teacher" || profile.role === "proctor") {
    const { data: teacher } = await admin
      .from("teachers")
      .select("id")
      .eq("user_id", profile.id)
      .single();
    teacherId = teacher?.id ?? null;
  }

  return {
    user: profile as UserProfile,
    studentId,
    studentClassId,
    teacherId,
  };
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await getAuthenticatedUser();
  if (!ctx) {
    throw new AuthError("Sesi login tidak valid. Silakan login kembali.", 401);
  }
  if (!allowedRoles.includes(ctx.user.role)) {
    throw new AuthError(
      "Anda tidak memiliki hak akses untuk melakukan tindakan ini.",
      403
    );
  }
  return ctx;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "proctor":
      return "/proctor";
    case "teacher":
      return "/admin/questions";
    case "student":
      return "/student";
    default:
      return "/login";
  }
}
