import { describe, it, expect } from "vitest";
import { gradeSingleQuestion, gradeFullExam } from "@/lib/exam/scoring";
import type { ExamQuestionFull } from "@/lib/exam/types";

const sampleQuestions: ExamQuestionFull[] = [
  {
    id: "q-mc",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 1,
    question_type: "multiple_choice",
    prompt: "Organel fotosintesis?",
    points: 10,
    answer_options: [
      { id: "opt-a", question_id: "q-mc", option_label: "A", option_text: "Mitokondria", is_correct: false, sort_order: 1 },
      { id: "opt-b", question_id: "q-mc", option_label: "B", option_text: "Kloroplas", is_correct: true, sort_order: 2 },
    ],
  },
  {
    id: "q-cmc",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 2,
    question_type: "complex_multiple_choice",
    prompt: "Pilih 2 besaran pokok",
    points: 20,
    correct_answer_data: { partial_credit: true },
    answer_options: [
      { id: "c1", question_id: "q-cmc", option_label: "A", option_text: "Panjang", is_correct: true, sort_order: 1 },
      { id: "c2", question_id: "q-cmc", option_label: "B", option_text: "Kecepatan", is_correct: false, sort_order: 2 },
      { id: "c3", question_id: "q-cmc", option_label: "C", option_text: "Massa", is_correct: true, sort_order: 3 },
    ],
  },
  {
    id: "q-tf",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 3,
    question_type: "true_false",
    prompt: "Benar atau Salah",
    points: 20,
    correct_answer_data: {
      statements: [
        { id: "s1", is_true: true },
        { id: "s2", is_true: false },
      ],
    },
  },
  {
    id: "q-match",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 4,
    question_type: "matching",
    prompt: "Pasangkan organ dan fungsi",
    points: 20,
    correct_answer_data: {
      pairs: [
        { left_id: "l1", right_id: "r2" },
        { left_id: "l2", right_id: "r1" },
      ],
    },
  },
  {
    id: "q-short",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 5,
    question_type: "short_answer",
    prompt: "Ibu kota Indonesia?",
    points: 10,
    correct_answer_data: {
      accepted_answers: ["Jakarta", "DKI Jakarta"],
      case_sensitive: false,
    },
  },
  {
    id: "q-essay",
    exam_id: "exam-1",
    subject_id: "sub-1",
    question_number: 6,
    question_type: "essay",
    prompt: "Jelaskan fotosintesis",
    points: 20,
    correct_answer_data: { rubric: "Sebutkan cahaya dan klorofil" },
  },
];

describe("Server-Side Scoring Engine (6 Question Types)", () => {
  it("grades multiple_choice accurately", () => {
    const ok = gradeSingleQuestion(sampleQuestions[0], { selected_option_id: "opt-b" });
    expect(ok.is_correct).toBe(true);
    expect(ok.score_earned).toBe(10);

    const wrong = gradeSingleQuestion(sampleQuestions[0], { selected_option_id: "opt-a" });
    expect(wrong.is_correct).toBe(false);
    expect(wrong.score_earned).toBe(0);
  });

  it("grades complex_multiple_choice with exact and partial credit", () => {
    const full = gradeSingleQuestion(sampleQuestions[1], {
      selected_option_ids: ["c1", "c3"],
    });
    expect(full.is_correct).toBe(true);
    expect(full.score_earned).toBe(20);

    const partial = gradeSingleQuestion(sampleQuestions[1], {
      selected_option_ids: ["c1"],
    });
    expect(partial.is_correct).toBe(false);
    expect(partial.score_earned).toBe(10);
  });

  it("grades true_false matrix proportionally", () => {
    const half = gradeSingleQuestion(sampleQuestions[2], {
      answers: { s1: true, s2: true },
    });
    expect(half.is_correct).toBe(false);
    expect(half.score_earned).toBe(10);
  });

  it("grades matching pairs accurately", () => {
    const full = gradeSingleQuestion(sampleQuestions[3], {
      pairs: { l1: "r2", l2: "r1" },
    });
    expect(full.is_correct).toBe(true);
    expect(full.score_earned).toBe(20);
  });

  it("grades short_answer case-insensitively with whitespace trimming", () => {
    const ok = gradeSingleQuestion(sampleQuestions[4], { text: "  dki   jakarta " });
    expect(ok.is_correct).toBe(true);
    expect(ok.score_earned).toBe(10);
  });

  it("marks ungraded essay as pending and applies manual teacher score when graded", () => {
    const pending = gradeSingleQuestion(sampleQuestions[5], {
      text: "Tumbuhan menyerap cahaya matahari.",
    });
    expect(pending.needs_manual_grading).toBe(true);
    expect(pending.is_correct).toBeNull();

    const graded = gradeSingleQuestion(
      sampleQuestions[5],
      { text: "Tumbuhan menyerap cahaya matahari." },
      { score_earned: 18, is_correct: true, graded_by: "teacher-1" }
    );
    expect(graded.needs_manual_grading).toBe(false);
    expect(graded.score_earned).toBe(18);
  });

  it("computes normalized 0-100 exam summary correctly", () => {
    const summary = gradeFullExam(
      sampleQuestions,
      [
        { question_id: "q-mc", answer_payload: { selected_option_id: "opt-b" }, is_flagged_doubt: false },
        { question_id: "q-cmc", answer_payload: { selected_option_ids: ["c1", "c3"] }, is_flagged_doubt: false },
        { question_id: "q-tf", answer_payload: { answers: { s1: true, s2: false } }, is_flagged_doubt: false },
        { question_id: "q-match", answer_payload: { pairs: { l1: "r2", l2: "r1" } }, is_flagged_doubt: false },
        { question_id: "q-short", answer_payload: { text: "Jakarta" }, is_flagged_doubt: false },
        {
          question_id: "q-essay",
          answer_payload: { text: "Penjelasan lengkap" },
          is_flagged_doubt: false,
          score_earned: 15,
          is_correct: true,
          graded_by: "teacher-1",
        },
      ],
      75
    );

    expect(summary.total_questions).toBe(6);
    expect(summary.raw_score).toBe(95);
    expect(summary.max_score).toBe(100);
    expect(summary.final_score).toBe(95);
    expect(summary.passed).toBe(true);
    expect(summary.essay_pending_count).toBe(0);
  });
});
