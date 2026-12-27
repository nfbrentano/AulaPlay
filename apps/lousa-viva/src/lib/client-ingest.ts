"use client";

import { toContentLanguage } from "./content-language";
import {
  buildGradeInstructions,
  fitOptionsToGrade,
  gradeNotAdaptedWarning,
  parseGradeLevel,
  type GradeLevel,
} from "./grade-levels";
import {
  TRUE_FALSE_LABELS,
  trueFalseOptions,
  type TrueFalseLanguage,
} from "./question-rules";
import {
  dropRepeatedQuestions,
  SINGLE_MISS_NEW_QUESTIONS,
} from "./reinforcement";
import {
  CanonicalLessonPayloadSchema,
  DEFAULT_SESSION_TTL_SECONDS,
  GameDeckSchema,
  GameQuestionSchema,
  formatZodErrors,
  sanitizeCanonicalLessonPayload,
  type CanonicalLessonPayload,
  type CanonicalLessonSource,
  type CanonicalSlide,
  type GameDeck,
  type GameQuestion,
  type GameSessionQuestionStat,
  type OptionId,
  type PublicGameSession,
  type TimeLimitSeconds,
} from "@lousa-viva/contracts";
import {
  DEFAULT_RETRIEVAL_CHAR_BUDGET,
  FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS,
  buildLocalFallbackQuestions,
  chunkTextIntoFacts,
  clampAiTargetCount,
  computeContentHash,
  estimatePayloadContextChars,
  extractLayer1Structured,
  isTrueFalseOptions,
  selectByStyle,
  splitByStyle,
  type QuestionStyle,
  extractLayer2Heuristic,
  hasExtractablePedagogicalContent,
} from "@lousa-viva/quiz-extractor";
import { XMLParser } from "fast-xml-parser";
import JSZip from "jszip";
import {
  getDefaultModelForProvider,
  redactAiSecrets,
  resolveNvidiaProxyEndpoint,
  type AiProviderId,
} from "./ai-providers";
import {
  isPortableGameDeckShape,
  parseImportedGameDeckJson,
} from "./deck-portability";
import {
  createClientFactStore,
  queryDeckFactContext,
  type FactBankSummary,
} from "./fact-store-idb";
import { coerceFlexibleLessonInput } from "./mapStacyResponse";
import { hydrateMatchFromIngest } from "./match-storage";
import {
  AiServiceError,
  MissingAiKeyError,
  toUserMessage,
} from "./user-message";
import { getMessages, resolveInitialAppLocale } from "./i18n";

export const STATIC_VISION_GUIDANCE_MESSAGE =
  "Nenhuma chave de IA ativa foi encontrada para sua conta. Peça ao administrador para cadastrar uma chave em /admin (aba Chaves de IA), ou exporte seus slides como .pptx, .pdf com texto selecionável ou cole o texto/JSON da aula.";

const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_PPTX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_PPTX_SLIDES = 500;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: false,
  isArray: (name) =>
    name === "p:sldId" || name === "Relationship" || name === "a:p",
});

export function isStaticExportMode(): boolean {
  return process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
}

export function getOptionalApiBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");
  return raw ? raw : null;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getOptionalApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function shouldUseClientSideIngest(): boolean {
  return isStaticExportMode() && !getOptionalApiBaseUrl();
}

export function buildClientSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `sess_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `sess_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export interface ClientAiKey {
  apiKey: string;
  model: string;
  provider?: AiProviderId;
}

export interface ClientIngestResult {
  sessionId: string;
  gameDeck: GameDeck;
  publicSession: PublicGameSession;
  aiWarning?: string;
  factBankStats?: FactBankSummary;
}

const INGEST_WARNING_PREFIX = "lousa:ingest-warning:";

