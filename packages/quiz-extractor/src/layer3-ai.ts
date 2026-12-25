import { GoogleGenAI } from "@google/genai";
import {
  GameQuestionSchema,
  OptionIdSchema,
  sanitizeText,
  type CanonicalLessonPayload,
  type GameQuestion,
  type OptionId,
} from "@lousa-viva/contracts";
import { z } from "zod";
import { extractBnccCodeFromText } from "./bncc.js";
import { isTrueFalseOptions, splitByStyle } from "./question-style.js";
import {
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GEMINI_MODEL,
  MAX_AI_OPTION_LENGTH,
  MAX_AI_PROMPT_LENGTH,
  type AiGenerationRequest,
  type AiQuestionGenerator,
} from "./types.js";
import {
  DEFAULT_EMBEDDING_DIMENSIONS,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_RETRIEVAL_CHAR_BUDGET,
  EMBED_BATCH_SIZE,
  FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS,
  VectorFactStore,
  estimatePayloadContextChars,
  normalizeVector,
  type EmbeddingProvider,
} from "./vector-fact-store.js";

const SERVER_GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
] as const;

function buildServerCandidateModels(primaryModel: string): string[] {
  const clean = primaryModel.trim() || SERVER_GEMINI_FALLBACK_MODELS[0];
  const seen = new Set<string>([clean]);
  const ordered = [clean];
  for (const fallback of SERVER_GEMINI_FALLBACK_MODELS) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      ordered.push(fallback);
    }
  }
  return ordered.slice(0, 3);
}

function isTransientInteractionsError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error ?? "").toLowerCase();
  return (
    /\b404\b/.test(msg) ||
    msg.includes("no longer available") ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit")
  );
}

const FORBIDDEN_OPTION_PATTERN =
  /\b(?:todas\s+as\s+(?:anteriores|alternativas|op[çc][õo]es)|nenhuma\s+das\s+(?:anteriores|alternativas|op[çc][õo]es))\b/i;

export const AI_QUESTIONS_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          sourceSlideIndex: { type: "integer" },
          type: {
            type: "string",
            enum: ["multiple_choice", "true_false"],
          },
          prompt: { type: "string" },
          options: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string", enum: ["A", "B", "C", "D"] },
                text: { type: "string" },
              },
              required: ["id", "text"],
            },
          },
          correctOptionId: {
            type: "string",
            enum: ["A", "B", "C", "D"],
          },
          explanation: { type: "string" },
          bnccCode: { type: "string" },
        },
        required: ["type", "prompt", "options", "correctOptionId"],
      },
    },
  },
  required: ["questions"],
};

const RawAiQuestionSchema = z.object({
  sourceSlideIndex: z.number().int().min(1).optional(),
  type: z.enum(["multiple_choice", "true_false"]),
  prompt: z.string().trim().min(1),
  options: z
    .array(
      z.object({
        id: OptionIdSchema,
        text: z.string().trim().min(1),
      }),
    )
    .min(2)
    .max(4),
  correctOptionId: OptionIdSchema,
  explanation: z.string().optional(),
  bnccCode: z.string().optional(),
});

const RawAiPayloadSchema = z.object({
  questions: z.array(RawAiQuestionSchema).min(1),
});

export type MultimodalInputPart =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mime_type: string }
  | { type: "document"; data: string; mime_type: string };

export interface InteractionsClientLike {
  interactions: {
    create(
      params: {
        model: string;
        input: string | MultimodalInputPart[];
        system_instruction?: string;
        store?: boolean;
        generation_config?: {
          temperature?: number;
          max_output_tokens?: number;
        };
        response_format?: {
          type: "text";
          mime_type: "application/json";
          schema: Record<string, unknown>;
        };
      },
      options?: {
        signal?: AbortSignal;
        timeoutMs?: number;
      },
    ): Promise<{ output_text: string | null }>;
  };
}

export interface GeminiAiQuestionGeneratorOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  clientFactory?: (apiKey: string) => InteractionsClientLike;
}

