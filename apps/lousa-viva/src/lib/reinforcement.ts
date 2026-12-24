import type { GameQuestion } from "@lousa-viva/contracts/schemas";

/** New questions asked for when the class missed a single one. */
export const SINGLE_MISS_NEW_QUESTIONS = 4;
export const REINFORCEMENT_TIMEOUT_MS = 30_000;

export class ReinforcementTimeoutError extends Error {
  constructor() {
    super("reinforcement timeout");
    this.name = "ReinforcementTimeoutError";
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number = REINFORCEMENT_TIMEOUT_MS,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ReinforcementTimeoutError()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Drops calls made while the previous one is still running. */
export function createSingleFlight() {
  let running = false;
  return async (task: () => Promise<void>): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await task();
    } finally {
      running = false;
    }
  };
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Keeps AI questions that are new (different from the missed ones and from each
 * other) and whose options are all filled and distinct.
 */
export function dropRepeatedQuestions(
  questions: readonly GameQuestion[],
  existingPrompts: readonly string[],
): GameQuestion[] {
  const seen = new Set(existingPrompts.map(normalizeText));
  return questions.filter((question) => {
    const prompt = normalizeText(question.prompt);
    const options = question.options.map((o) => o.text.trim().toLowerCase());
    if (!prompt || seen.has(prompt)) return false;
    if (new Set(options).size !== options.length) return false;
    seen.add(prompt);
    return true;
  });
}