export function saveClientIngestWarning(sessionId: string, warning: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${INGEST_WARNING_PREFIX}${sessionId}`, warning);
  } catch {
    // Ignore storage errors
  }
}

export function consumeClientIngestWarning(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const key = `${INGEST_WARNING_PREFIX}${sessionId}`;
    const value = window.sessionStorage.getItem(key);
    if (value) {
      window.sessionStorage.removeItem(key);
    }
    return value;
  } catch {
    return null;
  }
}

export function ingestDeckClient(
  gameDeck: GameDeck,
  options: {
    source?: CanonicalLessonSource;
    returnUrl?: string;
  } = {},
): ClientIngestResult {
  const sessionId = buildClientSessionId();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEFAULT_SESSION_TTL_SECONDS * 1000);

  const publicSession: PublicGameSession = {
    sessionId,
    gameDeck,
    source: options.source ?? "manual_import",
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    ...(options.returnUrl ? { returnUrl: options.returnUrl } : {}),
  };

  hydrateMatchFromIngest({
    sessionId,
    gameDeck,
    source: options.source ?? "manual_import",
    ...(options.returnUrl ? { returnUrl: options.returnUrl } : {}),
  });

  return {
    sessionId,
    gameDeck,
    publicSession,
  };
}

export async function ingestUnknownJsonClient(
  rawInput: unknown,
  options: {
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
    aiKey?: ClientAiKey | null;
    onProgress?: (message: string) => void;
    /** Year picked by the teacher; wins over the grade found in the material. */
    grade?: string;
    /** The questions already follow the grade (generated from images). */
    gradeAdapted?: boolean;
    /** Kind of question to generate; ready-made ones keep theirs. */
    questionStyle?: QuestionStyle;
  } = {},
): Promise<ClientIngestResult> {
  if (isPortableGameDeckShape(rawInput)) {
    const imported = parseImportedGameDeckJson(rawInput);
    if (!imported.ok) {
      throw new Error(imported.error);
    }
    const titled = options.titleOverride?.trim()
      ? {
          ...imported.gameDeck,
          title: options.titleOverride.trim().slice(0, 180),
        }
      : imported.gameDeck;
    const grade = parseGradeLevel(options.grade);
    const finalDeck = grade
      ? { ...titled, metadata: { ...titled.metadata, grade: grade.value } }
      : titled;
    const result = ingestDeckClient(finalDeck, {
      source: options.source ?? "manual_import",
      returnUrl: options.returnUrl,
    });
    const warning = [
      grade ? gradeNotAdaptedWarning(grade) : "",
      isCustomStyle(options.questionStyle) ? styleNotAppliedMessage() : "",
    ]
      .filter(Boolean)
      .join(" ");
    return warning ? { ...result, aiWarning: warning } : result;
  }

  return ingestCanonicalPayloadClient(rawInput, options);
}

export async function ingestCanonicalPayloadClient(
  rawInput: unknown,
  options: {
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
    aiKey?: ClientAiKey | null;
    onProgress?: (message: string) => void;
    /** Year picked by the teacher; wins over the grade found in the material. */
    grade?: string;
    /** The questions already follow the grade (generated from images). */
    gradeAdapted?: boolean;
    /** Kind of question to generate; ready-made ones keep theirs. */
    questionStyle?: QuestionStyle;
  } = {},
): Promise<ClientIngestResult> {
  const coerced = coerceFlexibleLessonInput(rawInput);
  const parsed = CanonicalLessonPayloadSchema.safeParse(coerced);
  if (!parsed.success) {
    throw new Error(
      `O conteúdo enviado não está no formato esperado: ${formatZodErrors(parsed.error)}`,
    );
  }

  const sanitized: CanonicalLessonPayload = sanitizeCanonicalLessonPayload(
    parsed.data,
  );
  if (options.titleOverride?.trim()) {
    sanitized.lesson.title = options.titleOverride.trim().slice(0, 180);
  }

  const grade = parseGradeLevel(options.grade);
  if (grade) {
    sanitized.lesson.grade = grade.value;
  }

  if (!hasExtractablePedagogicalContent(sanitized)) {
    throw new Error(
      "O material enviado não possui texto pedagógico suficiente para gerar perguntas no navegador.",
    );
  }

  const contentHash = computeContentHash(sanitized);
  const deckId = `deck_${contentHash.slice(0, 12)}`;
  const targetCount = clampAiTargetCount(options.targetCount ?? 6);
  const layer1 = extractLayer1Structured(sanitized);
  const layer2 =
    layer1.completeQuestions.length >= targetCount
      ? { completeQuestions: [], openQuestions: [] }
      : extractLayer2Heuristic(sanitized, layer1.consumedSlideIndexes);

  const combined = [
    ...layer1.completeQuestions,
    ...layer2.completeQuestions,
  ].slice(0, targetCount);

  let questions: GameQuestion[] = combined;
  let extractionMode: GameDeck["metadata"]["extractionMode"] = "deterministic";
  let aiWarning: string | undefined;
  let generatedByAi = Boolean(options.gradeAdapted);
  let factBankStats: FactBankSummary | undefined;

  const estimatedChars = estimatePayloadContextChars(sanitized);
  const isLargeDocument =
    estimatedChars > FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS ||
    sanitized.slides.length > 20;
  const needsAi = combined.length < targetCount && Boolean(options.aiKey?.apiKey);

  let factBankContext: string | undefined;

  try {
    const isGeminiProvider = (options.aiKey?.provider ?? "gemini") === "gemini";
    const useRemoteEmbeddings = isLargeDocument && needsAi && isGeminiProvider;
    if (useRemoteEmbeddings) {
      options.onProgress?.(
        "Indexando fatos do arquivo grande no banco vetorial...",
      );
    }
    const factStore = createClientFactStore({
      apiKey: options.aiKey?.apiKey,
      useRemoteEmbeddings,
    });
    const { snapshot } = await factStore.indexLessonPayload(sanitized, {
      deckId,
      contentHash,
    });
    if (snapshot.totalFacts > 0) {
      factBankStats = {
        deckId: snapshot.deckId,
        totalFacts: snapshot.totalFacts,
        totalSlides: snapshot.totalSlides,
        embeddingModel: snapshot.embeddingModel,
      };
      if (isLargeDocument && needsAi) {
        options.onProgress?.(
          "Consultando fatos relevantes em todo o documento para gerar perguntas...",
        );
        const balanced = await factStore.retrieveBalancedFacts(snapshot, {
          maxContextChars: DEFAULT_RETRIEVAL_CHAR_BUDGET,
          maxFacts: Math.max(24, targetCount * 5),
          focusQueries: [
            ...(sanitized.lesson.bnccCodes ?? []),
            ...combined.map((q) => q.prompt),
          ],
          existingPrompts: combined.map((q) => q.prompt),
        });
        if (balanced.formattedContext) {
          factBankContext = balanced.formattedContext;
        }
      }
    }
  } catch {
    // Non-blocking: vector indexing failure never blocks deck ingestion
  }

  if (needsAi && options.aiKey?.apiKey) {
    const neededCount = Math.max(1, targetCount - combined.length);
    try {
      const aiQuestions = await generateQuestionsFromSlidesWithKeyClient(
        sanitized,
        {
          apiKey: options.aiKey.apiKey,
          model: options.aiKey.model,
          provider: options.aiKey.provider,
          targetCount: neededCount,
          existingPrompts: combined.map((q) => q.prompt),
          factBankContext,
          onProgress: options.onProgress,
          grade,
          questionStyle: options.questionStyle,
        },
      );
      if (aiQuestions.length > 0) {
        generatedByAi = true;
        questions = [...combined, ...aiQuestions].slice(0, targetCount);
        extractionMode = combined.length > 0 ? "ai_assisted" : "ai_generated";
      }
    } catch (err) {
      const locale = resolveInitialAppLocale();
      const { aiFailed, aiFallbackUsed } = getMessages(locale).errors;
      aiWarning = `${toUserMessage(err, aiFailed, locale)} ${aiFallbackUsed}`;
    }
  }

  if (questions.length === 0) {
    questions = buildLocalFallbackQuestions(
      sanitized,
      layer2.openQuestions,
      targetCount,
    );
  }

  if (questions.length === 0) {
    throw new Error(
      "Não foi possível extrair perguntas do material enviado. Tente incluir mais texto ou perguntas.",
    );
  }

  if (grade) {
    questions = questions.map((q) => ({
      ...q,
      timeLimitSeconds: grade.seconds,
    }));
    if (extractionMode === "deterministic" && !options.gradeAdapted) {
      aiWarning = [aiWarning, gradeNotAdaptedWarning(grade)]
        .filter(Boolean)
        .join(" ");
    }
  }

  if (isCustomStyle(options.questionStyle) && !generatedByAi) {
    aiWarning = [aiWarning, styleNotAppliedMessage()].filter(Boolean).join(" ");
  }

  const gameDeck: GameDeck = {
    deckId,
    lessonId: sanitized.lesson.id,
    contentHash,
    title: sanitized.lesson.title,
    metadata: {
      subject: sanitized.lesson.subject,
      grade: sanitized.lesson.grade,
      bnccCodes: sanitized.lesson.bnccCodes ?? [],
      extractionMode,
    },
    questions,
    createdAt: new Date().toISOString(),
  };

  const res = ingestDeckClient(gameDeck, {
    source: options.source ?? sanitized.source,
    returnUrl: options.returnUrl,
  });
  return {
    ...res,
    ...(aiWarning ? { aiWarning } : {}),
    ...(factBankStats ? { factBankStats } : {}),
  };
}

function inferSlideKind(text: string, index: number): CanonicalSlide["kind"] {
  if (
    /\b(?:gabarito|respostas?\s+corretas?)\b/i.test(text) &&
    !/\b[A-D]\)/i.test(text)
  ) {
    return "answer_key";
  }
  if (
    /\b(?:quest[ãa]o|pergunta|verdadeiro\s+ou\s+falso)\b/i.test(text) ||
    /(?:^|\n)[A-D][).]\s+/m.test(text)
  ) {
    return "quiz";
  }
  return index === 1 ? "cover" : "content";
}

export function buildPayloadFromPlainText(
  rawText: string,
  titleOverride?: string,
): CanonicalLessonPayload {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    throw new Error("O texto enviado está vazio.");
  }

  const rawBlocks = normalized
    .split(/\n\s*---+\s*\n|\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  const blocks: string[] = [];
  for (const block of rawBlocks.length > 0 ? rawBlocks : [normalized]) {
    if (block.length > 2_500) {
      blocks.push(...chunkTextIntoFacts(block, 1_800));
    } else {
      blocks.push(block);
    }
  }

  const slides: CanonicalSlide[] = blocks
    .slice(0, MAX_PPTX_SLIDES)
    .map((block, idx) => {
      const lines = block
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      const firstLine = lines[0] ?? `Slide ${idx + 1}`;
      const rest = lines.slice(1).join("\n");
      return {
        index: idx + 1,
        kind: inferSlideKind(block, idx + 1),
        title: firstLine.slice(0, 160),
        bodyText: rest || firstLine,
      };
    });

  const inferredTitle =
    titleOverride?.trim() ||
    slides[0]?.title?.slice(0, 120) ||
    "Aula importada";

  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: `txt_${Date.now().toString(36)}`,
      title: inferredTitle,
      language: "pt-BR",
    },
    slides,
  };
}

export async function ingestPlainTextClient(
  text: string,
  options: {
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
    aiKey?: ClientAiKey | null;
    onProgress?: (message: string) => void;
    /** Year picked by the teacher; wins over the grade found in the material. */
    grade?: string;
    /** The questions already follow the grade (generated from images). */
    gradeAdapted?: boolean;
    /** Kind of question to generate; ready-made ones keep theirs. */
    questionStyle?: QuestionStyle;
  } = {},
): Promise<ClientIngestResult> {
  const payload = buildPayloadFromPlainText(text, options.titleOverride);
  return ingestCanonicalPayloadClient(payload, {
    targetCount: options.targetCount,
    titleOverride: options.titleOverride,
    source: options.source ?? "manual_import",
    returnUrl: options.returnUrl,
    grade: options.grade,
    questionStyle: options.questionStyle,
    aiKey: options.aiKey,
    onProgress: options.onProgress,
  });
}

function collectXmlTextNodes(node: unknown, chunks: string[]): void {
  if (node === null || node === undefined) return;
  if (typeof node === "string" || typeof node === "number") {
    const str = String(node).trim();
    if (str) chunks.push(str);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectXmlTextNodes(item, chunks);
    }
    return;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    if ("a:t" in record) {
      collectXmlTextNodes(record["a:t"], chunks);
      return;
    }
    for (const [key, value] of Object.entries(record)) {
      if (key.startsWith("@_")) continue;
      collectXmlTextNodes(value, chunks);
    }
  }
}

function extractParagraphsFromSlideXml(xmlText: string): string[] {
  const parsed = xmlParser.parse(xmlText) as Record<string, unknown>;
  const paragraphs: string[] = [];

  const walk = (node: unknown) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node === "object") {
      const record = node as Record<string, unknown>;
      if ("a:p" in record && Array.isArray(record["a:p"])) {
        for (const pNode of record["a:p"]) {
          const runs: string[] = [];
          collectXmlTextNodes(pNode, runs);
          const line = runs.join(" ").replace(/\s+/g, " ").trim();
          if (line) paragraphs.push(line);
        }
        return;
      }
      for (const [key, value] of Object.entries(record)) {
        if (!key.startsWith("@_")) walk(value);
      }
    }
  };

  walk(parsed);
  return paragraphs;
}

async function parsePptxInBrowser(
  buffer: Uint8Array,
  title: string,
): Promise<CanonicalLessonPayload> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error("O arquivo .pptx está corrompido ou não é um pacote válido.");
  }

  const presentationFile = zip.file("ppt/presentation.xml");
  const slideEntries = Object.keys(zip.files).filter(
    (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name) && !zip.files[name]?.dir,
  );

  if (!presentationFile || slideEntries.length === 0) {
    throw new Error(
      "Arquivo inválido: o .pptx enviado não contém a estrutura OOXML esperada.",
    );
  }

  let totalUncompressed = 0;
  const decoder = new TextDecoder("utf-8");

  const sortedPaths = slideEntries.sort((a, b) => {
    const numA = Number(a.match(/slide(\d+)\.xml$/i)?.[1] ?? "0");
    const numB = Number(b.match(/slide(\d+)\.xml$/i)?.[1] ?? "0");
    return numA - numB;
  });

  const slides: CanonicalSlide[] = [];
  for (const slidePath of sortedPaths.slice(0, MAX_PPTX_SLIDES)) {
    const fileEntry = zip.file(slidePath);
    if (!fileEntry) continue;
    const bytes = await fileEntry.async("uint8array");
    totalUncompressed += bytes.byteLength;
    if (totalUncompressed > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new Error("O arquivo .pptx excede o limite de 50 MB descompactados.");
    }
    const xml = decoder.decode(bytes);
    const lines = extractParagraphsFromSlideXml(xml);
    if (lines.length === 0) continue;

    const index = slides.length + 1;
    const [firstLine, ...restLines] = lines;
    const joined = lines.join("\n");
    slides.push({
      index,
      kind: inferSlideKind(joined, index),
      title: firstLine,
      bodyText: restLines.length > 0 ? restLines.join("\n") : firstLine,
    });
  }

  if (slides.length === 0) {
    throw new Error("O arquivo .pptx não possui texto legível nos slides.");
  }

  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: `pptx_${Date.now().toString(36)}`,
      title,
      language: "pt-BR",
    },
    slides,
  };
}

export async function ingestDocumentFileClient(
  file: File,
  options: {
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
    aiKey?: ClientAiKey | null;
    onProgress?: (message: string) => void;
    /** Year picked by the teacher; wins over the grade found in the material. */
    grade?: string;
    /** The questions already follow the grade (generated from images). */
    gradeAdapted?: boolean;
    /** Kind of question to generate; ready-made ones keep theirs. */
    questionStyle?: QuestionStyle;
  } = {},
): Promise<ClientIngestResult> {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error("O arquivo enviado excede o limite máximo de 15 MB.");
  }

  const ext = file.name.trim().toLowerCase().split(".").pop() ?? "";
  const defaultTitle =
    options.titleOverride?.trim() ||
    file.name.replace(/\.[^.]+$/, "").trim() ||
    "Aula importada";
  const resolvedSource = options.source ?? "manual_import";

  if (ext === "json") {
    const rawText = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error("O arquivo .json enviado não contém um JSON válido.");
    }
    return ingestUnknownJsonClient(parsed, {
      targetCount: options.targetCount,
      titleOverride: options.titleOverride,
      source: resolvedSource,
      returnUrl: options.returnUrl,
      grade: options.grade,
      questionStyle: options.questionStyle,
      aiKey: options.aiKey,
      onProgress: options.onProgress,
    });
  }

  if (ext === "txt") {
    const rawText = await file.text();
    return ingestPlainTextClient(rawText, {
      targetCount: options.targetCount,
      titleOverride: defaultTitle,
      source: resolvedSource,
      returnUrl: options.returnUrl,
      grade: options.grade,
      questionStyle: options.questionStyle,
      aiKey: options.aiKey,
      onProgress: options.onProgress,
    });
  }

  if (ext === "pptx") {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const payload = await parsePptxInBrowser(buffer, defaultTitle);
    return ingestCanonicalPayloadClient(payload, {
      targetCount: options.targetCount,
      titleOverride: options.titleOverride,
      source: resolvedSource,
      returnUrl: options.returnUrl,
      grade: options.grade,
      questionStyle: options.questionStyle,
      aiKey: options.aiKey,
      onProgress: options.onProgress,
    });
  }

  if (ext === "pdf") {
    const buffer = new Uint8Array(await file.arrayBuffer());
    try {
      const { extractText } = await import("unpdf");
      const result = await extractText(buffer, { mergePages: false });
      const pages = Array.isArray(result.text)
        ? result.text
        : [String(result.text ?? "")];
      const nonEmptyPages = pages
        .map((page) => page.trim())
        .filter((page) => page.length > 0);

      if (nonEmptyPages.length === 0) {
        throw new Error(
          "Este PDF parece conter apenas imagens escaneadas sem camada de texto. No modo gratuito no navegador, exporte como .pptx ou cole o texto da aula.",
        );
      }

      const slides: CanonicalSlide[] = nonEmptyPages
        .slice(0, MAX_PPTX_SLIDES)
        .map((pageText, idx) => {
          const lines = pageText
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          return {
            index: idx + 1,
            kind: inferSlideKind(pageText, idx + 1),
            title: lines[0]?.slice(0, 160) ?? `Página ${idx + 1}`,
            bodyText: lines.slice(1).join("\n") || pageText,
          };
        });

      const payload: CanonicalLessonPayload = {
        schemaVersion: "1.0",
        source: "manual_import",
        lesson: {
          id: `pdf_${Date.now().toString(36)}`,
          title: defaultTitle,
          language: "pt-BR",
        },
        slides,
      };
      return ingestCanonicalPayloadClient(payload, {
        targetCount: options.targetCount,
        titleOverride: options.titleOverride,
        source: resolvedSource,
        returnUrl: options.returnUrl,
        grade: options.grade,
        questionStyle: options.questionStyle,
        aiKey: options.aiKey,
        onProgress: options.onProgress,
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes("camada de texto")) {
        throw err;
      }
      throw new Error(
        "Não foi possível extrair texto deste PDF no navegador. Tente exportar como .pptx ou colar o texto da aula.",
      );
    }
  }

  throw new Error(
    "Formato não suportado. Use .pptx, .pdf (com texto), .txt ou .json.",
  );
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch?.[1]?.trim() ?? trimmed;
}

const OPTION_IDS: readonly OptionId[] = ["A", "B", "C", "D"];

interface GeminiQuizRawResponse {
  title?: string;
  questions?: Array<{
    sourceSlideIndex?: number;
    prompt?: string;
    options?: string[];
    correctIndex?: number;
    explanation?: string;
    bnccCode?: string;
  }>;
}

/** Models checked on 2026-12-24; the 2.5 family answers 404 to new keys. */
export const GEMINI_CLIENT_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
] as const;

export function buildCandidateGeminiModels(preferredModel: string): string[] {
  const clean = preferredModel.trim() || GEMINI_CLIENT_FALLBACK_MODELS[0];
  const seen = new Set<string>([clean]);
  const ordered = [clean];
  for (const fallback of GEMINI_CLIENT_FALLBACK_MODELS) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      ordered.push(fallback);
    }
  }
  return ordered.slice(0, 4);
}

function isTransientGeminiStatus(status: number): boolean {
  return (
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveRetryBackoffMs(attemptIndex: number): number {
  if (typeof process !== "undefined" && process.env?.VITEST) {
    return 5;
  }
  const base = attemptIndex === 0 ? 650 : 1_100;
  return base + Math.floor(Math.random() * 250);
}

class GeminiHttpCallError extends AiServiceError {
  readonly apiDetail: string;
  readonly transient: boolean;

  constructor(status: number, apiDetail: string, message: string) {
    super(status, message);
    this.apiDetail = apiDetail;
    this.transient = isTransientGeminiStatus(status);
  }
}

function createAbortError(message = "Operação cancelada."): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException(message, "AbortError");
  }
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError("Operação cancelada.");
  }
}

async function attemptGeminiGenerateContentJson<T = GeminiQuizRawResponse>(
  parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  >,
  apiKey: string,
  model: string,
  externalSignal?: AbortSignal,
): Promise<T> {
  throwIfAborted(externalSignal);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 30_000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      }),
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw createAbortError("Operação cancelada.");
    }
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      throw new GeminiHttpCallError(
        408,
        "",
        "O serviço de IA demorou mais de 30s para responder. Tente novamente em instantes.",
      );
    }
    throw new GeminiHttpCallError(
      503,
      "",
      "Falha de conexão ao chamar o serviço de IA.",
    );
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }

  if (!res.ok) {
    let apiErrorDetail = "";
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string };
      };
      if (errBody?.error?.message) {
        apiErrorDetail = `: ${errBody.error.message}`;
      }
    } catch {
      // Ignore non-JSON error body
    }
    const isCapacity = res.status === 503 || res.status === 429;
    const hint = isCapacity
      ? "O modelo está temporariamente sobrecarregado; tente novamente em instantes."
      : "Verifique a chave e o modelo no painel Admin.";
    throw new GeminiHttpCallError(
      res.status,
      apiErrorDetail,
      `O serviço de IA retornou erro (${res.status})${apiErrorDetail}. ${hint}`,
    );
  }

  const rawJson = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const textResponse = (rawJson.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();

  try {
    return JSON.parse(stripMarkdownJsonFence(textResponse)) as T;
  } catch {
    throw new Error("A resposta da IA não veio em JSON válido. Tente novamente.");
  }
}

async function callGeminiGenerateContentJson<T = GeminiQuizRawResponse>(
  parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  >,
  options: {
    apiKey: string;
    model: string;
    signal?: AbortSignal;
    onProgress?: (message: string) => void;
  },
): Promise<T> {
  const candidates = buildCandidateGeminiModels(options.model);
  // Reported when the whole chain fails: it is about the teacher's own model,
  // while a later one may only say that a fallback no longer exists.
  let firstError: unknown;

  for (let i = 0; i < candidates.length; i += 1) {
    throwIfAborted(options.signal);
    const candidateModel = candidates[i]!;
    try {
      return await attemptGeminiGenerateContentJson<T>(
        parts,
        options.apiKey,
        candidateModel,
        options.signal,
      );
    } catch (err) {
      if (
        options.signal?.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        throw err;
      }
      firstError ??= err;
      const isTransient =
        err instanceof GeminiHttpCallError && err.transient;
      const hasNextCandidate = i < candidates.length - 1;
      if (!isTransient || !hasNextCandidate) {
        throw firstError;
      }
      options.onProgress?.(
        `Modelo ${candidateModel} indisponível (${err.status}). Tentando modelo alternativo...`,
      );
      // A missing model will not come back by waiting.
      if (err.status !== 404) {
        await sleepMs(resolveRetryBackoffMs(i));
      }
      throwIfAborted(options.signal);
    }
  }

  throw firstError instanceof Error
    ? firstError
    : new Error("Falha ao consultar o serviço de IA.");
}

async function callNvidiaProxyTextJson<T = GeminiQuizRawResponse>(
  promptText: string,
  options: {
    apiKey: string;
    model: string;
    signal?: AbortSignal;
  },
): Promise<T> {
  throwIfAborted(options.signal);
  const endpoint = resolveNvidiaProxyEndpoint(isStaticExportMode());
  if (!endpoint) {
    throw new Error(
      "O provedor NVIDIA NIM requer servidor Node (/api/ai-proxy) ou NEXT_PUBLIC_NVIDIA_PROXY_URL configurado no build estático.",
    );
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 30_000);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onExternalAbort, { once: true });

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        provider: "nvidia_nim",
        model: options.model,
        apiKey: options.apiKey.trim(),
        promptText,
      }),
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw createAbortError("Operação cancelada.");
    }
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      throw new AiServiceError(
        408,
        "O serviço NVIDIA NIM demorou mais de 30s para responder. Tente novamente em instantes.",
      );
    }
    throw new AiServiceError(503, "Falha de conexão ao chamar o proxy NVIDIA NIM.");
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }

  let payload: { text?: string; error?: string } = {};
  try {
    payload = (await res.json()) as { text?: string; error?: string };
  } catch {
    payload = {};
  }

  if (!res.ok) {
    const safeDetail = payload.error
      ? redactAiSecrets(payload.error)
      : `Erro HTTP ${res.status} ao consultar NVIDIA NIM.`;
    throw new AiServiceError(res.status, safeDetail);
  }

  const textResponse = String(payload.text ?? "").trim();
  try {
    return JSON.parse(stripMarkdownJsonFence(textResponse)) as T;
  } catch {
    throw new Error(
      "A resposta da NVIDIA NIM não veio em JSON válido. Tente novamente.",
    );
  }
}

async function callAiTextJson<T = GeminiQuizRawResponse>(
  promptText: string,
  options: {
    apiKey: string;
    model: string;
    provider?: AiProviderId;
    signal?: AbortSignal;
    onProgress?: (message: string) => void;
  },
): Promise<T> {
  if (options.provider === "nvidia_nim") {
    return callNvidiaProxyTextJson<T>(promptText, {
      apiKey: options.apiKey,
      model: options.model,
      signal: options.signal,
    });
  }
  return callGeminiGenerateContentJson<T>([{ text: promptText }], options);
}

async function generateQuestionsFromSlidesWithKeyClient(
  payload: CanonicalLessonPayload,
  options: {
    apiKey: string;
    model: string;
    provider?: AiProviderId;
    targetCount: number;
    existingPrompts?: string[];
    factBankContext?: string;
    onProgress?: (message: string) => void;
    grade?: GradeLevel | null;
    questionStyle?: QuestionStyle;
  },
): Promise<GameQuestion[]> {
  let contextText = options.factBankContext?.trim() ?? "";

  if (!contextText) {
    if (
      estimatePayloadContextChars(payload) > DEFAULT_RETRIEVAL_CHAR_BUDGET
    ) {
      const store = createClientFactStore({
        apiKey: options.apiKey,
        useRemoteEmbeddings: (options.provider ?? "gemini") === "gemini",
      });
      const { snapshot } = await store.indexLessonPayload(payload);
      const balanced = await store.retrieveBalancedFacts(snapshot, {
        maxContextChars: DEFAULT_RETRIEVAL_CHAR_BUDGET,
        maxFacts: Math.max(24, options.targetCount * 5),
        existingPrompts: options.existingPrompts,
      });
      contextText = balanced.formattedContext;
    } else {
      const slideSummaries: string[] = [];
      for (const slide of payload.slides) {
        if (slide.kind === "answer_key") continue;
        const parts = [
          slide.title ? `Título: ${slide.title}` : "",
          slide.bodyText ? slide.bodyText : "",
          slide.bulletPoints?.length ? slide.bulletPoints.join("\n") : "",
        ]
          .filter(Boolean)
          .join("\n");
        if (!parts) continue;
        slideSummaries.push(`[Slide ${slide.index}]\n${parts}`);
      }
      contextText = slideSummaries.join("\n\n");
    }
  }

  if (!contextText) {
    return [];
  }

  const existingSection =
    options.existingPrompts && options.existingPrompts.length > 0
      ? `\nEvite repetir perguntas já extraídas:\n- ${options.existingPrompts.slice(0, 6).join("\n- ")}`
      : "";

  const style = options.questionStyle ?? "multiple_choice";
  const promptText = [
    `Analise os fatos/slides da aula "${payload.lesson.title}" abaixo e gere exatamente ${describeRequest(style, options.targetCount)} em português (Brasil) para um quiz interativo em sala de aula.`,
    trueFalseRule(style),
    `Distribua as perguntas entre diferentes seções/slides apresentados abaixo e informe "sourceSlideIndex" correspondente ao fato usado.`,
    existingSection,
    buildGradeInstructions(options.grade ?? null, style),
    `Responda APENAS com um JSON válido no formato:`,
    `{"title":"${payload.lesson.title}","questions":[${responseExamples(style, '"sourceSlideIndex":1,')}]}`,
    "",
    contextText,
  ]
    .filter(Boolean)
    .join("\n");

  const parsed = await callAiTextJson(promptText, {
    apiKey: options.apiKey,
    model: options.model,
    provider: options.provider,
    onProgress: options.onProgress,
  });

  const valid = selectByStyle(
    filterValidAiRawQuestions(parsed.questions, options.grade),
    style,
    options.targetCount,
    isRawTrueFalse,
  );

  return valid.map((q, idx) =>
    mapAiRawToGameQuestion(q, {
      grade: options.grade,
      id: `q_ai_doc_${idx + 1}`,
      sourceSlideIndex:
        typeof q.sourceSlideIndex === "number" && q.sourceSlideIndex >= 1
          ? Math.round(q.sourceSlideIndex)
          : (payload.slides[idx % payload.slides.length]?.index ?? 1),
      bnccFallback: payload.lesson.bnccCodes?.[0],
    }),
  );
}

interface RawAiQuestionShape {
  sourceSlideIndex?: number;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
  bnccCode?: string;
  type?: string;
  /** Right answer of a True/False statement. */
  answer?: boolean;
}

const STYLE_EXAMPLES = {
  multiple_choice:
    '"prompt":"Pergunta","options":["A","B","C","D"],"correctIndex":0,"explanation":"Breve explicação"',
  true_false:
    '"type":"true_false","prompt":"Afirmação","answer":false,"explanation":"Breve explicação"',
};

function responseExamples(style: QuestionStyle, prefix = ""): string {
  const kinds =
    style === "mixed"
      ? (["multiple_choice", "true_false"] as const)
      : ([style] as const);
  return kinds.map((kind) => `{${prefix}${STYLE_EXAMPLES[kind]}}`).join(",");
}

function describeRequest(style: QuestionStyle, count: number): string {
  if (style === "true_false") return `${count} perguntas de Verdadeiro ou Falso`;
  if (style === "multiple_choice") return `${count} perguntas de múltipla escolha`;
  const split = splitByStyle(style, count);
  return `${count} perguntas, sendo ${split.multipleChoice} de múltipla escolha e ${split.trueFalse} de Verdadeiro ou Falso,`;
}

function trueFalseRule(style: QuestionStyle): string {
  return style === "multiple_choice"
    ? ""
    : 'Cada Verdadeiro ou Falso tem "type":"true_false", em "prompt" uma afirmação (não uma pergunta) e em "answer" true ou false, sem "options". Misture afirmações verdadeiras e falsas.';
}

/** The answer of a True/False item, or null when it is not one. */
function readTrueFalseAnswer(q: RawAiQuestionShape): boolean | null {
  if (typeof q.answer === "boolean") return q.answer;
  if (q.type !== "true_false" || !Array.isArray(q.options)) return null;
  const options = q.options.map(String);
  const chosen = options[q.correctIndex ?? -1]?.trim().toLowerCase();
  if (!chosen || !isTrueFalseOptions(options)) return null;
  return ["verdadeiro", "true", "verdadero", "vrai", "v"].includes(chosen);
}

function isRawTrueFalse(q: RawAiQuestionShape): boolean {
  return readTrueFalseAnswer(q) !== null;
}

function isCustomStyle(style: QuestionStyle | undefined): boolean {
  return Boolean(style) && style !== "multiple_choice";
}

function styleNotAppliedMessage(): string {
  return getMessages(resolveInitialAppLocale()).errors.styleNotApplied;
}

function filterValidAiRawQuestions(
  questions: RawAiQuestionShape[] | undefined,
  grade?: GradeLevel | null,
): RawAiQuestionShape[] {
  return (questions ?? []).filter(
    (q) =>
      typeof q.prompt === "string" &&
      q.prompt.trim().length > 0 &&
      (isRawTrueFalse(q) ||
        (q.type !== "true_false" &&
          Array.isArray(q.options) &&
          (q.options.length === 4 || q.options.length === grade?.optionCount))),
  );
}

function mapAiRawToGameQuestion(
  q: RawAiQuestionShape,
  meta: {
    id: string;
    sourceSlideIndex?: number;
    bnccFallback?: string;
    timeLimitSeconds?: TimeLimitSeconds;
    points?: number;
    grade?: GradeLevel | null;
  },
): GameQuestion {
  const trueFalse = readTrueFalseAnswer(q);
  const rawCorrectIdx =
    typeof q.correctIndex === "number" &&
    q.correctIndex >= 0 &&
    q.correctIndex <= 3
      ? q.correctIndex
      : 0;
  const fitted =
    trueFalse === null
      ? fitOptionsToGrade(
          q.options!.slice(0, 4),
          rawCorrectIdx,
          meta.grade ?? null,
        )
      : {
          options: trueFalseOptions("pt-BR").map((o) => o.text),
          correctIndex: trueFalse ? 0 : 1,
        };
  const safeCorrectIdx = Math.min(fitted.correctIndex, fitted.options.length - 1);
  const resolvedBncc = (q.bnccCode?.trim() || meta.bnccFallback || "")
    .toUpperCase()
    .slice(0, 32);

  return GameQuestionSchema.parse({
    id: meta.id,
    ...(meta.sourceSlideIndex ? { sourceSlideIndex: meta.sourceSlideIndex } : {}),
    type: trueFalse === null ? "multiple_choice" : "true_false",
    prompt: q.prompt!.trim(),
    options: fitted.options.map((text, optIdx) => ({
      id: OPTION_IDS[optIdx]!,
      text: String(text).trim() || `Opção ${OPTION_IDS[optIdx]}`,
    })),
    correctOptionId: OPTION_IDS[safeCorrectIdx]!,
    ...(q.explanation?.trim()
      ? { explanation: q.explanation.trim().slice(0, 280) }
      : {}),
    ...(resolvedBncc ? { bnccCode: resolvedBncc } : {}),
    timeLimitSeconds: meta.timeLimitSeconds ?? meta.grade?.seconds ?? 30,
    points: meta.points ?? 1000,
    confidence: "needs_review",
  });
}

export async function regenerateSingleQuestionWithKeyClient(
  question: GameQuestion,
  lessonTitle: string,
  aiKey: ClientAiKey,
  options: { deckId?: string; grade?: string } = {},
): Promise<GameQuestion> {
  const grade = parseGradeLevel(options.grade);
  const retrievedFacts = options.deckId
    ? await queryDeckFactContext(
        options.deckId,
        `${question.prompt} ${question.explanation ?? ""}`,
        {
          apiKey:
            (aiKey.provider ?? "gemini") === "gemini" ? aiKey.apiKey : null,
          topK: 5,
          maxChars: 4_000,
        },
      ).catch(() => "")
    : "";

  const factsSection = retrievedFacts
    ? `\nFatos de referência do material original (use-os para manter total fidelidade):\n${retrievedFacts}`
    : "";

  const style = question.type;
  const promptText = [
    `Crie 1 questão INÉDITA ${style === "true_false" ? "de Verdadeiro ou Falso" : "de múltipla escolha"} em português (Brasil) para substituir a questão abaixo na aula "${lessonTitle}".`,
    `Mantenha o mesmo nível escolar e o mesmo conceito pedagógico${question.bnccCode ? ` (BNCC ${question.bnccCode})` : ""}, mas com enunciado${style === "true_false" ? " novo" : " e alternativas novos"}.`,
    trueFalseRule(style),
    `Questão atual (não copie): ${question.prompt}`,
    factsSection,
    buildGradeInstructions(grade, style),
    `Responda APENAS com um JSON válido:`,
    `{"title":"${lessonTitle}","questions":[${responseExamples(style)}]}`,
  ]
    .filter(Boolean)
    .join("\n");

  const parsed = await callAiTextJson(promptText, {
    apiKey: aiKey.apiKey,
    model: aiKey.model,
    provider: aiKey.provider,
  });

  const valid = filterValidAiRawQuestions(parsed.questions, grade).filter(
    (raw) => isRawTrueFalse(raw) === (style === "true_false"),
  );
  if (valid.length === 0) {
    throw new Error("A IA não retornou uma pergunta válida para substituir.");
  }

  return mapAiRawToGameQuestion(valid[0]!, {
    grade,
    id: question.id,
    sourceSlideIndex: question.sourceSlideIndex,
    bnccFallback: question.bnccCode,
    timeLimitSeconds: question.timeLimitSeconds,
    points: question.points,
  });
}

export async function generateReinforcementQuestionsWithKeyClient(
  attentionStats: readonly GameSessionQuestionStat[],
  lessonTitle: string,
  aiKey: ClientAiKey,
  options: { deckId?: string; grade?: string; subject?: string } = {},
): Promise<GameQuestion[]> {
  if (attentionStats.length === 0) {
    return [];
  }
  // A single missed question grows into a small game about the same concept.
  const singleMiss = attentionStats.length === 1;
  const grade = parseGradeLevel(options.grade);
  const desiredCount = singleMiss
    ? SINGLE_MISS_NEW_QUESTIONS
    : Math.min(10, attentionStats.length);
  const conceptLines = attentionStats
    .slice(0, desiredCount)
    .map(
      (stat, idx) =>
        `${idx + 1}. Conceito: "${stat.prompt}"${stat.bnccCode ? ` [BNCC: ${stat.bnccCode}]` : ""}${stat.explanation ? ` · Ponto-chave: ${stat.explanation}` : ""}`,
    )
    .join("\n");

  const retrievedFacts = options.deckId
    ? await queryDeckFactContext(
        options.deckId,
        attentionStats
          .slice(0, desiredCount)
          .map((s) => `${s.prompt} ${s.explanation ?? ""}`)
          .join(" "),
        {
          apiKey:
            (aiKey.provider ?? "gemini") === "gemini" ? aiKey.apiKey : null,
          topK: 8,
          maxChars: 6_000,
        },
      ).catch(() => "")
    : "";

  const factsSection = retrievedFacts
    ? `Fatos relevantes recuperados do arquivo original para embasar as questões de reforço:\n${retrievedFacts}`
    : "";

  const subject = options.subject?.trim();
  const task = singleMiss
    ? [
        `Os alunos erraram a questão abaixo da aula "${lessonTitle}"${subject ? ` (disciplina: ${subject})` : ""}.`,
        `Gere exatamente ${desiredCount} questões INÉDITAS de reforço sobre o MESMO conceito, de múltipla escolha, cada uma por um ângulo diferente: definição, aplicação em um exemplo, comparação e "por quê". Não repita a questão original. Escreva no mesmo idioma da questão original.`,
      ]
    : [
        `Os alunos tiveram dificuldade nas questões abaixo da aula "${lessonTitle}".`,
        `Gere exatamente ${desiredCount} questões INÉDITAS de reforço (1 para cada conceito abaixo), de múltipla escolha em português (Brasil), com linguagem clara para revisão em sala.`,
      ];

  const promptText = [
    ...task,
    conceptLines,
    factsSection,
    buildGradeInstructions(grade),
    `Responda APENAS com um JSON válido no formato:`,
    `{"title":"Reforço: ${lessonTitle}","questions":[{"prompt":"Pergunta","options":["A","B","C","D"],"correctIndex":0,"explanation":"Breve explicação","bnccCode":"EF06CI05"}]}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const parsed = await callAiTextJson(promptText, {
    apiKey: aiKey.apiKey,
    model: aiKey.model,
    provider: aiKey.provider,
  });

  const valid = filterValidAiRawQuestions(parsed.questions, grade);
  const questions = dropRepeatedQuestions(
    valid.map((raw, idx) =>
      mapAiRawToGameQuestion(
        // Same concept, so the new questions keep the missed one's BNCC code.
        singleMiss ? { ...raw, bnccCode: undefined } : raw,
        {
          id: `q_ref_ai_${idx + 1}`,
          bnccFallback: attentionStats[singleMiss ? 0 : idx]?.bnccCode,
          grade,
        },
      ),
    ),
    attentionStats.map((stat) => stat.prompt),
  ).slice(0, desiredCount);

  if (questions.length === 0) {
    throw new Error(
      "A IA não conseguiu gerar perguntas novas de reforço agora.",
    );
  }

  return questions;
}

