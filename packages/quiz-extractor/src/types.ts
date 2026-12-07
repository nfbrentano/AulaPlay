import type {
  CanonicalLessonPayload,
  GameQuestionOption,
  SessionStore,
} from "@lousa-viva/contracts";

export const EXTRACTOR_VERSION = "1.0.0";
export const DETERMINISTIC_CACHE_TTL_SECONDS = 86_400; // 24 hours
export const AI_CACHE_TTL_SECONDS = 604_800; // 7 days
export const MIN_DETERMINISTIC_QUESTIONS = 3;
export const DEFAULT_AI_GENERATED_COUNT = 6;
export const DEFAULT_AI_TIMEOUT_MS = 8_000;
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

export type AiGenerationMode = "ai_assisted" | "ai_generated";

export interface AiGenerationRequest {
  mode: AiGenerationMode;
  payload: CanonicalLessonPayload;
  partialQuestions: PartialQuizCandidate[];
  openQuestions: OpenQuestionCandidate[];
  targetCount: number;
}

export interface AiQuestionGenerator {
  generate(request: AiGenerationRequest, signal: AbortSignal): Promise<unknown>;
}

export interface QuizExtractorOptions {
  sessionStore?: SessionStore;
  aiGenerator?: AiQuestionGenerator;
  apiKey?: string;
  model?: string;
  aiTimeoutMs?: number;
  aiGeneratedCount?: number;
  now?: () => Date;
}
