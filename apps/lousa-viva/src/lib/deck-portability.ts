import { pickDeckLanguages } from "./content-language";
import {
  formatZodErrors,
  GameDeckSchema,
  type GameDeck,
  type GameQuestion,
  type GameSessionQuestionStat,
  type GameSessionSummary,
} from "@lousa-viva/contracts/schemas";
import { getActiveQuestions, type MatchState } from "./game-engine";
import { normalizeQuestionType } from "./question-rules";

export const DEFAULT_QUESTION_PROMPT = "Pergunta sem título";
export const defaultOptionText = (id: string) => `Opção ${id}`;

function sanitizeQuestion(q: GameQuestion): GameQuestion {
  const cleanOptions = q.options.map((opt) => ({
    id: opt.id,
    text: opt.text.trim(),
  }));
  return {
    id: q.id.trim() || `q_${Date.now().toString(36)}`,
    ...(q.sourceSlideIndex ? { sourceSlideIndex: q.sourceSlideIndex } : {}),
    type: normalizeQuestionType(q).type,
    prompt: q.prompt.trim(),
    ...(q.imageUrl?.trim() ? { imageUrl: q.imageUrl.trim() } : {}),
    ...(q.imageAlt?.trim()
      ? { imageAlt: q.imageAlt.trim().slice(0, 240) }
      : {}),
    options: cleanOptions,
    // Never picked on the teacher's behalf: the schema rejects a wrong id.
    correctOptionId: q.correctOptionId,
    ...(q.explanation?.trim() ? { explanation: q.explanation.trim() } : {}),
    ...(q.targetAnswer?.trim()
      ? { targetAnswer: q.targetAnswer.trim() }
      : {}),
    ...(q.bnccCode?.trim()
      ? { bnccCode: q.bnccCode.trim().toUpperCase().slice(0, 32) }
      : {}),
    timeLimitSeconds: q.timeLimitSeconds,
    points: q.points,
    confidence: q.confidence,
  };
}

function collectBnccCodes(
  existingCodes: readonly string[],
  questions: readonly GameQuestion[],
): string[] {
  const set = new Set<string>();
  for (const code of existingCodes) {
    const clean = code.trim().toUpperCase();
    if (clean) set.add(clean);
  }
  for (const q of questions) {
    if (q.bnccCode?.trim()) {
      set.add(q.bnccCode.trim().toUpperCase());
    }
  }
  return [...set];
}

export function buildGameDeckFromMatchState(
  state: MatchState,
  options: { asCopy?: boolean } = {},
): GameDeck {
  const active = getActiveQuestions(state.questions);
  const chosen = active.length > 0 ? active : state.questions;
  if (chosen.some((q) => q.missingAnswer)) {
    throw new Error("Há pergunta sem resposta certa marcada.");
  }
  const cleanQuestions = chosen.map((q) => sanitizeQuestion(q));
  const newIdSuffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const deckId = options.asCopy ? `deck_${newIdSuffix}` : state.deckId;

  return GameDeckSchema.parse({
    deckId,
    lessonId: options.asCopy ? `lsn_${newIdSuffix}` : state.lessonId,
    contentHash: options.asCopy ? `copy_${newIdSuffix}` : state.deckId,
    title: options.asCopy
      ? `${state.lessonTitle} (Cópia)`
      : state.lessonTitle,
    metadata: {
      ...(state.subject ? { subject: state.subject } : {}),
      ...(state.grade ? { grade: state.grade } : {}),
      ...pickDeckLanguages(state),
      bnccCodes: collectBnccCodes(state.bnccCodes, cleanQuestions),
      extractionMode: "deterministic",
    },
    questions: cleanQuestions,
    createdAt: new Date(state.startedAtMs ?? Date.now()).toISOString(),
    originalAuthor: state.originalAuthor,
  });
}

/**
 * The deck of a match kept on this device, as it was played. Unlike
 * buildGameDeckFromMatchState it keeps every question and changes no text.
 */
export function deckFromMatchState(match: MatchState): GameDeck {
  return {
    deckId: match.deckId,
    lessonId: match.lessonId,
    contentHash: match.deckId,
    title: match.lessonTitle,
    metadata: {
      ...(match.subject ? { subject: match.subject } : {}),
      ...(match.grade ? { grade: match.grade } : {}),
      ...pickDeckLanguages(match),
      bnccCodes: match.bnccCodes,
      extractionMode: "deterministic",
    },
    questions: match.questions,
    createdAt: new Date(match.startedAtMs ?? Date.now()).toISOString(),
    ...(match.originalAuthor ? { originalAuthor: match.originalAuthor } : {}),
  };
}