export async function ingestSlideImagesWithKeyClient(
  images: Array<{ dataUrl: string }>,
  options: {
    apiKey: string;
    model: string;
    provider?: AiProviderId;
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
    grade?: string;
    questionStyle?: QuestionStyle;
  },
): Promise<ClientIngestResult> {
  if (options.provider === "nvidia_nim") {
    throw new Error(
      "O provedor NVIDIA NIM está configurado apenas para textos e documentos. Para ler imagens de slides com IA, ative uma chave Gemini em /admin.",
    );
  }
  const targetCount = clampAiTargetCount(options.targetCount ?? 6);
  const grade = parseGradeLevel(options.grade);
  const style = options.questionStyle ?? "multiple_choice";
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
      {
        text: [
          `Analise as ${images.length} imagens de slides abaixo e gere exatamente ${describeRequest(style, targetCount)} em português (Brasil) para um quiz interativo em sala de aula.`,
          trueFalseRule(style),
          ...(grade ? [buildGradeInstructions(grade, style)] : []),
          `Responda APENAS com um JSON válido no formato:`,
          `{"title":"Título da aula","questions":[${responseExamples(style)}]}`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];

  let imageCount = 0;
  for (const img of images) {
    const match = img.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match?.[1] || !match[2]) continue;
    imageCount += 1;
    parts.push({
      inlineData: {
        mimeType: match[1],
        data: match[2],
      },
    });
  }

  if (imageCount === 0) {
    throw new Error("Nenhuma imagem válida foi encontrada para processar.");
  }

  const parsed = await callGeminiGenerateContentJson(parts, {
    apiKey: options.apiKey,
    model: options.model,
  });

  const validQuestions = selectByStyle(
    filterValidAiRawQuestions(parsed.questions, grade),
    style,
    targetCount,
    isRawTrueFalse,
  );

  if (validQuestions.length === 0) {
    throw new Error("A IA não conseguiu extrair perguntas válidas das imagens.");
  }

  const slides: CanonicalSlide[] = validQuestions.map((q, idx) => {
    const trueFalse = readTrueFalseAnswer(q);
    const fitted =
      trueFalse === null
        ? fitOptionsToGrade(
            q.options!.slice(0, 4).map((o) => String(o).trim() || "Opção"),
            typeof q.correctIndex === "number" &&
              q.correctIndex >= 0 &&
              q.correctIndex <= 3
              ? q.correctIndex
              : 0,
            grade,
          )
        : {
            options: trueFalseOptions("pt-BR").map((o) => o.text),
            correctIndex: trueFalse ? 0 : 1,
          };
    return {
      index: idx + 1,
      kind: "quiz",
      title: `Questão ${idx + 1}`,
      bodyText: q.prompt!.trim(),
      structuredQuiz: {
        question: q.prompt!.trim(),
        options: fitted.options,
        correctIndex: fitted.correctIndex,
        ...(q.explanation?.trim()
          ? { explanation: q.explanation.trim().slice(0, 280) }
          : {}),
      },
    };
  });

  const payload: CanonicalLessonPayload = {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: `vision_${Date.now().toString(36)}`,
      title:
        options.titleOverride?.trim() ||
        parsed.title?.trim() ||
        "Slides capturados com IA",
      language: "pt-BR",
    },
    slides,
  };

  return ingestCanonicalPayloadClient(payload, {
    targetCount,
    titleOverride: options.titleOverride,
    source: options.source ?? "manual_import",
    returnUrl: options.returnUrl,
    grade: options.grade,
    gradeAdapted: true,
    questionStyle: options.questionStyle,
  });
}

