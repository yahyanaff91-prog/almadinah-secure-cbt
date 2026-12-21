import type {
  AnswerPayload,
  ExamQuestionFull,
  StudentAnswerState,
} from "./types";

export interface QuestionGradeResult {
  question_id: string;
  is_answered: boolean;
  is_correct: boolean | null; // null for ungraded essays
  score_earned: number;
  max_points: number;
  needs_manual_grading: boolean;
}

export interface ExamGradeSummary {
  total_questions: number;
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  essay_pending_count: number;
  raw_score: number;
  max_score: number;
  final_score: number; // Normalized 0 - 100
  passed: boolean;
  per_question: QuestionGradeResult[];
}

export function isAnswerProvided(
  questionType: ExamQuestionFull["question_type"],
  payload?: AnswerPayload | null
): boolean {
  if (!payload) return false;
  switch (questionType) {
    case "multiple_choice":
      return Boolean(payload.selected_option_id);
    case "complex_multiple_choice":
      return Array.isArray(payload.selected_option_ids) && payload.selected_option_ids.length > 0;
    case "true_false":
      return Boolean(payload.answers && Object.keys(payload.answers).length > 0);
    case "matching":
      return Boolean(payload.pairs && Object.keys(payload.pairs).length > 0);
    case "short_answer":
    case "essay":
      return Boolean(payload.text && payload.text.trim().length > 0);
    default:
      return false;
  }
}

/**
 * Server-side grading for a single question across all 6 supported CBT question types.
 */