export interface GeminiSdkEmbeddingClientLike {
  models: {
    embedContent(params: {
      model: string;
      contents: string[];
      config?: {
        outputDimensionality?: number;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ embeddings?: Array<{ values?: number[] }> }>;
  };
}

/**
 * Node/server embedding provider backed by `@google/genai` SDK `ai.models.embedContent`.
 */
export class GeminiSdkEmbeddingProvider implements EmbeddingProvider {
  readonly modelName: string;
  private readonly apiKey: string;
  private readonly outputDimensionality: number;
  private readonly clientFactory: (apiKey: string) => GeminiSdkEmbeddingClientLike;

  constructor(options: {
    apiKey: string;
    model?: string;
    outputDimensionality?: number;
    clientFactory?: (apiKey: string) => GeminiSdkEmbeddingClientLike;
  }) {
    this.apiKey = options.apiKey.trim();
    this.modelName = options.model?.trim() || DEFAULT_EMBEDDING_MODEL;
    this.outputDimensionality =
      options.outputDimensionality ?? DEFAULT_EMBEDDING_DIMENSIONS;
    this.clientFactory =
      options.clientFactory ??
      ((key: string) =>
        new GoogleGenAI({ apiKey: key }) as unknown as GeminiSdkEmbeddingClientLike);
  }

  async embedDocuments(
    inputs: ReadonlyArray<{ title?: string; text: string }>,
    signal?: AbortSignal,
  ): Promise<number[][]> {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY is required for embeddings");
    }
    if (inputs.length === 0) return [];
    const client = this.clientFactory(this.apiKey);
    const vectors: number[][] = [];

    for (let i = 0; i < inputs.length; i += EMBED_BATCH_SIZE) {
      const batch = inputs.slice(i, i + EMBED_BATCH_SIZE);
      const contents = batch.map(
        (item) => `title: ${item.title?.trim() || "none"} | text: ${item.text}`,
      );
      const response = await client.models.embedContent({
        model: this.modelName,
        contents,
        config: {
          outputDimensionality: this.outputDimensionality,
          ...(signal ? { abortSignal: signal } : {}),
        },
      });
      const embeddings = response.embeddings ?? [];
      if (embeddings.length !== batch.length) {
        throw new Error(
          `Expected ${batch.length} SDK embeddings, got ${embeddings.length}`,
        );
      }
      for (const item of embeddings) {
        if (!Array.isArray(item.values) || item.values.length === 0) {
          throw new Error("SDK returned empty embedding vector");
        }
        vectors.push(normalizeVector(item.values));
      }
    }

    return vectors;
  }

  async embedQuery(query: string, signal?: AbortSignal): Promise<number[]> {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY is required for embeddings");
    }
    const client = this.clientFactory(this.apiKey);
    const response = await client.models.embedContent({
      model: this.modelName,
      contents: [`task: question answering | query: ${query}`],
      config: {
        outputDimensionality: this.outputDimensionality,
        ...(signal ? { abortSignal: signal } : {}),
      },
    });
    const values = response.embeddings?.[0]?.values;
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error("SDK returned empty query embedding vector");
    }
    return normalizeVector(values);
  }
}

export function buildQuizSystemInstruction(): string {
  return [
    "Você é um especialista pedagógico em Língua Portuguesa (PT-BR) e BNCC.",
    "Converta conteúdo de aulas em questões objetivas para projeção em lousa digital.",
    "Regras obrigatórias:",
    `1. Responda exclusivamente em português do Brasil (PT-BR).`,
    `2. Cada enunciado (prompt) deve ter no máximo ${MAX_AI_PROMPT_LENGTH} caracteres.`,
    `3. Cada alternativa (option.text) deve ter no máximo ${MAX_AI_OPTION_LENGTH} caracteres.`,
    "4. É proibido usar alternativas como 'Todas as anteriores' ou 'Nenhuma das anteriores'.",
    "5. Seja 100% fiel ao conteúdo dos slides fornecidos e adequado à série/disciplina.",
  ].join("\n");
}