export const DECK_TRANSLATION_SINGLE_CALL_LIMIT = 30;
export const DECK_TRANSLATION_BATCH_SIZE = 10;

export const DECK_TRANSLATION_LANGUAGES = [
  {
    code: "en",
    shortTag: "EN",
    promptLabel: "inglês (English)",
    labelPt: "Inglês",
    labelEn: "English",
  },
  {
    code: "es",
    shortTag: "ES",
    promptLabel: "espanhol (Español)",
    labelPt: "Espanhol",
    labelEn: "Spanish",
  },
  {
    code: "fr",
    shortTag: "FR",
    promptLabel: "francês (Français)",
    labelPt: "Francês",
    labelEn: "French",
  },
] as const;

export type DeckTranslationLanguageCode =
  (typeof DECK_TRANSLATION_LANGUAGES)[number]["code"];

export interface TranslateDeckProgress {
  completedQuestions: number;
  totalQuestions: number;
  currentBatch: number;
  totalBatches: number;
}

export interface TranslateDeckClientOptions {
  signal?: AbortSignal;
  onProgress?: (progress: TranslateDeckProgress) => void;
  onStatus?: (message: string) => void;
}

interface TranslatedDeckRawOption {
  id?: unknown;
  text?: unknown;
}

interface TranslatedDeckRawQuestion {
  id?: unknown;
  prompt?: unknown;
  options?: unknown;
  correctOptionId?: unknown;
  explanation?: unknown;
  targetAnswer?: unknown;
  targetSentence?: unknown;
}

