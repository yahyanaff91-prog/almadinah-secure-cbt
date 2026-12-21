import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ShieldCheck, ArrowLeft } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTimeID } from "@/lib/utils";

export default async function ExamCompletedPage(props: {
  params: Promise<{ sessionId: string }>;
}) {
  const ctx = await getAuthenticatedUser();
  if (!ctx || ctx.user.role !== "student") {
    redirect("/login");
  }

  const { sessionId } = await props.params;
  const admin = createAdminClient();

  const { data: session } = await admin
    .from("student_sessions")
    .select(
      "id, status, submitted_at, student_id, exams(title, show_result_immediately, passing_grade, subjects(name)), students(full_name, nis, participant_number, classes(name))"
    )
    .eq("id", sessionId)
    .single();

  if (!session || session.student_id !== ctx.studentId) {
    redirect("/student");
  }

  const examObj = Array.isArray(session.exams) ? session.exams[0] : session.exams;
  const stuObj = Array.isArray(session.students) ? session.students[0] : session.students;
  const clsObj = Array.isArray(stuObj?.classes) ? stuObj?.classes[0] : stuObj?.classes;

  let result = null;
  if (examObj?.show_result_immediately) {
    const { data } = await admin
      .from("exam_results")
      .select("*")
      .eq("session_id", session.id)
      .single();
    result = data;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <header className="bg-navy-800 text-white border-b-4 border-amber-400">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-3">
          <ShieldCheck className="h-7 w-7 text-amber-300" />
          <div>
            <h1 className="font-bold text-base sm:text-lg">ALMADINAH SECURE CBT</h1>
            <p className="text-xs text-navy-200">Bukti Penyelesaian Ujian</p>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 text-center space-y-5">
          <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-10 w-10" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-navy-900">Ujian Telah Selesai</h2>
            <p className="text-sm text-slate-600 mt-1">
              Seluruh jawaban Anda telah terkunci dan tersimpan dengan aman di server.
            </p>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-left text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Nama Peserta</span>
              <span className="font-semibold text-slate-900">{stuObj?.full_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Nomor Peserta / NIS</span>
              <span className="font-mono font-semibold">
                {stuObj?.participant_number} / {stuObj?.nis}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kelas</span>
              <span className="font-semibold">{clsObj?.name ?? "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Mata Ujian</span>
              <span className="font-semibold text-navy-800">{examObj?.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Waktu Selesai</span>
              <span className="font-semibold">{formatDateTimeID(session.submitted_at)}</span>
            </div>
          </div>

          {result ? (
            <div className="p-5 rounded-xl bg-navy-50 border-2 border-navy-200 space-y-2">
              <p className="text-xs font-semibold uppercase text-navy-700">
                Nilai Akhir Sementara
              </p>
              <p className="text-4xl font-extrabold text-navy-900">
                {Number(result.final_score).toFixed(1)}
              </p>
              <p className="text-xs text-slate-600">
                Benar: {result.correct_count} • Salah: {result.wrong_count}
                {result.essay_pending_count > 0
                  ? ` • ${result.essay_pending_count} soal esai menunggu penilaian guru`
                  : ""}
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Sesuai pengaturan sekolah, nilai hasil ujian akan diumumkan oleh guru atau administrator setelah seluruh sesi selesai.
            </div>
          )}

          <Link
            href="/student"
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-semibold text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Portal Peserta
          </Link>
        </div>
      </main>
    </div>
  );
}