export function exportGameDeckToJson(deck: GameDeck): string {
  const validated = GameDeckSchema.parse({
    deckId: deck.deckId,
    lessonId: deck.lessonId,
    contentHash: deck.contentHash,
    title: deck.title.trim() || "Aula AulaPlay",
    metadata: {
      ...(deck.metadata.subject ? { subject: deck.metadata.subject } : {}),
      ...(deck.metadata.grade ? { grade: deck.metadata.grade } : {}),
      ...pickDeckLanguages(deck.metadata),
      bnccCodes: collectBnccCodes(deck.metadata.bnccCodes, deck.questions),
      extractionMode: deck.metadata.extractionMode,
    },
    questions: deck.questions.map((q) => sanitizeQuestion(q)),
    createdAt: deck.createdAt,
    originalAuthor: deck.originalAuthor,
  });
  return JSON.stringify(validated, null, 2);
}

export function slugifyFilename(title: string): string {
  const ascii = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return ascii || "baralho-aulaplay";
}

export function downloadGameDeckFile(deck: GameDeck): void {
  const json = exportGameDeckToJson(deck);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${slugifyFilename(deck.title)}.aulaplay.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function isPortableGameDeckShape(rawInput: unknown): boolean {
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    return false;
  }
  const obj = rawInput as Record<string, unknown>;
  return (
    !("slides" in obj) &&
    ("questions" in obj || "deckId" in obj || "metadata" in obj)
  );
}

export function parseImportedGameDeckJson(
  rawInput: unknown,
): { ok: true; gameDeck: GameDeck } | { ok: false; error: string } {
  const parsed = GameDeckSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details = formatZodErrors(parsed.error)
      .slice(0, 2)
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join("; ");
    return {
      ok: false,
      error: `O arquivo .aulaplay.json é inválido ou está incompleto (${details}).`,
    };
  }

  const normalizedId = `deck_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    ok: true,
    gameDeck: {
      ...parsed.data,
      deckId: normalizedId,
    },
  };
}

export class OriginalQuestionUnavailableError extends Error {
  constructor() {
    super("original question unavailable");
    this.name = "OriginalQuestionUnavailableError";
  }
}

export function buildReinforcementDeckFromSummary(params: {
  summary: GameSessionSummary;
  attentionStats: readonly GameSessionQuestionStat[];
  originalDeck?: GameDeck | null;
  aiQuestions?: readonly GameQuestion[];
}): GameDeck {
  const { summary, attentionStats, originalDeck, aiQuestions } = params;
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const byId = new Map((originalDeck?.questions ?? []).map((q) => [q.id, q]));
  // Without the original deck there are no options to show: never invent them.
  const originals = attentionStats.flatMap((stat) => {
    const original = byId.get(stat.questionId);
    return original ? [sanitizeQuestion(original)] : [];
  });

  let selectedQuestions: GameQuestion[] = originals;
  if (aiQuestions && aiQuestions.length > 0) {
    const fresh = aiQuestions.map((q) => sanitizeQuestion(q));
    // With a single miss the game opens with the question the class got wrong.
    selectedQuestions =
      attentionStats.length === 1 ? [...originals, ...fresh] : fresh;
  }
  if (selectedQuestions.length === 0) {
    throw new OriginalQuestionUnavailableError();
  }

  const modeLabel = aiQuestions && aiQuestions.length > 0 ? "IA" : "Direto";
  return GameDeckSchema.parse({
    deckId: `deck_ref_${suffix}`,
    lessonId: `lsn_ref_${suffix}`,
    contentHash: `ref_${suffix}`,
    title: `Reforço (${modeLabel}): ${summary.lessonTitle}`.slice(0, 180),
    metadata: {
      ...(summary.subject ? { subject: summary.subject } : {}),
      ...(summary.grade ? { grade: summary.grade } : {}),
      ...pickDeckLanguages(summary),
      bnccCodes: collectBnccCodes(summary.bnccCodes, selectedQuestions),
      extractionMode:
        aiQuestions && aiQuestions.length > 0 ? "ai_generated" : "deterministic",
    },
    questions: selectedQuestions,
    createdAt: new Date().toISOString(),
    originalAuthor: originalDeck?.originalAuthor,
  });
}