interface TranslatedDeckRawResponse {
  title?: unknown;
  questions?: unknown;
}

export function resolveDeckTranslationLanguage(targetLanguage: string): {
  code: string;
  shortTag: string;
  promptLabel: string;
} {
  const normalized = targetLanguage.trim().toLowerCase();
  if (
    normalized === "en" ||
    normalized === "en-us" ||
    normalized === "inglês" ||
    normalized === "ingles" ||
    normalized === "english"
  ) {
    return {
      code: "en",
      shortTag: "EN",
      promptLabel: "inglês (English)",
    };
  }
  if (
    normalized === "es" ||
    normalized === "es-es" ||
    normalized === "espanhol" ||
    normalized === "español" ||
    normalized === "spanish"
  ) {
    return {
      code: "es",
      shortTag: "ES",
      promptLabel: "espanhol (Español)",
    };
  }
  if (
    normalized === "fr" ||
    normalized === "fr-fr" ||
    normalized === "francês" ||
    normalized === "frances" ||
    normalized === "français" ||
    normalized === "french"
  ) {
    return {
      code: "fr",
      shortTag: "FR",
      promptLabel: "francês (Français)",
    };
  }

  const clean = targetLanguage.trim() || "English";
  return {
    code: clean.toLowerCase().slice(0, 8),
    shortTag: clean.toUpperCase().slice(0, 6),
    promptLabel: clean,
  };
}

