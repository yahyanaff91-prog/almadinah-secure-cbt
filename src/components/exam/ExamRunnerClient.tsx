"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  CheckCircle2,
  Wifi,
  WifiOff,
  Maximize2,
  AlertTriangle,
  Grid,
  X,
  Lock,
} from "lucide-react";
import QuestionRenderer from "./QuestionRenderer";
import { formatCountdown } from "@/lib/utils";
import {
  isBlockedExamShortcut,
  VIOLATION_LABELS,
  type WarningEscalationResult,
} from "@/lib/security/anti-cheat";
import {
  clearSyncedAnswers,
  enqueueOfflineAnswer,
  loadOfflineQueue,
} from "@/lib/exam/offline-sync";
import { isAnswerProvided } from "@/lib/exam/scoring";
import type {
  AnswerPayload,
  StudentExamQuestion,
  ViolationType,
} from "@/lib/exam/types";

interface ExamPayload {
  session: {
    id: string;
    status: string;
    violation_count: number;
    remaining_seconds: number;
    server_end_time: string;
    is_seb: boolean;
  };
  exam: {
    id: string;
    title: string;
    duration_minutes: number;
    require_fullscreen: boolean;
    show_result_immediately: boolean;
    max_violations_flag: number;
    subjects?: { name: string } | null;
  };
  student: {
    full_name: string;
    nis: string;
    participant_number: string;
    classes?: { name: string } | null;
  };
  school?: {
    school_name: string;
    school_logo_url?: string | null;
  } | null;
  questions: StudentExamQuestion[];
  answers: {
    question_id: string;
    answer_payload: AnswerPayload;
    is_flagged_doubt: boolean;
  }[];
}

