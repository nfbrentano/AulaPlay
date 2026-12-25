import type { GameDeck, GameQuestion } from "@lousa-viva/contracts/schemas";
import { DEFAULT_QUESTION_PROMPT, defaultOptionText } from "./deck-portability";
import { getQuestionIssues } from "./question-rules";

export const MAX_PUBLISHED_DECK_CHARS = 145_000;
export const MAX_PUBLISHED_QUESTIONS = 50;

export type PublishIssue =
  | {
      reason: "missing_prompt" | "empty_option" | "missing_answer";
      /** 1-based, as shown to the teacher. */
      questionNumber: number;
    }
  | { reason: "no_questions" | "too_many_questions" | "too_large" };

// Texts the app fills in by itself (saving, AI import and "add question").
const DEFAULT_PROMPTS = [DEFAULT_QUESTION_PROMPT, "Nova pergunta da aula"];

function isPlaceholderOption(id: string, text: string): boolean {
  const value = text.trim();
  return value === defaultOptionText(id) || value === `Alternativa ${id}`;
}

function questionIssues(q: GameQuestion, questionNumber: number): PublishIssue[] {
  const reasons = new Set<"missing_prompt" | "empty_option" | "missing_answer">();
  for (const issue of getQuestionIssues(q)) {
    if (issue.kind === "prompt") reasons.add("missing_prompt");
    else if (issue.kind === "option") reasons.add("empty_option");
    else if (issue.kind === "correct") reasons.add("missing_answer");
  }
  if (DEFAULT_PROMPTS.includes(q.prompt.trim())) {
    reasons.add("missing_prompt");
  }
  if (q.options.some((opt) => isPlaceholderOption(opt.id, opt.text))) {
    reasons.add("empty_option");
  }
  return [...reasons].map((reason) => ({ reason, questionNumber }));
}

/**
 * The deck as stored in a library. Authorship lives only in the publication
 * card, so that removing a name there removes it from the library.
 */
export function serializeDeckForLibrary(deck: GameDeck): string {
  return JSON.stringify({ ...deck, originalAuthor: undefined });
}

/** Empty list = the deck can be published. */
export function getPublishIssues(deck: GameDeck): PublishIssue[] {
  const issues = deck.questions.flatMap((q, index) => questionIssues(q, index + 1));
  if (deck.questions.length === 0) issues.push({ reason: "no_questions" });
  if (deck.questions.length > MAX_PUBLISHED_QUESTIONS) {
    issues.push({ reason: "too_many_questions" });
  }
  if (serializeDeckForLibrary(deck).length > MAX_PUBLISHED_DECK_CHARS) {
    issues.push({ reason: "too_large" });
  }
  return issues;
}

/** 1-based numbers of questions whose image is hidden from colleagues by CSP or blob URLs. */
export function getHiddenImageQuestions(deck: GameDeck): number[] {
  const hidden: number[] = [];
  deck.questions.forEach((q, index) => {
    const url = q.imageUrl?.trim();
    if (!url || url.startsWith("data:")) return;
    if (url.startsWith("/") && !url.startsWith("//")) return;
    if (!/^https:\/\/[^/]+\.googleusercontent\.com\//.test(url)) {
      hidden.push(index + 1);
    }
  });
  return hidden;
}

/** Images the site's content policy (or a blob address) hides from colleagues. */
export function countHiddenImages(deck: GameDeck): number {
  return getHiddenImageQuestions(deck).length;
}
