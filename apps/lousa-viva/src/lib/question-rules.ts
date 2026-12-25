import type {
  GameQuestion,
  GameQuestionOption,
  OptionId,
} from "@lousa-viva/contracts/schemas";

/**
 * Rules of the two question types the teacher writes by hand. Kept free of the
 * match engine so ingest, translation and persistence can share them.
 */

export const MAX_QUESTIONS_PER_GAME = 50;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;

const OPTION_IDS: readonly OptionId[] = ["A", "B", "C", "D"];

/** Fixed option texts of a True/False question, per language. */
export const TRUE_FALSE_LABELS = {
  pt: ["Verdadeiro", "Falso"],
  en: ["True", "False"],
  es: ["Verdadero", "Falso"],
  fr: ["Vrai", "Faux"],
} as const;

export type TrueFalseLanguage = keyof typeof TRUE_FALSE_LABELS;

export function trueFalseLanguage(locale: string | undefined): TrueFalseLanguage {
  const prefix = (locale ?? "").slice(0, 2).toLowerCase();
  return prefix in TRUE_FALSE_LABELS ? (prefix as TrueFalseLanguage) : "pt";
}

export function trueFalseOptions(locale: string | undefined): GameQuestionOption[] {
  return TRUE_FALSE_LABELS[trueFalseLanguage(locale)].map((text, index) => ({
    id: OPTION_IDS[index]!,
    text,
  }));
}

export function hasTrueFalseLabels(options: readonly GameQuestionOption[]): boolean {
  if (options.length !== 2) return false;
  const texts = options.map((o) => o.text.trim().toLowerCase());
  // "V/F" comes from imported material; either order keeps the same meaning.
  return [...Object.values(TRUE_FALSE_LABELS), ["V", "F"] as const].some(
    (pair) => pair.every((label) => texts.includes(label.toLowerCase())),
  );
}

/**
 * Decks saved before this rule marked every 2-option question as True/False.
 * Those whose texts are not a fixed pair ("Sim/Não") are multiple choice.
 */
export function normalizeQuestionType<T extends GameQuestion>(question: T): T {
  if (question.type !== "true_false" || hasTrueFalseLabels(question.options)) {
    return question;
  }
  return { ...question, type: "multiple_choice" };
}

export type QuestionIssue =
  | { kind: "prompt" }
  | { kind: "option"; optionId: OptionId }
  | { kind: "correct" };

/** A question as it is being edited: the correct answer may not be marked yet. */
export type DraftableQuestion = GameQuestion & { missingAnswer?: boolean };

export function getQuestionIssues(question: DraftableQuestion): QuestionIssue[] {
  const issues: QuestionIssue[] = [];
  if (!question.prompt.trim()) issues.push({ kind: "prompt" });
  for (const option of question.options) {
    if (!option.text.trim()) issues.push({ kind: "option", optionId: option.id });
  }
  if (
    question.missingAnswer ||
    !question.options.some((o) => o.id === question.correctOptionId)
  ) {
    issues.push({ kind: "correct" });
  }
  return issues;
}

/** True when switching to True/False would throw away text the teacher typed. */
export function hasWrittenOptions(question: GameQuestion): boolean {
  return (
    question.type !== "true_false" &&
    question.options.some((o) => o.text.trim().length > 0)
  );
}

export function convertQuestionType<T extends DraftableQuestion>(
  question: T,
  to: GameQuestion["type"],
  locale: string | undefined,
): T {
  if (question.type === to) return question;
  const next: T = {
    ...question,
    type: to,
    options:
      to === "true_false"
        ? trueFalseOptions(locale)
        : OPTION_IDS.map((id) => ({ id, text: "" })),
    correctOptionId: "A",
    missingAnswer: true,
  };
  delete next.targetAnswer;
  delete next.targetSentence;
  return next;
}

export function addOption<T extends DraftableQuestion>(question: T): T {
  if (question.type === "true_false" || question.options.length >= MAX_OPTIONS) {
    return question;
  }
  return {
    ...question,
    options: [
      ...question.options,
      { id: OPTION_IDS[question.options.length]!, text: "" },
    ],
  };
}

/** Letters are redone in sequence and the correct answer follows its text. */
export function removeOption<T extends DraftableQuestion>(
  question: T,
  optionId: OptionId,
): T {
  if (question.type === "true_false" || question.options.length <= MIN_OPTIONS) {
    return question;
  }
  const kept = question.options.filter((o) => o.id !== optionId);
  if (kept.length === question.options.length) return question;
  const correctIndex = kept.findIndex((o) => o.id === question.correctOptionId);
  return {
    ...question,
    options: kept.map((o, index) => ({ id: OPTION_IDS[index]!, text: o.text })),
    correctOptionId: OPTION_IDS[Math.max(0, correctIndex)]!,
    missingAnswer: question.missingAnswer || correctIndex < 0,
  };
}
