import { GoogleGenAI } from "@google/genai";
import {
  CanonicalLessonPayloadSchema,
  SlideKindSchema,
  sanitizeCanonicalLessonPayload,
  sanitizeText,
  type CanonicalLessonPayload,
  type GameQuestion,
} from "@lousa-viva/contracts";
import { z } from "zod";
import { QuizExtractionError } from "./errors.js";
import {
  AI_QUESTIONS_RESPONSE_SCHEMA,
  buildQuizSystemInstruction,
  executeWithAbortTimeout,
  normalizeLiveGeminiPayload,
  validateAiQuestions,
  type InteractionsClientLike,
  type MultimodalInputPart,
} from "./layer3-ai.js";
import {
  clampAiTargetCount,
  DEFAULT_AI_GENERATED_COUNT,
  DEFAULT_GEMINI_MODEL,
  type GradeCalibration,
} from "./types.js";
import { splitByStyle, type QuestionStyle } from "./question-style.js";

export const DEFAULT_MULTIMODAL_TIMEOUT_MS = 30_000;
export const MAX_MULTIMODAL_IMAGES = 15;
export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type SupportedImageMimeType = (typeof SUPPORTED_IMAGE_MIME_TYPES)[number];

export interface MultimodalImageInput {
  dataBase64: string;
  mimeType: SupportedImageMimeType;
}

export interface MultimodalExtractionInput {
  kind: "images" | "pdf";
  title?: string;
  returnUrl?: string;
  images?: MultimodalImageInput[];
  pdfBase64?: string;
  targetCount?: number;
  grade?: GradeCalibration;
  questionStyle?: QuestionStyle;
}

export interface MultimodalExtractionResult {
  payload: CanonicalLessonPayload;
  preGeneratedQuestions: GameQuestion[];
}

export interface MultimodalSlideExtractorOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  clientFactory?: (apiKey: string) => InteractionsClientLike;
}

const RawMultimodalSlideSchema = z.object({
  index: z.number().int().min(1).optional(),
  kind: SlideKindSchema.optional(),
  title: z.string().optional(),
  bodyText: z.string().optional(),
});

const RawMultimodalResponseSchema = z.object({
  hasReadableContent: z.boolean().optional(),
  lessonTitle: z.string().optional(),
  subject: z.string().optional(),
  grade: z.string().optional(),
  bnccCodes: z.array(z.string()).optional(),
  slides: z.array(RawMultimodalSlideSchema),
  questions: z.array(z.unknown()),
});

export const MULTIMODAL_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    hasReadableContent: { type: "boolean" },
    lessonTitle: { type: "string" },
    subject: { type: "string" },
    grade: { type: "string" },
    bnccCodes: { type: "array", items: { type: "string" } },
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          kind: {
            type: "string",
            enum: ["cover", "content", "quiz", "answer_key", "activity", "unknown"],
          },
          title: { type: "string" },
          bodyText: { type: "string" },
        },
        required: ["index", "bodyText"],
      },
    },
    questions: (AI_QUESTIONS_RESPONSE_SCHEMA.properties as Record<string, unknown>)
      .questions,
  },
  required: ["hasReadableContent", "slides", "questions"],
};

function describeGenerated(
  input: MultimodalExtractionInput,
  targetCount: number,
): string {
  const letters = ["A", "B", "C", "D"]
    .slice(0, input.grade?.optionCount ?? 4)
    .join(", ");
  const style = input.questionStyle ?? "multiple_choice";
  if (style === "multiple_choice") {
    return `questões de múltipla escolha (${letters})`;
  }
  const trueFalse =
    'Verdadeiro ou Falso (type "true_false", options A "Verdadeiro" e B "Falso", com afirmações verdadeiras e falsas)';
  if (style === "true_false") return `questões de ${trueFalse}`;
  const split = splitByStyle(style, targetCount);
  return `questões, sendo ${split.multipleChoice} de múltipla escolha (${letters}) e ${split.trueFalse} de ${trueFalse},`;
}

