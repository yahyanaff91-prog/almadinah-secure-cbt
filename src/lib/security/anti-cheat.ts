import type { ViolationType } from "@/lib/exam/types";

export interface WarningEscalationResult {
  warningNumber: number;
  level: 1 | 2 | 3;
  title: string;
  message: string;
  shouldFlagForProctor: boolean;
  /**
   * Per policy: NEVER automatically delete answers or disqualify a student.
   */
  autoDisqualify: false;
  deleteAnswers: false;
}

export const VIOLATION_LABELS: Record<ViolationType, string> = {
  fullscreen_exit: "Keluar dari Mode Layar Penuh (Fullscreen)",
  tab_switch: "Berpindah Tab Browser",
  window_blur: "Jendela Ujian Kehilangan Fokus",
  visibility_hidden: "Halaman Ujian Disembunyikan / Diminimize",
  copy_attempt: "Percobaan Menyalin (Copy) Soal",
  paste_attempt: "Percobaan Menempel (Paste) Teks",
  context_menu: "Klik Kanan pada Halaman Ujian",
  shortcut_blocked: "Menekan Shortcut Browser Terlarang",
  duplicate_session: "Percobaan Login Ganda pada Akun Sama",
  seb_mismatch: "Perangkat Tidak Menggunakan Safe Exam Browser",
};

/**
 * Evaluates progressive warning levels:
 * - 1st violation: Peringatan 1
 * - 2nd violation: Peringatan 2
 * - 3rd+ violation: Peringatan 3 & Tandai peserta untuk diperiksa pengawas
 * NEVER deletes answers or auto-disqualifies.
 */
export function evaluateWarningEscalation(
  newViolationCount: number,
  threshold = 3
): WarningEscalationResult {
  const safeThreshold = Math.max(3, threshold);

  if (newViolationCount <= 1) {
    return {
      warningNumber: 1,
      level: 1,
      title: "PERINGATAN 1",
      message:
        "Sistem mendeteksi aktivitas di luar ketentuan ujian. Tetap fokus di layar penuh dan jangan berpindah tab atau jendela. Kejadian ini telah dicatat.",
      shouldFlagForProctor: false,
      autoDisqualify: false,
      deleteAnswers: false,
    };
  }

  if (newViolationCount === 2) {
    return {
      warningNumber: 2,
      level: 2,
      title: "PERINGATAN 2",
      message:
        "Ini adalah peringatan kedua. Satu pelanggaran lagi akan menandai akun ujian Anda untuk pemeriksaan langsung oleh Pengawas / Proktor. Jawaban Anda tetap aman tersimpan.",
      shouldFlagForProctor: false,
      autoDisqualify: false,
      deleteAnswers: false,
    };
  }

  return {
    warningNumber: newViolationCount,
    level: 3,
    title: `PERINGATAN ${newViolationCount} — DITANDAI UNTUK PENGAWAS`,
    message:
      newViolationCount >= safeThreshold
        ? "Batas peringatan telah tercapai. Status ujian Anda telah ditandai untuk diperiksa oleh Pengawas / Proktor. Jawaban Anda tidak dihapus; silakan tetap tenang, kembali ke layar penuh, dan lanjutkan sesuai arahan pengawas."
        : "Aktivitas mencurigakan kembali terdeteksi dan telah dicatat untuk pengawas.",
    shouldFlagForProctor: newViolationCount >= safeThreshold,
    autoDisqualify: false,
    deleteAnswers: false,
  };
}

export interface BrowserLockdownCapabilities {
  isSafeExamBrowser: boolean;
  isKioskCandidate: boolean;
  userAgent: string;
  browserObservableProtections: string[];
  osLevelRequirementsNote: string;
}

export function detectDeviceEnvironment(
  userAgent: string,
  sebHeaderPresent = false
): BrowserLockdownCapabilities {
  const uaLower = userAgent.toLowerCase();
  const isSafeExamBrowser =
    sebHeaderPresent || uaLower.includes("seb/") || uaLower.includes("safeexambrowser");
  const isKioskCandidate =
    isSafeExamBrowser || uaLower.includes("cros") || uaLower.includes("kiosk");

  return {
    isSafeExamBrowser,
    isKioskCandidate,
    userAgent,
    browserObservableProtections: [
      "Deteksi dan wajib mode Fullscreen",
      "Deteksi perpindahan tab (Visibility API)",
      "Deteksi kehilangan fokus jendela (Window Blur)",
      "Blokir copy, paste, klik kanan, seleksi teks, dan shortcut browser umum",
      "Kunci sesi tunggal per akun siswa (Single-Session Lock)",
      "Pencatatan log pelanggaran otomatis ke server",
    ],
    osLevelRequirementsNote:
      "Browser web biasa tidak dapat memblokir aplikasi sistem operasi lain, tangkapan layar tingkat OS (PrintScreen/Snipping Tool), atau shortcut sistem seperti Alt+Tab/Win+Tab. Untuk penguncian perangkat penuh setara TKA nasional, jalankan ujian melalui Safe Exam Browser (SEB) atau Chromebook / Windows Kiosk Mode.",
  };
}

/**
 * Checks whether a keyboard event is a blocked shortcut during an exam.
 */
export function isBlockedExamShortcut(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  const key = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;

  if (key === "f12") return true;
  if (mod && ["c", "v", "x", "u", "s", "p", "a"].includes(key)) return true;
  if (mod && e.shiftKey && ["i", "j", "c", "k"].includes(key)) return true;
  return false;
}
