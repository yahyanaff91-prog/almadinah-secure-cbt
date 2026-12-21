import { describe, it, expect } from "vitest";
import { sanitizeQuestionsForStudent } from "@/lib/exam/sanitizer";
import { deterministicShuffle } from "@/lib/exam/shuffle";
import {
  detectDeviceEnvironment,
  evaluateWarningEscalation,
  isBlockedExamShortcut,
} from "@/lib/security/anti-cheat";
import { generateSebConfigXml } from "@/lib/security/seb-config";
import {
  clearSyncedAnswers,
  enqueueOfflineAnswer,
  loadOfflineQueue,
} from "@/lib/exam/offline-sync";
import type { ExamQuestionFull } from "@/lib/exam/types";

describe("Answer Key Protection & Deterministic Shuffling", () => {
  it("NEVER leaks correct_answer_data or option is_correct to students", () => {
    const raw: ExamQuestionFull[] = [
      {
        id: "q1",
        exam_id: "e1",
        subject_id: "s1",
        question_number: 1,
        question_type: "multiple_choice",
        prompt: "2 + 2 = ?",
        points: 10,
        correct_answer_data: { accepted_answers: ["4"] },
        answer_options: [
          { id: "o1", question_id: "q1", option_label: "A", option_text: "3", is_correct: false, sort_order: 1 },
          { id: "o2", question_id: "q1", option_label: "B", option_text: "4", is_correct: true, sort_order: 2 },
        ],
      },
    ];

    const sanitized = sanitizeQuestionsForStudent(raw, ["q1"], { q1: ["o2", "o1"] });
    const serialized = JSON.stringify(sanitized);

    expect(serialized).not.toContain("is_correct");
    expect(serialized).not.toContain("correct_answer_data");
    expect(serialized).not.toContain("accepted_answers");
    expect(sanitized[0].options[0].id).toBe("o2");
    expect(sanitized[0].options[0].display_label).toBe("A");
  });

  it("produces consistent shuffle order for the same session seed", () => {
    const items = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"];
    const run1 = deterministicShuffle(items, "session-abc");
    const run2 = deterministicShuffle(items, "session-abc");
    const otherSession = deterministicShuffle(items, "session-xyz");

    expect(run1).toEqual(run2);
    expect(run1).not.toEqual(otherSession);
  });
});

describe("Anti-Cheating Warning Policy & SEB Integration", () => {
  it("escalates warnings 1 -> 2 -> 3 (flag for proctor) without deleting answers or auto-disqualifying", () => {
    const w1 = evaluateWarningEscalation(1, 3);
    expect(w1.level).toBe(1);
    expect(w1.shouldFlagForProctor).toBe(false);
    expect(w1.autoDisqualify).toBe(false);
    expect(w1.deleteAnswers).toBe(false);

    const w2 = evaluateWarningEscalation(2, 3);
    expect(w2.level).toBe(2);
    expect(w2.shouldFlagForProctor).toBe(false);

    const w3 = evaluateWarningEscalation(3, 3);
    expect(w3.level).toBe(3);
    expect(w3.shouldFlagForProctor).toBe(true);
    expect(w3.autoDisqualify).toBe(false);
    expect(w3.deleteAnswers).toBe(false);
  });

  it("blocks copy/paste/devtools keyboard shortcuts", () => {
    expect(
      isBlockedExamShortcut({ key: "c", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toBe(true);
    expect(
      isBlockedExamShortcut({ key: "F12", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toBe(true);
    expect(
      isBlockedExamShortcut({ key: "a", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toBe(false);
  });

  it("detects Safe Exam Browser and provides valid .seb XML config", () => {
    const seb = detectDeviceEnvironment("Mozilla/5.0 SEB/3.7.0", false);
    expect(seb.isSafeExamBrowser).toBe(true);

    const chrome = detectDeviceEnvironment("Mozilla/5.0 Chrome/125.0", false);
    expect(chrome.isSafeExamBrowser).toBe(false);
    expect(chrome.osLevelRequirementsNote).toContain("Safe Exam Browser");

    const xml = generateSebConfigXml({
      examTitle: "TKA IPA 2026",
      startUrl: "https://cbt.almadinah.sch.id/login",
    });
    expect(xml).toContain("<key>startURL</key>");
    expect(xml).toContain("https://cbt.almadinah.sch.id/login");
    expect(xml).toContain("<key>enableAltTab</key>");
  });
});

describe("Offline Answer Buffer Resilience", () => {
  it("retains newer edits when older synced items are cleared", () => {
    const memory = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
      removeItem: (k: string) => {
        memory.delete(k);
      },
    };

    enqueueOfflineAnswer(
      "sess-1",
      { question_id: "q1", answer_payload: { selected_option_id: "A" }, is_flagged_doubt: false, client_updated_at: 1000 },
      mockStorage
    );
    enqueueOfflineAnswer(
      "sess-1",
      { question_id: "q1", answer_payload: { selected_option_id: "B" }, is_flagged_doubt: true, client_updated_at: 2000 },
      mockStorage
    );

    // Clearing timestamp 1000 must NOT delete newer edit at timestamp 2000
    clearSyncedAnswers("sess-1", [{ question_id: "q1", client_updated_at: 1000 }], mockStorage);
    const remaining = loadOfflineQueue("sess-1", mockStorage);
    expect(remaining["q1"]?.answer_payload.selected_option_id).toBe("B");

    // Clearing timestamp 2000 empties the queue cleanly
    clearSyncedAnswers("sess-1", [{ question_id: "q1", client_updated_at: 2000 }], mockStorage);
    expect(Object.keys(loadOfflineQueue("sess-1", mockStorage))).toHaveLength(0);
  });
});