function buildUserPrompt(request: AiGenerationRequest): string {
  const { payload, mode, partialQuestions, openQuestions, targetCount } = request;
  const header = [
    `Título da aula: ${payload.lesson.title}`,
    payload.lesson.subject ? `Disciplina: ${payload.lesson.subject}` : "",
    payload.lesson.grade ? `Série: ${payload.lesson.grade}` : "",
    payload.lesson.bnccCodes?.length
      ? `Habilidades BNCC: ${payload.lesson.bnccCodes.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const slideSummary =
    request.retrievedFactsContext?.trim() ||
    payload.slides
      .map((slide) => {
        const parts = [
          `Slide ${slide.index}${slide.kind ? ` (${slide.kind})` : ""}:`,
          slide.title ?? "",
          slide.bodyText ?? "",
          slide.bulletPoints?.join("; ") ?? "",
        ].filter(Boolean);
        return parts.join(" ");
      })
      .join("\n");

  const contextLabel = request.retrievedFactsContext
    ? "Fatos relevantes recuperados do banco vetorial (cobrindo todo o arquivo, preservando o número do Slide):"
    : "Contexto completo da aula:";
  const generatedLabel = request.retrievedFactsContext
    ? "Fatos recuperados do banco vetorial de toda a aula (preserve o sourceSlideIndex indicado em cada fato):"
    : "Slides da aula:";

  const letters = ["A", "B", "C", "D"].slice(0, request.grade?.optionCount ?? 4).join(", ");
  const optionCount = request.grade?.optionCount ?? 4;
  const gradeRules = request.grade ? [request.grade.instructions] : [];
  const style = request.questionStyle ?? "multiple_choice";
  const trueFalseRule =
    'As de Verdadeiro ou Falso têm type "true_false", o prompt é uma afirmação e options são exatamente A "Verdadeiro" e B "Falso". Misture afirmações verdadeiras e falsas.';

  if (mode === "ai_assisted") {
    const candidatesJson = JSON.stringify({
      partialQuestions: partialQuestions.map((q) => ({
        sourceSlideIndex: q.sourceSlideIndex,
        prompt: q.prompt,
        options: q.options,
        bnccCode: q.bnccCode,
      })),
      openQuestions: openQuestions.map((q) => ({
        sourceSlideIndex: q.sourceSlideIndex,
        prompt: q.prompt,
        bnccCode: q.bnccCode,
      })),
    });

    return [
      `MODO: ai_assisted`,
      header,
      `Tarefa: Complete o gabarito das questões parciais e transforme cada pergunta aberta abaixo em ${
        style === "true_false"
          ? "uma afirmação de Verdadeiro ou Falso"
          : style === "mixed"
            ? `uma questão, alternando entre múltipla escolha com ${optionCount} alternativas (${letters}) e Verdadeiro ou Falso`
            : `uma questão de múltipla escolha com ${optionCount} alternativas (${letters})`
      }, preservando o tema e o sentido original de cada enunciado e o respectivo sourceSlideIndex.`,
      ...(style === "multiple_choice" ? [] : [trueFalseRule]),
      ...gradeRules,
      `Questões para completar:\n${candidatesJson}`,
      `${contextLabel}\n${slideSummary}`,
    ].join("\n\n");
  }

  const split = splitByStyle(style, targetCount);
  const wanted =
    style === "true_false"
      ? `${targetCount} questões de Verdadeiro ou Falso`
      : style === "mixed"
        ? `${targetCount} questões, sendo ${split.multipleChoice} de múltipla escolha (${optionCount} alternativas: ${letters}) e ${split.trueFalse} de Verdadeiro ou Falso,`
        : `${targetCount} questões de múltipla escolha (${optionCount} alternativas: ${letters})`;

  return [
    `MODO: ai_generated`,
    header,
    `Tarefa: Gere exatamente ${wanted} baseadas exclusivamente nos fatos/slides abaixo, com gabarito correto e explicação pedagógica curta.`,
    ...(style === "multiple_choice" ? [] : [trueFalseRule]),
    ...gradeRules,
    `${generatedLabel}\n${slideSummary}`,
  ].join("\n\n");
}

function clampTextWithEllipsis(text: string, maxLength: number): string {
  const cleaned = sanitizeText(text);
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  const budget = Math.max(1, maxLength - 1);
  const sliced = cleaned.slice(0, budget);
  const lastSpace = sliced.lastIndexOf(" ");
  const base =
    lastSpace >= Math.floor(budget * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trimEnd()}…`;
}

export function normalizeLiveGeminiPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || !("questions" in raw)) {
    return raw;
  }
  const candidate = raw as { questions?: unknown };
  if (!Array.isArray(candidate.questions)) {
    return raw;
  }
  return {
    ...candidate,
    questions: candidate.questions.map((item) => {
      if (!item || typeof item !== "object") {
        return item;
      }
      const q = item as {
        prompt?: unknown;
        options?: unknown;
        [k: string]: unknown;
      };
      return {
        ...q,
        ...(typeof q.prompt === "string"
          ? { prompt: clampTextWithEllipsis(q.prompt, MAX_AI_PROMPT_LENGTH) }
          : {}),
        ...(Array.isArray(q.options)
          ? {
              options: q.options.map((opt) => {
                if (!opt || typeof opt !== "object") {
                  return opt;
                }
                const o = opt as { text?: unknown; [k: string]: unknown };
                return typeof o.text === "string"
                  ? {
                      ...o,
                      text: clampTextWithEllipsis(o.text, MAX_AI_OPTION_LENGTH),
                    }
                  : o;
              }),
            }
          : {}),
      };
    }),
  };
}

