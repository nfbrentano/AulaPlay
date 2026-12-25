import type { GameDeck, GameQuestion } from "@lousa-viva/contracts/schemas";
import { DEFAULT_QUESTION_PROMPT, defaultOptionText } from "./deck-portability";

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

function isUnfilledOption(id: string, text: string): boolean {
  const value = text.trim();
  return !value || value === defaultOptionText(id) || value === `Alternativa ${id}`;
}

function questionIssues(q: GameQuestion, questionNumber: number): PublishIssue[] {
  const issues: PublishIssue[] = [];
  const prompt = q.prompt.trim();
  if (!prompt || DEFAULT_PROMPTS.includes(prompt)) {
    issues.push({ reason: "missing_prompt", questionNumber });
  }
  if (q.options.some((opt) => isUnfilledOption(opt.id, opt.text))) {
    issues.push({ reason: "empty_option", questionNumber });
  }
  if (!q.options.some((opt) => opt.id === q.correctOptionId)) {
    issues.push({ reason: "missing_answer", questionNumber });
  }
  return issues;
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

/** Images the site's content policy (or a blob address) hides from colleagues. */
export function countHiddenImages(deck: GameDeck): number {
  return deck.questions.filter((q) => {
    const url = q.imageUrl?.trim();
    if (!url || url.startsWith("data:")) return false;
    if (url.startsWith("/") && !url.startsWith("//")) return false;
    return !/^https:\/\/[^/]+\.googleusercontent\.com\//.test(url);
  }).length;
}