export function gradeSingleQuestion(
  question: ExamQuestionFull,
  payload?: AnswerPayload | null,
  existingManualScore?: { score_earned: number; is_correct: boolean | null; graded_by?: string | null }
): QuestionGradeResult {
  const maxPoints = Number(question.points) || 1;
  const answered = isAnswerProvided(question.question_type, payload);

  if (!answered || !payload) {
    return {
      question_id: question.id,
      is_answered: false,
      is_correct: question.question_type === "essay" ? null : false,
      score_earned: 0,
      max_points: maxPoints,
      needs_manual_grading: false,
    };
  }

  switch (question.question_type) {
    case "multiple_choice": {
      const correctOption = (question.answer_options ?? []).find((o) => o.is_correct);
      const isCorrect = Boolean(
        correctOption && payload.selected_option_id === correctOption.id
      );
      return {
        question_id: question.id,
        is_answered: true,
        is_correct: isCorrect,
        score_earned: isCorrect ? maxPoints : 0,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
    }

    case "complex_multiple_choice": {
      const correctIds = new Set(
        (question.answer_options ?? []).filter((o) => o.is_correct).map((o) => o.id)
      );
      const selectedIds = new Set(payload.selected_option_ids ?? []);

      if (correctIds.size === 0) {
        return {
          question_id: question.id,
          is_answered: true,
          is_correct: false,
          score_earned: 0,
          max_points: maxPoints,
          needs_manual_grading: false,
        };
      }

      let truePositives = 0;
      let falsePositives = 0;
      for (const id of selectedIds) {
        if (correctIds.has(id)) truePositives++;
        else falsePositives++;
      }

      const exactMatch =
        truePositives === correctIds.size && falsePositives === 0;
      const allowPartial = question.correct_answer_data?.partial_credit !== false;

      let score = 0;
      if (exactMatch) {
        score = maxPoints;
      } else if (allowPartial) {
        const netCorrect = Math.max(0, truePositives - falsePositives);
        score = Number(((netCorrect / correctIds.size) * maxPoints).toFixed(2));
      }

      return {
        question_id: question.id,
        is_answered: true,
        is_correct: exactMatch,
        score_earned: score,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
    }

    case "true_false": {
      const keyStatements = question.correct_answer_data?.statements ?? [];
      const studentMap = payload.answers ?? {};
      if (keyStatements.length === 0) {
        return {
          question_id: question.id,
          is_answered: true,
          is_correct: false,
          score_earned: 0,
          max_points: maxPoints,
          needs_manual_grading: false,
        };
      }

      let matched = 0;
      for (const stmt of keyStatements) {
        if (typeof studentMap[stmt.id] === "boolean" && studentMap[stmt.id] === stmt.is_true) {
          matched++;
        }
      }
      const allCorrect = matched === keyStatements.length;
      const score = Number(((matched / keyStatements.length) * maxPoints).toFixed(2));

      return {
        question_id: question.id,
        is_answered: true,
        is_correct: allCorrect,
        score_earned: score,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
    }

    case "matching": {
      const keyPairs = question.correct_answer_data?.pairs ?? [];
      const studentPairs = payload.pairs ?? {};
      if (keyPairs.length === 0) {
        return {
          question_id: question.id,
          is_answered: true,
          is_correct: false,
          score_earned: 0,
          max_points: maxPoints,
          needs_manual_grading: false,
        };
      }

      let matched = 0;
      for (const pair of keyPairs) {
        if (studentPairs[pair.left_id] === pair.right_id) {
          matched++;
        }
      }
      const allCorrect = matched === keyPairs.length;
      const score = Number(((matched / keyPairs.length) * maxPoints).toFixed(2));

      return {
        question_id: question.id,
        is_answered: true,
        is_correct: allCorrect,
        score_earned: score,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
    }

    case "short_answer": {
      const accepted = question.correct_answer_data?.accepted_answers ?? [];
      const caseSensitive = Boolean(question.correct_answer_data?.case_sensitive);
      const rawText = (payload.text ?? "").trim().replace(/\s+/g, " ");
      const normalizedStudent = caseSensitive ? rawText : rawText.toLowerCase();

      const isCorrect = accepted.some((ans) => {
        const cleanAns = ans.trim().replace(/\s+/g, " ");
        const normalizedAns = caseSensitive ? cleanAns : cleanAns.toLowerCase();
        return normalizedStudent === normalizedAns;
      });

      return {
        question_id: question.id,
        is_answered: true,
        is_correct: isCorrect,
        score_earned: isCorrect ? maxPoints : 0,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
    }

    case "essay": {
      if (existingManualScore?.graded_by) {
        const bounded = Math.min(maxPoints, Math.max(0, Number(existingManualScore.score_earned)));
        return {
          question_id: question.id,
          is_answered: true,
          is_correct: existingManualScore.is_correct ?? bounded >= maxPoints * 0.6,
          score_earned: bounded,
          max_points: maxPoints,
          needs_manual_grading: false,
        };
      }

      return {
        question_id: question.id,
        is_answered: true,
        is_correct: null,
        score_earned: 0,
        max_points: maxPoints,
        needs_manual_grading: true,
      };
    }

    default:
      return {
        question_id: question.id,
        is_answered: false,
        is_correct: false,
        score_earned: 0,
        max_points: maxPoints,
        needs_manual_grading: false,
      };
  }
}

export function gradeFullExam(
  questions: ExamQuestionFull[],
  answers: (StudentAnswerState & {
    score_earned?: number;
    is_correct?: boolean | null;
    graded_by?: string | null;
  })[],
  passingGrade = 75
): ExamGradeSummary {
  const answerMap = new Map(answers.map((a) => [a.question_id, a]));
  const perQuestion: QuestionGradeResult[] = [];

  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let essayPendingCount = 0;
  let rawScore = 0;
  let maxScore = 0;

  for (const question of questions) {
    const existing = answerMap.get(question.id);
    const graded = gradeSingleQuestion(
      question,
      existing?.answer_payload,
      existing?.graded_by
        ? {
            score_earned: Number(existing.score_earned ?? 0),
            is_correct: existing.is_correct ?? null,
            graded_by: existing.graded_by,
          }
        : undefined
    );

    perQuestion.push(graded);
    maxScore += graded.max_points;
    rawScore += graded.score_earned;

    if (graded.is_answered) answeredCount++;
    if (graded.needs_manual_grading) {
      essayPendingCount++;
    } else if (graded.is_correct === true) {
      correctCount++;
    } else {
      wrongCount++;
    }
  }

  const finalScore =
    maxScore > 0 ? Number(((rawScore / maxScore) * 100).toFixed(2)) : 0;

  return {
    total_questions: questions.length,
    answered_count: answeredCount,
    correct_count: correctCount,
    wrong_count: wrongCount,
    essay_pending_count: essayPendingCount,
    raw_score: Number(rawScore.toFixed(2)),
    max_score: Number(maxScore.toFixed(2)),
    final_score: finalScore,
    passed: finalScore >= passingGrade,
    per_question: perQuestion,
  };
}
