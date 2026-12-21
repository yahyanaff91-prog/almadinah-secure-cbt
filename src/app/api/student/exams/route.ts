import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const ctx = await requireRole(["student"]);
    if (!ctx.studentId) {
      return NextResponse.json(
        { error: "Data profil siswa tidak ditemukan." },
        { status: 404 }
      );
    }

    const admin = createAdminClient();
    const { data: student, error: studentErr } = await admin
      .from("students")
      .select("id, nis, nisn, participant_number, full_name, class_id, classes(id, name, grade_level)")
      .eq("id", ctx.studentId)
      .single();

    if (studentErr || !student) {
      return NextResponse.json({ error: "Data siswa tidak valid." }, { status: 404 });
    }

    const { data: settings } = await admin
      .from("app_settings")
      .select("school_name, school_subtitle, school_logo_url, academic_year")
      .eq("id", 1)
      .single();

    // Find exams assigned to this student's class (or exams with no class restriction)
    const { data: allExams } = await admin
      .from("exams")
      .select(
        "id, title, description, instructions, duration_minutes, start_time, end_time, status, require_fullscreen, require_seb, show_result_immediately, subjects(code, name), exam_classes(class_id)"
      )
      .in("status", ["scheduled", "active", "paused", "completed"])
      .order("start_time", { ascending: true });

    const assignedExams = (allExams ?? []).filter((ex) => {
      const ec = ex.exam_classes ?? [];
      if (ec.length === 0) return true;
      return ec.some((c: { class_id: string }) => c.class_id === student.class_id);
    });

    const { data: sessions } = await admin
      .from("student_sessions")
      .select("id, exam_id, status, started_at, server_end_time, submitted_at, violation_count")
      .eq("student_id", student.id);

    const sessionByExam = new Map((sessions ?? []).map((s) => [s.exam_id, s]));

    const examsWithSession = assignedExams.map((ex) => ({
      ...ex,
      session: sessionByExam.get(ex.id) ?? null,
    }));

    return NextResponse.json({
      student,
      settings,
      exams: examsWithSession,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
