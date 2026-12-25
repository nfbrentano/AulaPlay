import {
  CanonicalLessonPayloadSchema,
  GameDeckSchema,
  InMemorySessionStore,
  sanitizeCanonicalLessonPayload,
  type CanonicalLessonPayload,
  type GameDeck,
  type GameQuestion,
  type SessionStore,
} from "@lousa-viva/contracts";
import { QuizExtractionError } from "./errors.js";
import { computeContentHash, hasExtractablePedagogicalContent } from "./hash.js";
import { extractLayer1Structured } from "./layer1-structured.js";
import { extractLayer2Heuristic } from "./layer2-heuristic.js";
import {
  GeminiAiQuestionGenerator,
  GeminiSdkEmbeddingProvider,
  runAiGenerationWithTimeout,
  validateAiQuestions,
} from "./layer3-ai.js";
import {
  DEFAULT_RETRIEVAL_CHAR_BUDGET,
  FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS,
  VectorFactStore,
  estimatePayloadContextChars,
} from "./vector-fact-store.js";
import { buildLocalFallbackQuestions } from "./layer3-local-fallback.js";
import {
  AI_CACHE_TTL_SECONDS,
  clampAiTargetCount,
  DEFAULT_AI_GENERATED_COUNT,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GEMINI_MODEL,
  DETERMINISTIC_CACHE_TTL_SECONDS,
  MIN_DETERMINISTIC_QUESTIONS,
  type AiGenerationRequest,
  type AiQuestionGenerator,
  type PartialQuizCandidate,
  type QuizExtractCallOptions,
  type QuizExtractorOptions,
} from "./types.js";
import { selectByStyle } from "./question-style.js";

function buildCacheKey(contentHash: string, targetCount: number): string {
  return targetCount === DEFAULT_AI_GENERATED_COUNT
    ? `quiz-deck:${contentHash}`
    : `quiz-deck:${contentHash}:n${targetCount}`;
}

function collectLessonBnccCodes(
  payload: CanonicalLessonPayload,
  questions: GameQuestion[],
): string[] {
  const codes = new Set<string>();
  for (const code of payload.lesson.bnccCodes ?? []) {
    const trimmed = code.trim().toUpperCase();
    if (trimmed) {
      codes.add(trimmed);
    }
  }
  for (const q of questions) {
    if (q.bnccCode) {
      codes.add(q.bnccCode.trim().toUpperCase());
    }
  }
  return [...codes];
}

function convertPartialToNeedsReviewQuestion(
  candidate: PartialQuizCandidate,
): GameQuestion {
  const fallbackCorrectOptionId = candidate.options[0]!.id;
  return {
    id: `q_partial_s${candidate.sourceSlideIndex}`,
    sourceSlideIndex: candidate.sourceSlideIndex,
    type: candidate.type,
    prompt: candidate.prompt,
    ...(candidate.imageUrl ? { imageUrl: candidate.imageUrl } : {}),
    options: candidate.options,
    correctOptionId: fallbackCorrectOptionId,
    explanation:
      candidate.explanation ??
      "Gabarito não identificado automaticamente; revise no Lobby antes de iniciar.",
    ...(candidate.bnccCode ? { bnccCode: candidate.bnccCode } : {}),
    timeLimitSeconds: 30,
    points: 1000,
    confidence: "needs_review",
  };
}

export class QuizExtractor {
  private readonly sessionStore: SessionStore;
  private readonly aiGenerator: AiQuestionGenerator;
  private readonly factStore: VectorFactStore;
  private readonly hasExplicitAiProvider: boolean;
  private readonly aiTimeoutMs: number;
  private readonly aiGeneratedCount: number;
  private readonly now: () => Date;