function buildTranslatedDeckMetadata(
  metadata: GameDeck["metadata"],
  targetCode: string,
): GameDeck["metadata"] {
  // The translation covers prompts and answers, so one language replaces both.
  const language = toContentLanguage(targetCode);
  return {
    ...(language ? { language } : {}),
    ...(metadata.subject !== undefined ? { subject: metadata.subject } : {}),
    ...(metadata.grade !== undefined ? { grade: metadata.grade } : {}),
    bnccCodes: [...metadata.bnccCodes],
    extractionMode: metadata.extractionMode,
  };
}

function pairTranslatedQuestionsWithBatch(
  batch: readonly GameQuestion[],
  rawQuestions: unknown[],
  batchIndex: number,
): Array<{ orig: GameQuestion; raw: TranslatedDeckRawQuestion }> {
  if (rawQuestions.length !== batch.length) {
    throw new Error(
      `A IA retornou ${rawQuestions.length} de ${batch.length} questões no lote ${batchIndex + 1}. Tente novamente.`,
    );
  }

  const entries = rawQuestions.map((item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? (item as TranslatedDeckRawQuestion)
      : ({} as TranslatedDeckRawQuestion),
  );

  const hasAnyId = entries.some(
    (entry) => typeof entry.id === "string" && entry.id.trim().length > 0,
  );
  if (!hasAnyId) {
    return batch.map((orig, idx) => ({ orig, raw: entries[idx]! }));
  }

  const byId = new Map<string, TranslatedDeckRawQuestion>();
  for (const entry of entries) {
    if (typeof entry.id !== "string" || !entry.id.trim()) {
      throw new Error(
        `A tradução retornou uma questão sem identificador no lote ${batchIndex + 1}. Tente novamente.`,
      );
    }
    const cleanId = entry.id.trim();
    if (byId.has(cleanId)) {
      throw new Error(
        `A tradução retornou identificador duplicado (${cleanId}) no lote ${batchIndex + 1}. Tente novamente.`,
      );
    }
    byId.set(cleanId, entry);
  }

  return batch.map((orig) => {
    const matched = byId.get(orig.id);
    if (!matched) {
      throw new Error(
        `A tradução omitiu ou alterou o identificador da questão ${orig.id}. Tente novamente.`,
      );
    }
    return { orig, raw: matched };
  });
}

function mergeTranslatedQuestionCandidate(
  orig: GameQuestion,
  raw: TranslatedDeckRawQuestion,
): unknown {
  let mappedOptions: unknown = raw.options;
  if (Array.isArray(raw.options)) {
    mappedOptions = raw.options.map((opt, optIdx) => {
      if (typeof opt === "string") {
        return {
          id: orig.options[optIdx]?.id,
          text: opt,
        };
      }
      if (opt && typeof opt === "object" && !Array.isArray(opt)) {
        const obj = opt as TranslatedDeckRawOption;
        return {
          id:
            typeof obj.id === "string" && obj.id.trim()
              ? obj.id.trim()
              : orig.options[optIdx]?.id,
          text: obj.text,
        };
      }
      return opt;
    });
  }

  const resolvedCorrectOptionId =
    raw.correctOptionId !== undefined ? raw.correctOptionId : orig.correctOptionId;

  const explanation =
    typeof raw.explanation === "string"
      ? raw.explanation.trim()
        ? raw.explanation.trim()
        : undefined
      : orig.explanation;

  const targetAnswer =
    orig.targetAnswer !== undefined
      ? typeof raw.targetAnswer === "string" && raw.targetAnswer.trim()
        ? raw.targetAnswer.trim()
        : orig.targetAnswer
      : undefined;

  const targetSentence =
    orig.targetSentence !== undefined
      ? typeof raw.targetSentence === "string" && raw.targetSentence.trim()
        ? raw.targetSentence.trim()
        : orig.targetSentence
      : undefined;

  return {
    id: orig.id,
    ...(orig.sourceSlideIndex !== undefined
      ? { sourceSlideIndex: orig.sourceSlideIndex }
      : {}),
    type: orig.type,
    prompt: raw.prompt,
    ...(orig.imageUrl !== undefined ? { imageUrl: orig.imageUrl } : {}),
    options: mappedOptions,
    correctOptionId: resolvedCorrectOptionId,
    ...(targetAnswer !== undefined ? { targetAnswer } : {}),
    ...(targetSentence !== undefined ? { targetSentence } : {}),
    ...(explanation !== undefined ? { explanation } : {}),
    ...(orig.bnccCode !== undefined ? { bnccCode: orig.bnccCode } : {}),
    timeLimitSeconds: orig.timeLimitSeconds,
    points: orig.points,
    confidence: orig.confidence,
  };
}

export function buildTranslatedDeckCopy(
  translatedDeck: GameDeck,
  targetLanguage: string,
): GameDeck {
  const lang = resolveDeckTranslationLanguage(targetLanguage);
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const tagSuffix = `(${lang.shortTag})`;
  const baseTitle = translatedDeck.title.trim();
  const titledWithTag = baseTitle.toUpperCase().endsWith(tagSuffix.toUpperCase())
    ? baseTitle
    : `${baseTitle} ${tagSuffix}`.slice(0, 180);

  return GameDeckSchema.parse({
    deckId: `deck_${suffix}`,
    lessonId: `lsn_${suffix}`,
    contentHash: `tr_${suffix}`,
    title: titledWithTag,
    metadata: buildTranslatedDeckMetadata(translatedDeck.metadata, lang.code),
    questions: translatedDeck.questions.map((q) => ({
      ...q,
      options: q.options.map((opt) => ({ ...opt })),
    })),
    createdAt: new Date().toISOString(),
    originalAuthor: translatedDeck.originalAuthor,
  });
}

/** Fixed pair of the target language, each option keeping its meaning. */
function translateTrueFalseOptions(
  orig: GameQuestion,
  languageCode: string,
): GameQuestion["options"] {
  if (!(languageCode in TRUE_FALSE_LABELS)) {
    return orig.options.map((o) => ({ ...o }));
  }
  const [yes, no] = TRUE_FALSE_LABELS[languageCode as TrueFalseLanguage];
  return orig.options.map((option) => ({
    id: option.id,
    text: ["verdadeiro", "true", "verdadero", "vrai", "v"].includes(
      option.text.trim().toLowerCase(),
    )
      ? yes
      : no,
  }));
}

export async function translateDeckClient(
  deck: GameDeck,
  targetLanguage: string,
  apiKey: string | ClientAiKey,
  options: TranslateDeckClientOptions = {},
): Promise<GameDeck> {
  throwIfAborted(options.signal);

  const resolvedKey: ClientAiKey =
    typeof apiKey === "string"
      ? {
          apiKey: apiKey.trim(),
          model: getDefaultModelForProvider("gemini"),
          provider: "gemini",
        }
      : {
          apiKey: apiKey.apiKey.trim(),
          model:
            apiKey.model?.trim() ||
            getDefaultModelForProvider(apiKey.provider ?? "gemini"),
          provider: apiKey.provider ?? "gemini",
        };

  if (!resolvedKey.apiKey) {
    throw new MissingAiKeyError(STATIC_VISION_GUIDANCE_MESSAGE);
  }

  const lang = resolveDeckTranslationLanguage(targetLanguage);
  const totalQuestions = deck.questions.length;
  const chunks: GameQuestion[][] = [];
  if (totalQuestions <= DECK_TRANSLATION_SINGLE_CALL_LIMIT) {
    chunks.push([...deck.questions]);
  } else {
    for (let i = 0; i < totalQuestions; i += DECK_TRANSLATION_BATCH_SIZE) {
      chunks.push(deck.questions.slice(i, i + DECK_TRANSLATION_BATCH_SIZE));
    }
  }

  options.onProgress?.({
    completedQuestions: 0,
    totalQuestions,
    currentBatch: 1,
    totalBatches: chunks.length,
  });

  let translatedTitle = deck.title;
  const translatedQuestions: GameQuestion[] = [];

  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
    throwIfAborted(options.signal);
    const batch = chunks[chunkIndex]!;
    const includeTitle = chunkIndex === 0;

    const serializedInput = {
      ...(includeTitle ? { title: deck.title } : {}),
      questions: batch.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        // True/False texts are fixed per language: the AI does not see them.
        ...(q.type === "true_false"
          ? {}
          : { options: q.options.map((opt) => ({ id: opt.id, text: opt.text })) }),
        correctOptionId: q.correctOptionId,
        ...(q.explanation ? { explanation: q.explanation } : {}),
        ...(q.targetAnswer ? { targetAnswer: q.targetAnswer } : {}),
        ...(q.targetSentence ? { targetSentence: q.targetSentence } : {}),
      })),
    };

    const promptText = [
      `Traduza o conteúdo educacional do baralho abaixo para o idioma ${lang.promptLabel}.`,
      `Regras obrigatórias:`,
      `1. Traduza APENAS ${includeTitle ? '"title", ' : ""}"prompt", "options[].text" e, quando presentes no item, "explanation", "targetAnswer" e "targetSentence".`,
      `2. Mantenha "id", "options[].id", "correctOptionId" e a ordem exata das questões e alternativas idênticos ao original. Não omita, mescle, reordene ou duplique nenhuma questão.`,
      `3. Responda APENAS com um JSON válido no mesmo formato da entrada.`,
      `Entrada JSON:`,
      JSON.stringify(serializedInput),
    ].join("\n");

    const parsed = await callAiTextJson<TranslatedDeckRawResponse>(promptText, {
      apiKey: resolvedKey.apiKey,
      model: resolvedKey.model,
      provider: resolvedKey.provider,
      signal: options.signal,
      onProgress: options.onStatus,
    });

    throwIfAborted(options.signal);

    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      GameDeckSchema.parse({
        deckId: deck.deckId,
        lessonId: deck.lessonId,
        contentHash: deck.contentHash,
        title: includeTitle && "title" in parsed ? parsed.title : deck.title,
        metadata: buildTranslatedDeckMetadata(deck.metadata, lang.code),
        questions: [],
        createdAt: deck.createdAt,
      });
    }

    const pairs = pairTranslatedQuestionsWithBatch(
      batch,
      parsed.questions as unknown[],
      chunkIndex,
    );

    if (includeTitle) {
      translatedTitle =
        "title" in parsed && parsed.title !== undefined
          ? String(parsed.title)
          : deck.title;
    }

    const chunkCandidates = pairs.map(({ orig, raw }) =>
      mergeTranslatedQuestionCandidate(
        orig,
        orig.type === "true_false"
          ? { ...raw, options: translateTrueFalseOptions(orig, lang.code) }
          : raw,
      ),
    );

    const validatedChunkDeck = GameDeckSchema.parse({
      deckId: deck.deckId,
      lessonId: deck.lessonId,
      contentHash: deck.contentHash,
      title: includeTitle && "title" in parsed ? parsed.title : translatedTitle,
      metadata: buildTranslatedDeckMetadata(deck.metadata, lang.code),
      questions: chunkCandidates,
      createdAt: deck.createdAt,
    });

    for (let idx = 0; idx < pairs.length; idx += 1) {
      const orig = pairs[idx]!.orig;
      const raw = pairs[idx]!.raw;
      const validatedQ = validatedChunkDeck.questions[idx]!;
      if (
        raw.correctOptionId !== undefined &&
        validatedQ.correctOptionId !== orig.correctOptionId
      ) {
        throw new Error(
          `A tradução alterou a alternativa correta da questão ${orig.id}. Tente novamente.`,
        );
      }
      if (validatedQ.options.length !== orig.options.length) {
        throw new Error(
          `A tradução alterou a quantidade de alternativas da questão ${orig.id}. Tente novamente.`,
        );
      }
      translatedQuestions.push(validatedQ);
    }

    options.onProgress?.({
      completedQuestions: translatedQuestions.length,
      totalQuestions,
      currentBatch: Math.min(chunkIndex + 1, chunks.length),
      totalBatches: chunks.length,
    });
  }

  return GameDeckSchema.parse({
    deckId: deck.deckId,
    lessonId: deck.lessonId,
    contentHash: deck.contentHash,
    title: translatedTitle,
    metadata: buildTranslatedDeckMetadata(deck.metadata, lang.code),
    questions: translatedQuestions,
    createdAt: deck.createdAt,
    originalAuthor: deck.originalAuthor,
  });
}

