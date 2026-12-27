import type {
  CanonicalLessonPayload,
  GameQuestionOption,
  SessionStore,
} from "@lousa-viva/contracts";

export const EXTRACTOR_VERSION = "1.0.0";
export const DETERMINISTIC_CACHE_TTL_SECONDS = 86_400; // 24 hours
export const AI_CACHE_TTL_SECONDS = 604_800; // 7 days
export const MIN_DETERMINISTIC_QUESTIONS = 3;
export const MIN_AI_TARGET_COUNT = 1;
export const MAX_AI_TARGET_COUNT = 50;
export const DEFAULT_AI_GENERATED_COUNT = 6;
export const AI_TARGET_COUNT_OPTIONS = [4, 6, 10] as const;
export const DEFAULT_AI_TIMEOUT_MS = 8_000;

export function parseCustomAiTargetCount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_AI_TARGET_COUNT ||
    parsed > MAX_AI_TARGET_COUNT
  ) {
    return null;
  }
  return parsed;
}

export function clampAiTargetCount(
  value: number | undefined,
  fallback: number = DEFAULT_AI_GENERATED_COUNT,
): number {
  const safeFallback = Math.max(
    MIN_AI_TARGET_COUNT,
    Math.min(MAX_AI_TARGET_COUNT, Math.round(fallback)),
  );
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return safeFallback;
  }
  return Math.max(
    MIN_AI_TARGET_COUNT,
    Math.min(MAX_AI_TARGET_COUNT, Math.round(value)),
  );
}

/** School-year rules chosen by the teacher, already written by the app. */
export interface GradeCalibration {
  instructions: string;
  optionCount: 3 | 4;
}

export interface QuizExtractCallOptions {
  targetCount?: number;
  grade?: GradeCalibration;
  /** Left out keeps the usual multiple choice request. */
  questionStyle?: QuestionStyle;
}
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const MAX_AI_PROMPT_LENGTH = 180;
export const MAX_AI_OPTION_LENGTH = 90;

export interface PartialQuizCandidate {
  sourceSlideIndex: number;
  type: "multiple_choice" | "true_false";
  prompt: string;
  options: GameQuestionOption[];
  imageUrl?: string;
  bnccCode?: string;
  explanation?: string;
}

export interface OpenQuestionCandidate {
  sourceSlideIndex: number;
  prompt: string;
  imageUrl?: string;
  bnccCode?: string;
}

import type {
  EmbeddingProvider,
  VectorFactStore,
} from "./vector-fact-store.js";
import type { QuestionStyle } from "./question-style.js";

export type AiGenerationMode = "ai_assisted" | "ai_generated";

export interface AiGenerationRequest {
  mode: AiGenerationMode;
  payload: CanonicalLessonPayload;
  partialQuestions: PartialQuizCandidate[];
  openQuestions: OpenQuestionCandidate[];
  targetCount: number;
  retrievedFactsContext?: string;
  grade?: GradeCalibration;
  questionStyle?: QuestionStyle;
}

export interface AiQuestionGenerator {
  generate(request: AiGenerationRequest, signal: AbortSignal): Promise<unknown>;
}

export interface QuizExtractorOptions {
  sessionStore?: SessionStore;
  aiGenerator?: AiQuestionGenerator;
  factStore?: VectorFactStore;
  embeddingProvider?: EmbeddingProvider | null;
  apiKey?: string;
  model?: string;
  aiTimeoutMs?: number;
  aiGeneratedCount?: number;
  now?: () => Date;
}
