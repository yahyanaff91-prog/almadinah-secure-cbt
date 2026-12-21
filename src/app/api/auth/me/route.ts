import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthenticatedUser();
  if (!ctx) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  let student = null;
  if (ctx.studentId) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("students")
      .select("id, nis, nisn, participant_number, full_name, class_id, classes(id, name, grade_level)")
      .eq("id", ctx.studentId)
      .single();
    student = data;
  }

  return NextResponse.json({
    user: ctx.user,
    student,
  });
}