function countAnagramLetters(text: string): number {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

export interface ShortAnagramAnswerCandidate {
  id: string;
  currentText: string;
}

/** Keeps only non-empty, strictly shorter terms within the Anagram board limit. */
export function filterValidShortAnagramAnswers(
  originals: readonly ShortAnagramAnswerCandidate[],
  rawItems: unknown,
  maxChars: number = 28,
): Map<string, string> {
  const result = new Map<string, string>();
  if (!Array.isArray(rawItems)) return result;
  const origById = new Map(originals.map((item) => [item.id, item.currentText]));

  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { id?: unknown; shortAnswer?: unknown };
    if (typeof record.id !== "string" || typeof record.shortAnswer !== "string") {
      continue;
    }
    const origText = origById.get(record.id);
    if (origText === undefined) continue;
    const candidate = record.shortAnswer.trim().replace(/\s+/g, " ");
    const candidateLen = countAnagramLetters(candidate);
    const origLen = countAnagramLetters(origText);
    if (candidateLen < 2 || candidateLen > maxChars || candidateLen >= origLen) {
      continue;
    }
    result.set(record.id, candidate);
  }
  return result;
}

/** Asks AI for concise 1–2 word answers for long Anagram questions only. */
export async function shortenAnagramAnswersWithKeyClient(
  items: readonly { id: string; prompt: string; currentText: string }[],
  aiKey: ClientAiKey,
  options: { maxChars?: number } = {},
): Promise<Map<string, string>> {
  const maxChars = options.maxChars ?? 28;
  if (items.length === 0) return new Map();

  const promptText = [
    "Para cada pergunta abaixo, gere uma resposta CURTA (idealmente 1 a 2 palavras, no máximo 16 letras e nunca acima de " +
      `${maxChars} letras) para o jogo Anagrama.`,
    "Regras obrigatórias:",
    "1. Mantenha o MESMO idioma de cada pergunta e resposta.",
    "2. Use apenas o termo principal/conceito-chave que responde fielmente à pergunta (sem ponto final, sem artigos desnecessários e sem frases longas).",
    `3. Cada "shortAnswer" deve ter entre 2 e ${maxChars} letras e ser bem mais curta que "currentAnswer".`,
    "4. Mantenha exatamente os mesmos valores de \"id\".",
    "Itens:",
    JSON.stringify(
      items.map((item) => ({
        id: item.id,
        prompt: item.prompt,
        currentAnswer: item.currentText,
      })),
    ),
    'Responda APENAS com JSON válido no formato: {"items":[{"id":"...","shortAnswer":"..."}]}',
  ].join("\n");

  const parsed = await callAiTextJson<{ items?: unknown }>(promptText, {
    apiKey: aiKey.apiKey,
    model: aiKey.model,
    provider: aiKey.provider,
  });

  return filterValidShortAnagramAnswers(items, parsed.items, maxChars);
}