  constructor(options: QuizExtractorOptions = {}) {
    const resolvedKey = (options.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
    this.sessionStore =
      options.sessionStore ?? new InMemorySessionStore({ sweepIntervalMs: 0 });
    this.aiTimeoutMs = options.aiTimeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
    this.aiGeneratedCount =
      options.aiGeneratedCount ?? DEFAULT_AI_GENERATED_COUNT;
    this.now = options.now ?? (() => new Date());
    this.hasExplicitAiProvider = Boolean(options.aiGenerator || resolvedKey);
    const embedder =
      options.embeddingProvider !== undefined
        ? options.embeddingProvider
        : resolvedKey && !options.aiGenerator
          ? new GeminiSdkEmbeddingProvider({ apiKey: resolvedKey })
          : null;
    this.factStore =
      options.factStore ?? new VectorFactStore({ embedder });
    this.aiGenerator =
      options.aiGenerator ??
      new GeminiAiQuestionGenerator({
        apiKey: resolvedKey,
        model: options.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL,
        timeoutMs: this.aiTimeoutMs,
      });
  }

  getFactStore(): VectorFactStore {
    return this.factStore;
  }

  async extract(
    rawPayload: CanonicalLessonPayload,
    callOptions: QuizExtractCallOptions = {},
  ): Promise<GameDeck> {
    const parsedPayload = CanonicalLessonPayloadSchema.parse(rawPayload);
    const payload = sanitizeCanonicalLessonPayload(parsedPayload);
    const contentHash = computeContentHash(payload);
    const resolvedTargetCount = clampAiTargetCount(
      callOptions.targetCount,
      this.aiGeneratedCount,
    );
    // A calibrated deck must not be served from an uncalibrated run of the same lesson.
    const cacheKey = `${buildCacheKey(contentHash, resolvedTargetCount)}${callOptions.grade ? ":grade" : ""}${callOptions.questionStyle ? `:${callOptions.questionStyle}` : ""}`;

    const cachedDeck = await this.sessionStore.get<GameDeck>(cacheKey);
    if (cachedDeck) {
      return cachedDeck;
    }

    const layer1 = extractLayer1Structured(payload);
    const layer2 = extractLayer2Heuristic(payload, layer1.consumedSlideIndexes);

    const completeQuestions: GameQuestion[] = [
      ...layer1.completeQuestions,
      ...layer2.completeQuestions,
    ];
    const partialQuestions: PartialQuizCandidate[] = [
      ...layer1.partialQuestions,
      ...layer2.partialQuestions,
    ];
    const openQuestions = layer2.openQuestions;

    const hasCandidatesForAssisted =
      partialQuestions.length > 0 || openQuestions.length > 0;

    if (
      completeQuestions.length >= MIN_DETERMINISTIC_QUESTIONS ||
      (completeQuestions.length >= 1 &&
        !hasCandidatesForAssisted &&
        payload.slides.length <= 4)
    ) {
      const deck = this.buildGameDeck(
        payload,
        contentHash,
        "deterministic",
        completeQuestions,
      );
      await this.sessionStore.set(
        cacheKey,
        deck,
        DETERMINISTIC_CACHE_TTL_SECONDS,
      );
      return deck;
    }

    if (
      !hasCandidatesForAssisted &&
      completeQuestions.length === 0 &&
      !hasExtractablePedagogicalContent(payload)
    ) {
      throw new QuizExtractionError(
        "NO_EXTRACTABLE_CONTENT",
        "A aula enviada não possui conteúdo textual suficiente para extração ou geração de perguntas.",
        422,
      );
    }

    const mode = hasCandidatesForAssisted ? "ai_assisted" : "ai_generated";

    if (!this.hasExplicitAiProvider) {
      const degradedPartials = partialQuestions.map(
        convertPartialToNeedsReviewQuestion,
      );
      const existingQuestions = [...completeQuestions, ...degradedPartials];
      if (existingQuestions.length > 0) {
        return this.buildGameDeck(
          payload,
          contentHash,
          completeQuestions.length > 0 ? "deterministic" : "ai_assisted",
          existingQuestions,
        );
      }

      const localFallback = buildLocalFallbackQuestions(
        payload,
        openQuestions,
        resolvedTargetCount,
      );
      if (localFallback.length > 0) {
        const deck = this.buildGameDeck(
          payload,
          contentHash,
          mode,
          localFallback,
        );
        await this.sessionStore.set(
          cacheKey,
          deck,
          DETERMINISTIC_CACHE_TTL_SECONDS,
        );
        return deck;
      }
    }

    const targetCount =
      mode === "ai_assisted"
        ? partialQuestions.length + openQuestions.length
        : resolvedTargetCount;

    let retrievedFactsContext: string | undefined;
    const estimatedChars = estimatePayloadContextChars(payload);
    if (
      estimatedChars > FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS ||
      payload.slides.length > 20
    ) {
      try {
        const { snapshot } = await this.factStore.indexLessonPayload(payload, {
          contentHash,
        });
        const focusQueries = [
          ...(payload.lesson.bnccCodes ?? []),
          ...partialQuestions.map((q) => q.prompt),
          ...openQuestions.map((q) => q.prompt),
        ];
        const balanced = await this.factStore.retrieveBalancedFacts(snapshot, {
          maxContextChars: DEFAULT_RETRIEVAL_CHAR_BUDGET,
          maxFacts: Math.max(24, targetCount * 5),
          focusQueries,
        });
        if (balanced.formattedContext) {
          retrievedFactsContext = balanced.formattedContext;
        }
      } catch {
        // Non-blocking: fall back to direct prompt formatting
      }
    }

    const request: AiGenerationRequest = {
      mode,
      payload,
      partialQuestions,
      openQuestions,
      targetCount,
      ...(retrievedFactsContext ? { retrievedFactsContext } : {}),
      ...(callOptions.grade ? { grade: callOptions.grade } : {}),
      ...(callOptions.questionStyle
        ? { questionStyle: callOptions.questionStyle }
        : {}),
    };

    try {
      const rawAiOutput = await runAiGenerationWithTimeout(
        this.aiGenerator,
        request,
        this.aiTimeoutMs,
      );
      const validated = validateAiQuestions(rawAiOutput, payload, request);
      const aiQuestions =
        callOptions.questionStyle && mode === "ai_generated"
          ? selectByStyle(
              validated,
              callOptions.questionStyle,
              targetCount,
              (q) => q.type === "true_false",
            )
          : validated;
      if (aiQuestions.length === 0) {
        throw new Error("AI returned no question of the requested kind");
      }
      const combinedQuestions = [...completeQuestions, ...aiQuestions];

      const deck = this.buildGameDeck(
        payload,
        contentHash,
        mode,
        combinedQuestions,
      );
      await this.sessionStore.set(cacheKey, deck, AI_CACHE_TTL_SECONDS);
      return deck;
    } catch (aiError) {
      console.warn(
        "[quiz-extractor] Layer 3 AI extraction failed:",
        aiError instanceof Error ? aiError.message : aiError,
      );
      const degradedPartials = partialQuestions.map(
        convertPartialToNeedsReviewQuestion,
      );
      const degradedQuestions = [...completeQuestions, ...degradedPartials];

      if (degradedQuestions.length > 0) {
        return this.buildGameDeck(
          payload,
          contentHash,
          completeQuestions.length > 0 ? "deterministic" : "ai_assisted",
          degradedQuestions,
        );
      }

      throw new QuizExtractionError(
        "AI_EXTRACTION_UNAVAILABLE",
        "Não foi possível gerar perguntas via IA no momento e a aula não possui questões prontas.",
        503,
      );
    }
  }

  createDeck(
    rawPayload: CanonicalLessonPayload,
    extractionMode: "deterministic" | "ai_assisted" | "ai_generated",
    questions: GameQuestion[],
  ): GameDeck {
    const contentHash = computeContentHash(rawPayload);
    return this.buildGameDeck(rawPayload, contentHash, extractionMode, questions);
  }

  private buildGameDeck(
    payload: CanonicalLessonPayload,
    contentHash: string,
    extractionMode: "deterministic" | "ai_assisted" | "ai_generated",
    questions: GameQuestion[],
  ): GameDeck {
    return GameDeckSchema.parse({
      deckId: `deck_${contentHash.slice(0, 16)}`,
      lessonId: payload.lesson.id,
      contentHash,
      title: payload.lesson.title,
      metadata: {
        ...(payload.lesson.subject ? { subject: payload.lesson.subject } : {}),
        ...(payload.lesson.grade ? { grade: payload.lesson.grade } : {}),
        bnccCodes: collectLessonBnccCodes(payload, questions),
        extractionMode,
      },
      questions,
      createdAt: this.now().toISOString(),
    });
  }
}