export class GeminiAiQuestionGenerator implements AiQuestionGenerator {
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly clientFactory: (apiKey: string) => InteractionsClientLike;

  constructor(options: GeminiAiQuestionGeneratorOptions = {}) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? DEFAULT_GEMINI_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
    this.clientFactory =
      options.clientFactory ??
      ((key: string) => new GoogleGenAI({ apiKey: key }) as unknown as InteractionsClientLike);
  }

  async generate(
    request: AiGenerationRequest,
    signal: AbortSignal,
  ): Promise<unknown> {
    const resolvedKey = this.apiKey?.trim();
    if (!resolvedKey) {
      throw new Error("GEMINI_API_KEY is not configured");
    }

    let preparedRequest = request;
    if (
      !request.retrievedFactsContext &&
      estimatePayloadContextChars(request.payload) >
        FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS
    ) {
      const tempStore = new VectorFactStore();
      const { snapshot } = await tempStore.indexLessonPayload(request.payload, {
        signal,
      });
      const balanced = await tempStore.retrieveBalancedFacts(snapshot, {
        maxContextChars: DEFAULT_RETRIEVAL_CHAR_BUDGET,
        maxFacts: Math.max(24, request.targetCount * 5),
      });
      if (balanced.formattedContext) {
        preparedRequest = {
          ...request,
          retrievedFactsContext: balanced.formattedContext,
        };
      }
    }

    const client = this.clientFactory(resolvedKey);
    const candidateModels = buildServerCandidateModels(this.model);
    let interaction: { output_text: string | null } | undefined;
    let firstError: unknown;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i]!;
      try {
        interaction = await client.interactions.create(
          {
            model: candidateModel,
            store: false,
            system_instruction: buildQuizSystemInstruction(),
            input: buildUserPrompt(preparedRequest),
            generation_config: {
              temperature: 0.2,
              max_output_tokens: 4096,
            },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: AI_QUESTIONS_RESPONSE_SCHEMA,
            },
          },
          {
            signal,
            timeoutMs: this.timeoutMs,
          },
        );
        break;
      } catch (err) {
        firstError ??= err;
        if (
          signal.aborted ||
          !isTransientInteractionsError(err) ||
          i >= candidateModels.length - 1
        ) {
          throw firstError;
        }
      }
    }

    if (!interaction) {
      throw firstError instanceof Error
        ? firstError
        : new Error("Gemini interactions failed");
    }

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      throw new Error("Gemini returned an empty response");
    }

    return normalizeLiveGeminiPayload(JSON.parse(outputText) as unknown);
  }
}