function buildMultimodalPrompt(input: MultimodalExtractionInput, targetCount: number): string {
  const sourceLabel =
    input.kind === "pdf"
      ? "um arquivo PDF de slides/aula"
      : `${input.images?.length ?? 0} captura(s) de slides apresentados no navegador`;

  return [
    `Analise ${sourceLabel}.`,
    input.title ? `Título sugerido pela aba/arquivo: ${input.title}` : "",
    "Instruções:",
    "1. Ignore barras de ferramentas, menus ou ícones do navegador/editor (ex.: menus do Canva, PowerPoint, Google Slides) e foque apenas no conteúdo pedagógico dos slides.",
    "2. Se o material estiver totalmente em branco ou ilegível, defina hasReadableContent=false, slides=[] e questions=[].",
    "3. Caso haja conteúdo legível, defina hasReadableContent=true, extraia cada slide resumido em `slides` (index 1..N, kind, title, bodyText).",
    `4. Se os slides já trouxerem questões objetivas com alternativas, extraia-as com o gabarito correto. Caso sejam slides expositivos (ou haja menos de ${targetCount} questões prontas), gere até ${targetCount} ${describeGenerated(input, targetCount)} em PT-BR com gabarito e explicação curta baseadas fielmente nos slides.`,
    input.grade?.instructions ?? "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildMediaParts(
  input: MultimodalExtractionInput,
  resolvedTargetCount: number,
): MultimodalInputPart[] {
  const parts: MultimodalInputPart[] = [
    {
      type: "text",
      text: buildMultimodalPrompt(input, resolvedTargetCount),
    },
  ];

  if (input.kind === "pdf") {
    if (!input.pdfBase64?.trim()) {
      throw new QuizExtractionError(
        "NO_EXTRACTABLE_CONTENT",
        "Nenhum dado PDF foi fornecido para leitura multimodal.",
        422,
      );
    }
    parts.push({
      type: "document",
      data: input.pdfBase64.trim(),
      mime_type: "application/pdf",
    });
    return parts;
  }

  const images = input.images ?? [];
  if (images.length === 0 || images.length > MAX_MULTIMODAL_IMAGES) {
    throw new QuizExtractionError(
      "INVALID_MULTIMODAL_INPUT",
      `Envie entre 1 e ${MAX_MULTIMODAL_IMAGES} imagens de slides.`,
      400,
    );
  }

  for (const img of images) {
    parts.push({
      type: "image",
      data: img.dataBase64,
      mime_type: img.mimeType,
    });
  }

  return parts;
}

function classifyMultimodalApiError(error: unknown): {
  logSummary: string;
  userMessage: string;
} {
  const rawMessage =
    error instanceof Error ? error.message : String(error ?? "unknown_error");
  // Redact any accidental long token/key-like substrings before logging
  const safeLog = rawMessage.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]").slice(0, 300);
  const lower = safeLog.toLowerCase();

  if (lower.includes("timed out") || lower.includes("abort")) {
    return {
      logSummary: safeLog,
      userMessage:
        "A leitura visual com IA excedeu o tempo limite. Tente enviar menos slides por vez.",
    };
  }
  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return {
      logSummary: safeLog,
      userMessage:
        "Limite temporário da API Gemini atingido (429). Aguarde alguns instantes e tente novamente.",
    };
  }
  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("invalid api key")
  ) {
    return {
      logSummary: safeLog,
      userMessage:
        "Chave GEMINI_API_KEY inválida ou sem permissão para este modelo.",
    };
  }
  return {
    logSummary: safeLog,
    userMessage:
      "Não foi possível interpretar os slides visuais via IA no momento.",
  };
}

/**
 * Extracts canonical slide summaries and Lousa Viva questions directly from
 * screenshots (Canva, PowerPoint Online, Google Slides) or scanned/visual PDFs
 * in a single Gemini multimodal Interactions API pass.
 */
export class GeminiMultimodalSlideExtractor {
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly clientFactory: (apiKey: string) => InteractionsClientLike;

