import type {
  ExamQuestionFull,
  StudentAnswerOption,
  StudentExamQuestion,
} from "./types";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/**
 * Strips ALL answer keys (`correct_answer_data`, `is_correct`) from questions
 * and orders questions & options according to the student's locked session order.
 * This is the ONLY payload format permitted to be sent to a student browser.
 */
export function sanitizeQuestionsForStudent(
  questions: ExamQuestionFull[],
  questionOrder: string[],
  optionOrders: Record<string, string[]>
): StudentExamQuestion[] {
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  const orderedIds =
    questionOrder.length > 0
      ? questionOrder.filter((id) => questionMap.has(id))
      : questions
          .slice()
          .sort((a, b) => a.question_number - b.question_number)
          .map((q) => q.id);

  // Append any newly added question not in saved order just in case
  for (const q of questions) {
    if (!orderedIds.includes(q.id)) {
      orderedIds.push(q.id);
    }
  }

  return orderedIds.map((qId, index) => {
    const q = questionMap.get(qId)!;
    const rawOptions = (q.answer_options ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order);

    const optOrder = optionOrders[q.id];
    let orderedOptions = rawOptions;
    if (optOrder && optOrder.length > 0) {
      const optMap = new Map(rawOptions.map((o) => [o.id, o]));
      orderedOptions = optOrder
        .filter((id) => optMap.has(id))
        .map((id) => optMap.get(id)!);
      for (const o of rawOptions) {
        if (!optOrder.includes(o.id)) orderedOptions.push(o);
      }
    }

    const sanitizedOptions: StudentAnswerOption[] = orderedOptions.map(
      (opt, optIdx) => ({
        id: opt.id,
        display_label: OPTION_LETTERS[optIdx] ?? opt.option_label,
        option_text: opt.option_text,
        image_url: opt.image_url ?? null,
      })
    );

    // Strip any accidental key fields from metadata
    const safeMetadata = {
      statements: q.metadata?.statements?.map((s) => ({
        id: s.id,
        text: s.text,
      })),
      left_items: q.metadata?.left_items?.map((l) => ({
        id: l.id,
        text: l.text,
      })),
      right_items: q.metadata?.right_items?.map((r) => ({
        id: r.id,
        text: r.text,
      })),
      placeholder: q.metadata?.placeholder,
      max_words: q.metadata?.max_words,
    };

    return {
      id: q.id,
      display_number: index + 1,
      question_type: q.question_type,
      prompt: q.prompt,
      image_url: q.image_url ?? null,
      points: Number(q.points),
      metadata: safeMetadata,
      options: sanitizedOptions,
    };
  });
}