export function validateAiQuestions(
  rawResponse: unknown,
  payload: CanonicalLessonPayload,
  request: AiGenerationRequest,
): GameQuestion[] {
  const parsed = RawAiPayloadSchema.parse(rawResponse);

  const slideByIndex = new Map(
    payload.slides.map((slide) => [slide.index, slide]),
  );
  const candidateMetaBySlide = new Map<
    number,
    { imageUrl?: string; bnccCode?: string }
  >();
  for (const item of [...request.partialQuestions, ...request.openQuestions]) {
    candidateMetaBySlide.set(item.sourceSlideIndex, {
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
      ...(item.bnccCode ? { bnccCode: item.bnccCode } : {}),
    });
  }

  const lessonBncc = payload.lesson.bnccCodes?.[0]?.toUpperCase();

  const validated: GameQuestion[] = [];
  for (let i = 0; i < parsed.questions.length; i += 1) {
    const rawQ = parsed.questions[i]!;
    const cleanPrompt = sanitizeText(rawQ.prompt);
    if (cleanPrompt.length === 0 || cleanPrompt.length > MAX_AI_PROMPT_LENGTH) {
      throw new Error(
        `AI question prompt out of bounds (${cleanPrompt.length} chars)`,
      );
    }

    const cleanOptions = rawQ.options.map((opt) => {
      const cleanText = sanitizeText(opt.text);
      if (cleanText.length === 0 || cleanText.length > MAX_AI_OPTION_LENGTH) {
        throw new Error(
          `AI option text out of bounds (${cleanText.length} chars)`,
        );
      }
      if (FORBIDDEN_OPTION_PATTERN.test(cleanText)) {
        throw new Error(`Forbidden generic option generated: ${cleanText}`);
      }
      return {
        id: opt.id as OptionId,
        text: cleanText,
      };
    });

    const sourceSlideIndex =
      rawQ.sourceSlideIndex ??
      request.openQuestions[i]?.sourceSlideIndex ??
      request.partialQuestions[i]?.sourceSlideIndex;

    const slideMeta =
      sourceSlideIndex !== undefined
        ? candidateMetaBySlide.get(sourceSlideIndex)
        : undefined;
    const originalSlide =
      sourceSlideIndex !== undefined
        ? slideByIndex.get(sourceSlideIndex)
        : undefined;

    const imageUrl = slideMeta?.imageUrl ?? originalSlide?.imageUrl;
    const rawBncc = rawQ.bnccCode ? extractBnccCodeFromText(rawQ.bnccCode) : undefined;
    const bnccCode = rawBncc ?? slideMeta?.bnccCode ?? lessonBncc;
    const cleanExplanation = rawQ.explanation
      ? sanitizeText(rawQ.explanation)
      : undefined;

    const validatedQuestion = GameQuestionSchema.parse({
      id: `q_ai_${sourceSlideIndex ?? i + 1}_${i + 1}`,
      ...(sourceSlideIndex !== undefined ? { sourceSlideIndex } : {}),
      // "Yes/No" and the like are two-option multiple choice.
      type:
        rawQ.type === "true_false" && !isTrueFalseOptions(cleanOptions.map((o) => o.text))
          ? "multiple_choice"
          : rawQ.type,
      prompt: cleanPrompt,
      ...(imageUrl ? { imageUrl } : {}),
      options: cleanOptions,
      correctOptionId: rawQ.correctOptionId,
      ...(cleanExplanation ? { explanation: cleanExplanation } : {}),
      ...(bnccCode ? { bnccCode } : {}),
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "needs_review",
    });

    validated.push(validatedQuestion);
  }

  return validated;
}

export async function executeWithAbortTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label = "AI generation",
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort(new Error(`${label} timed out after ${timeoutMs}ms`));
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([task(controller.signal), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function runAiGenerationWithTimeout(
  generator: AiQuestionGenerator,
  request: AiGenerationRequest,
  timeoutMs: number,
): Promise<unknown> {
  return executeWithAbortTimeout(
    (signal) => generator.generate(request, signal),
    timeoutMs,
    "AI generation",
  );
}