  constructor(options: MultimodalSlideExtractorOptions = {}) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? DEFAULT_GEMINI_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_MULTIMODAL_TIMEOUT_MS;
    this.clientFactory =
      options.clientFactory ??
      ((key: string) =>
        new GoogleGenAI({ apiKey: key }) as unknown as InteractionsClientLike);
  }

  hasApiKey(): boolean {
    return Boolean(this.apiKey?.trim());
  }

  async extract(
    input: MultimodalExtractionInput,
  ): Promise<MultimodalExtractionResult> {
    const resolvedKey = this.apiKey?.trim();
    if (!resolvedKey) {
      throw new QuizExtractionError(
        "AI_EXTRACTION_UNAVAILABLE",
        "A chave GEMINI_API_KEY não está configurada para ler slides visuais/escaneados.",
        503,
      );
    }

    const resolvedTargetCount = clampAiTargetCount(
      input.targetCount,
      DEFAULT_AI_GENERATED_COUNT,
    );
    const parts = buildMediaParts(input, resolvedTargetCount);
    const client = this.clientFactory(resolvedKey);

    let outputText: string | null | undefined;
    try {
      outputText = await executeWithAbortTimeout(
        async (signal) => {
          const interaction = await client.interactions.create(
            {
              model: this.model,
              store: false,
              system_instruction: buildQuizSystemInstruction(),
              input: parts,
              generation_config: {
                temperature: 0.2,
                max_output_tokens: 4096,
              },
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema: MULTIMODAL_RESPONSE_SCHEMA,
              },
            },
            {
              signal,
              timeoutMs: this.timeoutMs,
            },
          );
          return interaction.output_text;
        },
        this.timeoutMs,
        "Multimodal slide extraction",
      );
    } catch (error) {
      if (error instanceof QuizExtractionError) {
        throw error;
      }
      const { logSummary, userMessage } = classifyMultimodalApiError(error);
      console.warn("[quiz-extractor] Multimodal extraction failed:", logSummary);
      throw new QuizExtractionError(
        "AI_EXTRACTION_UNAVAILABLE",
        userMessage,
        503,
      );
    }

    if (!outputText?.trim()) {
      throw new QuizExtractionError(
        "AI_EXTRACTION_UNAVAILABLE",
        "O modelo multimodal retornou resposta vazia.",
        503,
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(outputText.trim());
    } catch {
      throw new QuizExtractionError(
        "AI_EXTRACTION_UNAVAILABLE",
        "Não foi possível interpretar a resposta estruturada dos slides.",
        503,
      );
    }

    const parsedMeta = RawMultimodalResponseSchema.safeParse(rawJson);
    if (
      !parsedMeta.success ||
      parsedMeta.data.hasReadableContent === false ||
      parsedMeta.data.slides.length === 0
    ) {
      throw new QuizExtractionError(
        "NO_EXTRACTABLE_CONTENT",
        "Não foi encontrado conteúdo pedagógico legível nas imagens ou PDF enviados.",
        422,
      );
    }

    const normalizedSlides = parsedMeta.data.slides
      .map((slide, idx) => ({
        index: slide.index ?? idx + 1,
        kind: slide.kind ?? (idx === 0 ? "cover" : "content"),
        ...(slide.title?.trim() ? { title: sanitizeText(slide.title) } : {}),
        ...(slide.bodyText?.trim()
          ? { bodyText: sanitizeText(slide.bodyText) }
          : {}),
      }))
      .filter((s) => Boolean(s.title || s.bodyText));

    if (normalizedSlides.length === 0) {
      throw new QuizExtractionError(
        "NO_EXTRACTABLE_CONTENT",
        "Os slides capturados não continham texto ou conteúdo identificável.",
        422,
      );
    }

    const cleanTitle =
      sanitizeText(parsedMeta.data.lessonTitle || input.title || "") ||
      normalizedSlides[0]?.title ||
      "Aula Capturada";

    const payloadCandidate = CanonicalLessonPayloadSchema.parse({
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: {
        id: `${input.kind}_${Date.now().toString(36)}`,
        title: cleanTitle,
        ...(parsedMeta.data.subject?.trim()
          ? { subject: sanitizeText(parsedMeta.data.subject) }
          : {}),
        ...(parsedMeta.data.grade?.trim()
          ? { grade: sanitizeText(parsedMeta.data.grade) }
          : {}),
        ...(parsedMeta.data.bnccCodes?.length
          ? {
              bnccCodes: parsedMeta.data.bnccCodes
                .map((c) => sanitizeText(c).toUpperCase())
                .filter(Boolean),
            }
          : {}),
        language: "pt-BR",
      },
      slides: normalizedSlides.map((s, idx) => ({ ...s, index: idx + 1 })),
      ...(input.returnUrl ? { returnUrl: input.returnUrl } : {}),
    });

    const sanitizedPayload = sanitizeCanonicalLessonPayload(payloadCandidate);

    const normalizedQuestionsPayload = normalizeLiveGeminiPayload({
      questions: parsedMeta.data.questions,
    }) as { questions?: unknown[] };

    const rawQuestionsList = Array.isArray(normalizedQuestionsPayload?.questions)
      ? normalizedQuestionsPayload.questions
      : [];

    const preGeneratedQuestions: GameQuestion[] = [];
    for (let idx = 0; idx < rawQuestionsList.length; idx += 1) {
      const candidate = rawQuestionsList[idx];
      try {
        const validatedSingle = validateAiQuestions(
          { questions: [candidate] },
          sanitizedPayload,
          {
            mode: "ai_generated",
            payload: sanitizedPayload,
            partialQuestions: [],
            openQuestions: [],
            targetCount: resolvedTargetCount,
          },
        );
        const q = validatedSingle[0];
        if (q) {
          preGeneratedQuestions.push({
            ...q,
            id: `q_ai_${q.sourceSlideIndex ?? idx + 1}_${preGeneratedQuestions.length + 1}`,
          });
        }
      } catch (err) {
        console.warn(
          `[quiz-extractor] Skipping invalid multimodal question #${idx + 1}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }

    return {
      payload: sanitizedPayload,
      preGeneratedQuestions,
    };
  }
}