export default function ExamRunnerClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [data, setData] = useState<ExamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  // Exam Navigation & Answer State
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersMap, setAnswersMap] = useState<
    Record<string, { payload: AnswerPayload; doubt: boolean }>
  >({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "offline_saved" | "error"
  >("saved");
  const [isOnline, setIsOnline] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals & Security States
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasEnteredExam, setHasEnteredExam] = useState(false);
  const [isPausedByProctor, setIsPausedByProctor] = useState(false);
  const [warningModal, setWarningModal] = useState<{
    warning: WarningEscalationResult;
    violationType: ViolationType;
  } | null>(null);
  const [violationCount, setViolationCount] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const sessionTokenRef = useRef<string>("");
  const lastViolationTsRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (sessionTokenRef.current) {
      headers["x-exam-session-token"] = sessionTokenRef.current;
    }
    return headers;
  }, []);

  // Sync any queued offline answers back to server
  const flushOfflineQueue = useCallback(async () => {
    const queue = loadOfflineQueue(sessionId);
    const items = Object.values(queue);
    if (items.length === 0) return;

    setSaveStatus("saving");
    try {
      const res = await fetch(`/api/exam/session/${sessionId}/answer`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          answers: items.map((i) => ({
            question_id: i.question_id,
            answer_payload: i.answer_payload,
            is_flagged_doubt: i.is_flagged_doubt,
          })),
        }),
      });
      if (res.ok) {
        clearSyncedAnswers(
          sessionId,
          items.map((i) => ({
            question_id: i.question_id,
            client_updated_at: i.client_updated_at,
          }))
        );
        setSaveStatus("saved");
      } else {
        setSaveStatus("offline_saved");
      }
    } catch {
      setSaveStatus("offline_saved");
    }
  }, [sessionId, getHeaders]);

  // Initial Load
  useEffect(() => {
    sessionTokenRef.current =
      window.sessionStorage.getItem(`cbt_session_token_${sessionId}`) ?? "";
    setIsOnline(navigator.onLine);
    setIsFullscreen(Boolean(document.fullscreenElement));

    fetch(`/api/exam/session/${sessionId}/questions`, {
      headers: getHeaders(),
    })
      .then(async (res) => {
        const json = await res.json();
        if (res.status === 410) {
          router.replace(`/student/exam/${sessionId}/completed`);
          return;
        }
        if (!res.ok) throw new Error(json.error || "Gagal memuat sesi ujian.");
        const payload = json as ExamPayload;
        setData(payload);
        setRemainingSeconds(payload.session.remaining_seconds);
        setViolationCount(payload.session.violation_count);
        setIsPausedByProctor(payload.session.status === "paused_by_proctor");

        // Hydrate answers from server + merge any newer local offline queue entries
        const initial: Record<string, { payload: AnswerPayload; doubt: boolean }> = {};
        for (const a of payload.answers) {
          initial[a.question_id] = {
            payload: a.answer_payload ?? {},
            doubt: Boolean(a.is_flagged_doubt),
          };
        }
        const localQueue = loadOfflineQueue(sessionId);
        for (const qItem of Object.values(localQueue)) {
          initial[qItem.question_id] = {
            payload: qItem.answer_payload,
            doubt: qItem.is_flagged_doubt,
          };
        }
        setAnswersMap(initial);

        if (!payload.exam.require_fullscreen || document.fullscreenElement) {
          setHasEnteredExam(true);
        }
      })
      .catch((e) =>
        setFatalError(e instanceof Error ? e.message : "Gagal membuka halaman ujian.")
      )
      .finally(() => setLoading(false));
  }, [sessionId, getHeaders, router]);

  // Report Anti-Cheating Violation (debounced 2.5s so simultaneous blur+visibility doesn't double-count)
  const reportViolation = useCallback(
    async (type: ViolationType, details?: string) => {
      if (!hasEnteredExam || submitting || autoSubmittedRef.current) return;
      const now = Date.now();
      if (now - lastViolationTsRef.current < 2500) return;
      lastViolationTsRef.current = now;

      try {
        const res = await fetch(`/api/exam/session/${sessionId}/violation`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ violation_type: type, details }),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json.warning) {
          setViolationCount(json.violation_count);
          setWarningModal({
            warning: json.warning,
            violationType: type,
          });
        }
      } catch {
        // Ignore network errors during violation log; next heartbeat stays active
      }
    },
    [hasEnteredExam, submitting, sessionId, getHeaders]
  );

  // Submit Exam (Manual or Auto-Submit on Timeout)
  const submitExam = useCallback(
    async (reason: "manual" | "timeout") => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const pending = Object.values(loadOfflineQueue(sessionId)).map((i) => ({
          question_id: i.question_id,
          answer_payload: i.answer_payload,
          is_flagged_doubt: i.is_flagged_doubt,
        }));

        const res = await fetch(`/api/exam/session/${sessionId}/submit`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ reason, pending_answers: pending }),
        });

        if (res.ok) {
          clearSyncedAnswers(
            sessionId,
            Object.values(loadOfflineQueue(sessionId)).map((i) => ({
              question_id: i.question_id,
              client_updated_at: i.client_updated_at,
            }))
          );
          if (document.fullscreenElement) {
            await document.exitFullscreen().catch(() => {});
          }
          router.replace(`/student/exam/${sessionId}/completed`);
        } else {
          const j = await res.json().catch(() => ({}));
          alert(j.error || "Gagal mengirim ujian. Coba lagi.");
          setSubmitting(false);
        }
      } catch {
        alert("Koneksi terputus saat mengirim ujian. Pastikan internet aktif lalu coba lagi.");
        setSubmitting(false);
      }
    },
    [sessionId, submitting, getHeaders, router]
  );

  // Server-Synced Countdown Timer + Auto-Submit at 00:00
  useEffect(() => {
    if (!data || !hasEnteredExam || isPausedByProctor) return;
    const tick = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            submitExam("timeout");
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [data, hasEnteredExam, isPausedByProctor, submitExam]);

  // 20-Second Heartbeat for Single-Session Security & Server Timer Re-Sync
  useEffect(() => {
    if (!data || !hasEnteredExam) return;
    const hb = setInterval(async () => {
      if (!navigator.onLine) return;
      try {
        const res = await fetch(`/api/exam/session/${sessionId}/heartbeat`, {
          method: "POST",
          headers: getHeaders(),
        });
        const json = await res.json();
        if (res.status === 409 && json.code === "SESSION_TOKEN_MISMATCH") {
          setFatalError(json.error);
          return;
        }
        if (res.ok) {
          setRemainingSeconds(json.remaining_seconds);
          setIsPausedByProctor(
            json.status === "paused_by_proctor" || json.exam_status === "paused"
          );
          if (json.remaining_seconds <= 0 && !autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            submitExam("timeout");
          }
        }
      } catch {
        // Offline tolerance
      }
    }, 20_000);
    return () => clearInterval(hb);
  }, [data, hasEnteredExam, sessionId, getHeaders, submitExam]);

  // Online / Offline Auto-Sync Listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushOfflineQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSaveStatus("offline_saved");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushOfflineQueue]);

  // ANTI-CHEATING EVENT LISTENERS
  useEffect(() => {
    if (!data || !hasEnteredExam) return;

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && data.exam.require_fullscreen && !submitting) {
        reportViolation("fullscreen_exit", "Peserta keluar dari mode layar penuh.");
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        reportViolation(
          "visibility_hidden",
          "Halaman ujian disembunyikan atau berpindah tab."
        );
      }
    };

    const handleWindowBlur = () => {
      reportViolation("window_blur", "Fokus jendela browser berpindah ke luar ujian.");
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      reportViolation("copy_attempt", "Percobaan menyalin teks soal.");
    };

    const handlePaste = (e: ClipboardEvent) => {
      e.preventDefault();
      reportViolation("paste_attempt", "Percobaan menempel teks ke halaman ujian.");
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      reportViolation("context_menu", "Klik kanan diblokir pada halaman ujian.");
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBlockedExamShortcut(e)) {
        e.preventDefault();
        reportViolation("shortcut_blocked", `Shortcut diblokir: ${e.key}`);
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("cut", handleCopy);
    document.addEventListener("paste", handlePaste);
    document.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("cut", handleCopy);
      document.removeEventListener("paste", handlePaste);
      document.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [data, hasEnteredExam, submitting, reportViolation]);

  // Persist Answer (Immediate Local Buffer + Debounced Server Save)
  function persistAnswer(
    questionId: string,
    nextPayload: AnswerPayload,
    nextDoubt: boolean
  ) {
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: { payload: nextPayload, doubt: nextDoubt },
    }));

    const timestamp = Date.now();
    enqueueOfflineAnswer(sessionId, {
      question_id: questionId,
      answer_payload: nextPayload,
      is_flagged_doubt: nextDoubt,
      client_updated_at: timestamp,
    });

    if (!navigator.onLine) {
      setSaveStatus("offline_saved");
      return;
    }

    setSaveStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/exam/session/${sessionId}/answer`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            question_id: questionId,
            answer_payload: nextPayload,
            is_flagged_doubt: nextDoubt,
          }),
        });
        if (res.ok) {
          clearSyncedAnswers(sessionId, [
            { question_id: questionId, client_updated_at: timestamp },
          ]);
          setSaveStatus("saved");
        } else {
          setSaveStatus("offline_saved");
        }
      } catch {
        setSaveStatus("offline_saved");
      }
    }, 450);
  }

  async function enterFullscreen() {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      setIsFullscreen(true);
      setHasEnteredExam(true);
    } catch {
      alert(
        "Browser menolak mode Fullscreen otomatis. Tekan tombol F11 atau izinkan mode layar penuh pada browser Anda."
      );
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm text-center space-y-2">
          <div className="text-navy-800 font-bold text-lg">ALMADINAH SECURE CBT</div>
          <p className="text-sm text-slate-600">Menyiapkan lembar soal ujian aman...</p>
        </div>
      </div>
    );
  }

  if (fatalError || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md w-full bg-white p-6 rounded-xl border border-red-200 shadow-sm space-y-4 text-center">
          <AlertTriangle className="h-10 w-10 text-red-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Sesi Ujian Dihentikan</h2>
          <p className="text-sm text-slate-600">{fatalError ?? "Data tidak tersedia."}</p>
          <button
            type="button"
            onClick={() => router.push("/student")}
            className="w-full py-2.5 rounded-lg bg-navy-800 text-white font-semibold text-sm"
          >
            Kembali ke Portal Siswa
          </button>
        </div>
      </div>
    );
  }

  const currentQuestion = data.questions[currentIndex];
  if (!currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md w-full bg-white p-6 rounded-xl border border-slate-200 text-center space-y-3">
          <h2 className="text-lg font-bold text-navy-900">Soal Belum Tersedia</h2>
          <p className="text-sm text-slate-600">
            Ujian ini belum memiliki butir soal. Hubungi Proktor atau Administrator.
          </p>
        </div>
      </div>
    );
  }
  const currentAnswerState = answersMap[currentQuestion.id] ?? {
    payload: {},
    doubt: false,
  };

  const answeredCount = data.questions.filter((q) =>
    isAnswerProvided(q.question_type, answersMap[q.id]?.payload)
  ).length;
  const doubtCount = data.questions.filter((q) => answersMap[q.id]?.doubt).length;
  const unansweredCount = data.questions.length - answeredCount;

  // FULLSCREEN MANDATORY GATE BEFORE STARTING OR IF EXITED
  const needsFullscreenGate =
    data.exam.require_fullscreen && (!hasEnteredExam || !isFullscreen);

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 select-none">
      {/* FULLSCREEN GATE OVERLAY */}
      {needsFullscreenGate && !warningModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/95 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="h-14 w-14 rounded-2xl bg-navy-100 text-navy-800 flex items-center justify-center mx-auto">
              <Maximize2 className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-navy-900">
                Aktifkan Mode Layar Penuh (Fullscreen)
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Sesuai standar keamanan TKA, ujian <strong>{data.exam.title}</strong> wajib dikerjakan dalam mode layar penuh. Jawaban Anda yang sebelumnya telah tersimpan tetap aman.
              </p>
            </div>
            <button
              type="button"
              onClick={enterFullscreen}
              className="w-full py-3.5 px-5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-base flex items-center justify-center gap-2"
            >
              <Maximize2 className="h-5 w-5" />
              Masuk Layar Penuh & Tampilkan Soal
            </button>
          </div>
        </div>
      )}

      {/* PROCTOR PAUSE OVERLAY */}
      {isPausedByProctor && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl p-6 text-center space-y-3">
            <Lock className="h-10 w-10 text-amber-600 mx-auto" />
            <h2 className="text-lg font-bold text-navy-900">Ujian Dijeda Pengawas</h2>
            <p className="text-sm text-slate-600">
              Sesi ujian Anda sedang dijeda sementara oleh Proktor/Pengawas. Jawaban Anda tersimpan aman. Halaman akan otomatis terbuka saat pengawas mengaktifkan kembali sesi.
            </p>
          </div>
        </div>
      )}

      {/* PROGRESSIVE ANTI-CHEATING WARNING MODAL */}
      {warningModal && (
        <div className="fixed inset-0 z-50 bg-red-950/85 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-2xl border-4 border-red-600 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="h-8 w-8 shrink-0" />
              <div>
                <h2 className="text-lg font-extrabold">{warningModal.warning.title}</h2>
                <p className="text-xs font-semibold text-red-600">
                  {VIOLATION_LABELS[warningModal.violationType]}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {warningModal.warning.message}
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Total pelanggaran tercatat: <strong>{violationCount}x</strong>. Jawaban Anda tidak dihapus dan tetap tersimpan.
            </div>
            <button
              type="button"
              onClick={async () => {
                setWarningModal(null);
                if (data.exam.require_fullscreen && !document.fullscreenElement) {
                  await enterFullscreen();
                }
              }}
              className="w-full py-3 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-sm"
            >
              Saya Mengerti — Kembali ke Layar Penuh
            </button>
          </div>
        </div>
      )}

      {/* CONFIRM FINISH EXAM MODAL */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-navy-900">Konfirmasi Selesai Ujian</h2>
            <p className="text-sm text-slate-600">
              Setelah ujian diakhiri, jawaban Anda akan dikunci permanen dan tidak dapat diubah kembali.
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-lg bg-navy-50 border border-navy-100">
                <div className="text-xl font-bold text-navy-800">{answeredCount}</div>
                <div className="text-[11px] text-slate-600">Dijawab</div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                <div className="text-xl font-bold text-amber-700">{doubtCount}</div>
                <div className="text-[11px] text-slate-600">Ragu-ragu</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-100 border border-slate-200">
                <div className="text-xl font-bold text-slate-700">{unansweredCount}</div>
                <div className="text-[11px] text-slate-600">Kosong</div>
              </div>
            </div>
            {unansweredCount > 0 && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                Masih ada <strong>{unansweredCount} soal</strong> yang belum dijawab. Apakah Anda yakin ingin mengakhiri ujian?
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="flex-1 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitExam("manual")}
                className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {submitting ? "Mengirim..." : "Ya, Selesai Ujian"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TKA-STYLE HEADER */}
      <header className="bg-navy-800 text-white border-b-4 border-amber-400 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              {data.school?.school_logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={data.school.school_logo_url}
                  alt="Logo"
                  className="h-8 w-8 object-contain"
                />
              ) : (
                <ShieldCheck className="h-6 w-6 text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base truncate">
                {data.exam.title}
              </h1>
              <p className="text-xs text-navy-200 truncate">
                {data.student.full_name} • No: {data.student.participant_number} •{" "}
                {data.student.classes?.name ?? "-"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Server Countdown Timer */}
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-mono font-extrabold text-base sm:text-lg border ${
                remainingSeconds <= 300
                  ? "bg-red-600 border-red-400 text-white animate-pulse"
                  : remainingSeconds <= 600
                  ? "bg-amber-500 border-amber-300 text-navy-950"
                  : "bg-navy-900 border-navy-600 text-amber-300"
              }`}
            >
              <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold"
            >
              <Grid className="h-4 w-4" /> Soal
            </button>
          </div>
        </div>
      </header>

      {/* MAIN BODY: QUESTION AREA + NUMBER SIDEBAR */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* QUESTION PANEL */}
        <main className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
          <QuestionRenderer
            question={currentQuestion}
            value={currentAnswerState.payload}
            disabled={submitting || isPausedByProctor}
            onChange={(nextPayload) =>
              persistAnswer(currentQuestion.id, nextPayload, currentAnswerState.doubt)
            }
          />

          {/* NAVIGATION BUTTONS */}
          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 font-bold text-sm sm:text-base"
            >
              <ChevronLeft className="h-5 w-5" />
              Sebelumnya
            </button>

            <button
              type="button"
              onClick={() =>
                persistAnswer(
                  currentQuestion.id,
                  currentAnswerState.payload,
                  !currentAnswerState.doubt
                )
              }
              className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm sm:text-base border-2 transition-colors ${
                currentAnswerState.doubt
                  ? "bg-amber-400 border-amber-500 text-navy-950"
                  : "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
              }`}
            >
              <Flag className="h-4 w-4" />
              {currentAnswerState.doubt ? "Ditandai Ragu-ragu" : "Tandai Ragu-ragu"}
            </button>

            {currentIndex < data.questions.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((i) => Math.min(data.questions.length - 1, i + 1))
                }
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-sm sm:text-base"
              >
                Berikutnya
                <ChevronRight className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base"
              >
                <CheckCircle2 className="h-5 w-5" />
                Selesai Ujian
              </button>
            )}
          </div>
        </main>

        {/* DESKTOP SIDEBAR: QUESTION NUMBERS 1-50+ */}
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sticky top-20 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h2 className="font-bold text-sm text-navy-900">Navigasi Nomor Soal</h2>
            <span className="text-xs font-semibold text-slate-500">
              {answeredCount}/{data.questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 max-h-[52vh] overflow-y-auto pr-1">
            {data.questions.map((q, idx) => {
              const st = answersMap[q.id];
              const answered = isAnswerProvided(q.question_type, st?.payload);
              const doubt = Boolean(st?.doubt);
              const active = idx === currentIndex;

              let tileClass =
                "bg-white text-slate-700 border-slate-300 hover:border-navy-400";
              if (doubt) {
                tileClass = "bg-amber-400 text-navy-950 border-amber-500";
              } else if (answered) {
                tileClass = "bg-navy-800 text-white border-navy-800";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-10 rounded-lg border-2 font-bold text-sm transition-all ${tileClass} ${
                    active ? "ring-2 ring-offset-1 ring-blue-500 scale-105" : ""
                  }`}
                >
                  {q.display_number}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="h-4 w-4 rounded bg-navy-800 inline-block" />
              <span>Sudah Dijawab ({answeredCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-4 w-4 rounded bg-amber-400 border border-amber-500 inline-block" />
              <span>Ragu-ragu ({doubtCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-4 w-4 rounded bg-white border-2 border-slate-300 inline-block" />
              <span>Belum Dijawab ({unansweredCount})</span>
            </div>
          </div>

          {violationCount > 0 && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              Peringatan Keamanan: {violationCount}x tercatat
            </div>
          )}
        </aside>
      </div>

      {/* MOBILE QUESTION DRAWER */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden flex justify-end">
          <div className="w-80 max-w-full bg-white h-full p-4 flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-bold text-navy-900">Daftar Nomor Soal</h2>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2 overflow-y-auto flex-1 content-start">
              {data.questions.map((q, idx) => {
                const st = answersMap[q.id];
                const answered = isAnswerProvided(q.question_type, st?.payload);
                const doubt = Boolean(st?.doubt);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setMobileNavOpen(false);
                    }}
                    className={`h-11 rounded-lg border-2 font-bold text-sm ${
                      doubt
                        ? "bg-amber-400 text-navy-950 border-amber-500"
                        : answered
                        ? "bg-navy-800 text-white border-navy-800"
                        : "bg-white text-slate-700 border-slate-300"
                    }`}
                  >
                    {q.display_number}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TKA-STYLE FOOTER */}
      <footer className="bg-white border-t border-slate-200 sticky bottom-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                isOnline ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {isOnline ? (
                <Wifi className="h-4 w-4" />
              ) : (
                <WifiOff className="h-4 w-4" />
              )}
              {saveStatus === "saving"
                ? "Menyimpan jawaban..."
                : saveStatus === "offline_saved"
                ? "Offline — Tersimpan lokal (akan sinkron otomatis)"
                : "Jawaban tersimpan otomatis"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            Selesai Ujian
          </button>
        </div>
      </footer>
    </div>
  );
}
