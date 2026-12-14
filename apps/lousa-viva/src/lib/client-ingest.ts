"use client";

import {
  CanonicalLessonPayloadSchema,
  DEFAULT_SESSION_TTL_SECONDS,
  formatZodErrors,
  sanitizeCanonicalLessonPayload,
  type CanonicalLessonPayload,
  type CanonicalLessonSource,
  type CanonicalSlide,
  type GameDeck,
  type PublicGameSession,
} from "@lousa-viva/contracts";
import {
  buildLocalFallbackQuestions,
  clampAiTargetCount,
  computeContentHash,
  extractLayer1Structured,
  extractLayer2Heuristic,
  hasExtractablePedagogicalContent,
} from "@lousa-viva/quiz-extractor";
import { XMLParser } from "fast-xml-parser";
import JSZip from "jszip";
import { coerceFlexibleLessonInput } from "./mapStacyResponse";
import { hydrateMatchFromIngest } from "./match-storage";

export const STATIC_VISION_GUIDANCE_MESSAGE =
  "Nenhuma chave de IA Gemini ativa foi encontrada para sua conta. Peça ao administrador para cadastrar uma chave em /admin (aba Chaves de IA), ou exporte seus slides como .pptx, .pdf com texto selecionável, cole o texto/JSON da aula ou teste uma das Aulas Demo abaixo.";

const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_PPTX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_PPTX_SLIDES = 100;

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

export interface ClientIngestResult {
  sessionId: string;
  gameDeck: GameDeck;
  publicSession: PublicGameSession;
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

export async function ingestCanonicalPayloadClient(
  rawInput: unknown,
  options: {
    targetCount?: number;
    titleOverride?: string;
    source?: CanonicalLessonSource;
    returnUrl?: string;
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

  if (!hasExtractablePedagogicalContent(sanitized)) {
    throw new Error(
      "O material enviado não possui texto pedagógico suficiente para gerar perguntas no navegador.",
    );
  }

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
  const questions =
    combined.length > 0
      ? combined
      : buildLocalFallbackQuestions(sanitized, layer2.openQuestions, targetCount);

  if (questions.length === 0) {
    throw new Error(
      "Não foi possível extrair perguntas do material enviado. Tente incluir mais conteúdo textual ou questões.",
    );
  }

  const contentHash = computeContentHash(sanitized);
  const gameDeck: GameDeck = {
    deckId: `deck_${contentHash.slice(0, 12)}`,
    lessonId: sanitized.lesson.id,
    contentHash,
    title: sanitized.lesson.title,
    metadata: {
      subject: sanitized.lesson.subject,
      grade: sanitized.lesson.grade,
      bnccCodes: sanitized.lesson.bnccCodes ?? [],
      extractionMode: "deterministic",
    },
    questions,
    createdAt: new Date().toISOString(),
  };

  return ingestDeckClient(gameDeck, {
    source: options.source ?? sanitized.source,
    returnUrl: options.returnUrl,
  });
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

  const blocks = normalized
    .split(/\n\s*---+\s*\n|\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  const slides: CanonicalSlide[] = (blocks.length > 0 ? blocks : [normalized])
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
  } = {},
): Promise<ClientIngestResult> {
  const payload = buildPayloadFromPlainText(text, options.titleOverride);
  return ingestCanonicalPayloadClient(payload, {
    targetCount: options.targetCount,
    titleOverride: options.titleOverride,
    source: "manual_import",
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

  if (ext === "json") {
    const rawText = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error("O arquivo .json enviado não contém um JSON válido.");
    }
    return ingestCanonicalPayloadClient(parsed, {
      targetCount: options.targetCount,
      titleOverride: options.titleOverride,
      source: "manual_import",
    });
  }

  if (ext === "txt") {
    const rawText = await file.text();
    return ingestPlainTextClient(rawText, {
      targetCount: options.targetCount,
      titleOverride: defaultTitle,
    });
  }

  if (ext === "pptx") {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const payload = await parsePptxInBrowser(buffer, defaultTitle);
    return ingestCanonicalPayloadClient(payload, {
      targetCount: options.targetCount,
      titleOverride: options.titleOverride,
      source: "manual_import",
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
        source: "manual_import",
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

export async function ingestSlideImagesWithKeyClient(
  images: Array<{ dataUrl: string }>,
  options: {
    apiKey: string;
    model: string;
    targetCount?: number;
    titleOverride?: string;
  },
): Promise<ClientIngestResult> {
  const targetCount = clampAiTargetCount(options.targetCount ?? 6);
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: [
        `Analise as ${images.length} imagens de slides abaixo e gere exatamente ${targetCount} perguntas de múltipla escolha em português (Brasil) para um quiz interativo em sala de aula.`,
        `Responda APENAS com um JSON válido no formato:`,
        `{"title":"Título da aula","questions":[{"prompt":"Pergunta","options":["A","B","C","D"],"correctIndex":0,"explanation":"Breve explicação"}]}`,
      ].join("\n"),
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
    throw new Error("Nenhuma imagem válida foi encontrada para enviar ao Gemini.");
  }

  const isVertexExpressKey = options.apiKey.trim().startsWith("AQ.");
  const endpoint = isVertexExpressKey
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(options.model)}:generateContent?key=${encodeURIComponent(options.apiKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(options.model)}:generateContent?key=${encodeURIComponent(options.apiKey)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "O Gemini demorou mais de 30s para responder. Tente enviar menos imagens por vez.",
      );
    }
    throw new Error("Falha de conexão ao chamar a API do Gemini.");
  } finally {
    clearTimeout(timeoutId);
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
    throw new Error(
      `A API Gemini retornou erro (${res.status})${apiErrorDetail}. Verifique a chave e o modelo no painel Admin.`,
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

  let parsed: {
    title?: string;
    questions?: Array<{
      prompt?: string;
      options?: string[];
      correctIndex?: number;
      explanation?: string;
    }>;
  };
  try {
    parsed = JSON.parse(stripMarkdownJsonFence(textResponse)) as typeof parsed;
  } catch {
    throw new Error("A resposta da IA não veio em JSON válido. Tente novamente.");
  }

  const validQuestions = (parsed.questions ?? []).filter(
    (q) =>
      typeof q.prompt === "string" &&
      q.prompt.trim().length > 0 &&
      Array.isArray(q.options) &&
      q.options.length === 4,
  );

  if (validQuestions.length === 0) {
    throw new Error("A IA não conseguiu extrair perguntas válidas das imagens.");
  }

  const slides: CanonicalSlide[] = validQuestions.map((q, idx) => ({
    index: idx + 1,
    kind: "quiz",
    title: `Questão ${idx + 1}`,
    bodyText: q.prompt!.trim(),
    structuredQuiz: {
      question: q.prompt!.trim(),
      options: q.options!.slice(0, 4).map((o) => String(o).trim() || "Opção"),
      correctIndex:
        typeof q.correctIndex === "number" &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3
          ? q.correctIndex
          : 0,
      ...(q.explanation?.trim()
        ? { explanation: q.explanation.trim().slice(0, 280) }
        : {}),
    },
  }));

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
    source: "manual_import",
  });
}
