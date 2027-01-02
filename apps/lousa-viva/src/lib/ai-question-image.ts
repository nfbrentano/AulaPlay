import {
  DEFAULT_GEMINI_IMAGE_MODEL,
  DEFAULT_RASTER_OUTPUT_TOKENS,
  GEMINI_IMAGE_MODEL_OPTIONS,
  redactAiSecrets,
  stripMarkdownCodeFence,
  type AiProviderId,
  type GeminiImageModelId,
} from "./ai-providers";
import {
  buildAiUsageId,
  getCurrentUsageMonth,
  recordAiUsageWithRetry,
  type AiUsageScopeType,
} from "./ai-usage-firestore";
import {
  callServerAiProxy,
  isServerManagedAiKey,
} from "./ai-proxy-client";
import type { ClientAiKey } from "./client-ingest";

export const MAX_SVG_BYTES = 12 * 1024;
export const MAX_RASTER_WEBP_BYTES = 15 * 1024;
export const MAX_RASTER_WEBP_DATA_URL_CHARS = 20_500;
export const MAX_RASTER_MAX_WIDTH = 512;
export const MAX_RASTER_MAX_HEIGHT = 384;
export const MAX_RASTER_IMAGES_PER_DECK = 6;
export const MAX_DECK_JSON_CHARS = 145_000;
export const MAX_IMAGE_ALT_CHARS = 240;
export const MIN_IMAGE_ALT_CHARS = 10;
export const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_API_REVISION = "2026-05-20";

export type QuestionImageMode = "svg" | "raster";

export type AiImageErrorCode =
  | "free_tier_or_quota"
  | "access_denied"
  | "unsupported_provider"
  | "deck_raster_limit"
  | "deck_size_limit"
  | "invalid_svg"
  | "invalid_output"
  | "compression_failed"
  | "network";

export class AiImageGenerationError extends Error {
  readonly code: AiImageErrorCode;
  readonly status?: number;

  constructor(code: AiImageErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AiImageGenerationError";
    this.code = code;
    this.status = status;
  }
}

export interface RasterAccessResult {
  allowed: boolean;
  reason: "ok" | "school_disabled" | "general_key_disabled" | "unsupported_provider";
  model: GeminiImageModelId;
}

export function resolveRasterAccess(params: {
  provider?: AiProviderId;
  scopeType?: AiUsageScopeType;
  schoolAllowAiRasterImages?: boolean | null;
  schoolAiRasterModel?: GeminiImageModelId | string | null;
}): RasterAccessResult {
  const model: GeminiImageModelId = GEMINI_IMAGE_MODEL_OPTIONS.some(
    (opt) => opt.value === params.schoolAiRasterModel,
  )
    ? (params.schoolAiRasterModel as GeminiImageModelId)
    : DEFAULT_GEMINI_IMAGE_MODEL;

  if (params.provider === "nvidia_nim") {
    return { allowed: false, reason: "unsupported_provider", model };
  }
  if (params.scopeType === "teacher") {
    return { allowed: true, reason: "ok", model };
  }
  if (params.scopeType === "school") {
    return params.schoolAllowAiRasterImages === true
      ? { allowed: true, reason: "ok", model }
      : { allowed: false, reason: "school_disabled", model };
  }
  return { allowed: false, reason: "general_key_disabled", model };
}

export function isPaidTierOrQuotaError(
  status?: number,
  message?: string,
): boolean {
  if (status === 403 || status === 429) return true;
  if (!message) return false;
  return /free\s*tier|paid\s*tier|billing|quota|resource[_\s-]*exhausted|permission[_\s-]*denied|not\s+available|rate\s*limit/i.test(
    message,
  );
}

export function isRasterImageDataUrl(url?: string | null): boolean {
  if (!url) return false;
  return /^data:image\/(?:webp|png|jpeg|jpg);base64,/i.test(url.trim());
}

export function isSafeQuestionImageUrl(url?: string | null): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/svg+xml;")) return true;
  if (isRasterImageDataUrl(trimmed)) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  return /^https:\/\/[^/]+\.googleusercontent\.com\//.test(trimmed);
}

export interface DeckImageQuotaCandidate {
  id: string;
  imageUrl?: string;
  imageAlt?: string;
}

export function countEmbeddedRasterImages(
  questions: readonly DeckImageQuotaCandidate[],
  excludeQuestionId?: string,
): number {
  let count = 0;
  for (const q of questions) {
    if (excludeQuestionId && q.id === excludeQuestionId) continue;
    if (isRasterImageDataUrl(q.imageUrl)) count += 1;
  }
  return count;
}

export function estimateDeckJsonLengthWithImage(
  questions: readonly DeckImageQuotaCandidate[],
  targetQuestionId?: string,
  nextImageUrl?: string,
  nextImageAlt?: string,
): number {
  const projected = targetQuestionId
    ? questions.map((q) =>
        q.id === targetQuestionId
          ? {
              ...q,
              ...(nextImageUrl !== undefined ? { imageUrl: nextImageUrl } : {}),
              ...(nextImageAlt !== undefined ? { imageAlt: nextImageAlt } : {}),
            }
          : q,
      )
    : questions;
  return JSON.stringify(projected).length;
}

export interface RasterDeckQuotaCheck {
  allowed: boolean;
  reason?: "max_raster_count" | "deck_too_large";
  rasterCount: number;
  deckChars: number;
}

export function checkRasterDeckQuota(
  questions: readonly DeckImageQuotaCandidate[],
  targetQuestionId: string,
  nextImageUrl?: string,
  nextImageAlt?: string,
): RasterDeckQuotaCheck {
  const otherRasterCount = countEmbeddedRasterImages(questions, targetQuestionId);
  const deckChars = estimateDeckJsonLengthWithImage(
    questions,
    targetQuestionId,
    nextImageUrl,
    nextImageAlt,
  );
  if (otherRasterCount >= MAX_RASTER_IMAGES_PER_DECK) {
    return {
      allowed: false,
      reason: "max_raster_count",
      rasterCount: otherRasterCount,
      deckChars,
    };
  }
  // Reserve 20_500 chars headroom before network call when nextImageUrl isn't generated yet.
  const projectedChars =
    nextImageUrl !== undefined
      ? deckChars
      : deckChars + MAX_RASTER_WEBP_DATA_URL_CHARS + MAX_IMAGE_ALT_CHARS;
  if (projectedChars > MAX_DECK_JSON_CHARS) {
    return {
      allowed: false,
      reason: "deck_too_large",
      rasterCount: otherRasterCount,
      deckChars: projectedChars,
    };
  }
  return {
    allowed: true,
    rasterCount: otherRasterCount,
    deckChars: projectedChars,
  };
}

export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text).length;
  }
  return unescape(encodeURIComponent(text)).length;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return getUtf8ByteLength(dataUrl);
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  if (/;base64$/i.test(meta)) {
    const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
  }
  return getUtf8ByteLength(decodeURIComponent(payload));
}

export function normalizeImageAlt(
  raw: unknown,
  fallbackPrompt: string,
  language: "pt" | "en" = "pt",
): string {
  const cleaned =
    typeof raw === "string"
      ? raw.replace(/\s+/g, " ").replace(/[<>"`]/g, "").trim()
      : "";
  if (cleaned.length >= MIN_IMAGE_ALT_CHARS) {
    return cleaned.slice(0, MAX_IMAGE_ALT_CHARS).trim();
  }
  const promptSnippet = fallbackPrompt
    .replace(/\s+/g, " ")
    .replace(/[<>"`]/g, "")
    .trim()
    .slice(0, 140);
  const prefix =
    language === "en"
      ? "Visual aid for the question: "
      : "Apoio visual para a pergunta: ";
  const combined = promptSnippet
    ? `${prefix}${promptSnippet}`
    : language === "en"
      ? "Educational illustration for this question"
      : "Ilustração didática de apoio à pergunta";
  return combined.slice(0, MAX_IMAGE_ALT_CHARS).trim();
}

const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "pattern",
  "title",
  "desc",
  "marker",
]);

const ALLOWED_SVG_ATTRS = new Set([
  "xmlns",
  "viewbox",
  "width",
  "height",
  "preserveaspectratio",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "d",
  "points",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "transform",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "dx",
  "dy",
  "letter-spacing",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientunits",
  "gradienttransform",
  "clip-path",
  "clip-rule",
  "id",
  "refx",
  "refy",
  "markerwidth",
  "markerheight",
  "orient",
  "marker-start",
  "marker-mid",
  "marker-end",
  "role",
  "aria-hidden",
  "rx",
  "ry",
]);

const CANONICAL_SVG_ATTR_NAME: Record<string, string> = {
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  gradientunits: "gradientUnits",
  gradienttransform: "gradientTransform",
  refx: "refX",
  refy: "refY",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
};

const CANONICAL_SVG_TAG_NAME: Record<string, string> = {
  lineargradient: "linearGradient",
  radialgradient: "radialGradient",
  clippath: "clipPath",
};

const FORBIDDEN_VALUE_PATTERN =
  /(?:javascript:|vbscript:|data:|https?:|\/\/|expression\s*\(|@import|\\)/i;

const URL_REF_ATTRS = new Set([
  "fill",
  "stroke",
  "clip-path",
  "marker-start",
  "marker-mid",
  "marker-end",
]);

function isSafeSvgAttribute(name: string, value: string): boolean {
  const lower = name.toLowerCase();
  if (lower.startsWith("on")) return false;
  if (lower === "href" || lower === "xlink:href" || lower === "src") return false;
  if (!ALLOWED_SVG_ATTRS.has(lower)) return false;

  const trimmed = value.trim();
  if (FORBIDDEN_VALUE_PATTERN.test(trimmed)) return false;

  if (/url\s*\(/i.test(trimmed)) {
    if (!URL_REF_ATTRS.has(lower)) return false;
    if (!/^url\(\s*#[-a-zA-Z0-9_]+\s*\)$/.test(trimmed)) return false;
  }

  if (lower === "viewbox") {
    return /^-?\d+(?:\.\d+)?(?:\s+|,)-?\d+(?:\.\d+)?(?:\s+|,)\d+(?:\.\d+)?(?:\s+|,)\d+(?:\.\d+)?$/.test(
      trimmed,
    );
  }

  if (lower === "id") {
    return /^[-a-zA-Z0-9_]{1,64}$/.test(trimmed);
  }

  return trimmed.length <= 4000;
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXmlAttr(value: string): string {
  return escapeXmlText(value).replace(/"/g, "&quot;");
}

function serializeSanitizedElement(node: Element, isRoot: boolean): string | null {
  const lowerTag = node.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(lowerTag)) return null;

  const outTag = CANONICAL_SVG_TAG_NAME[lowerTag] ?? lowerTag;
  const attrs: string[] = [];
  let hasXmlns = false;
  let hasViewBox = false;

  for (const attr of Array.from(node.attributes)) {
    const lowerName = attr.name.toLowerCase();
    if (!isSafeSvgAttribute(lowerName, attr.value)) continue;
    const outName = CANONICAL_SVG_ATTR_NAME[lowerName] ?? lowerName;
    if (outName === "xmlns") hasXmlns = true;
    if (outName === "viewBox") hasViewBox = true;
    attrs.push(`${outName}="${escapeXmlAttr(attr.value.trim())}"`);
  }

  if (isRoot) {
    if (!hasXmlns) attrs.unshift('xmlns="http://www.w3.org/2000/svg"');
    if (!hasViewBox) attrs.push('viewBox="0 0 480 320"');
  }

  const childrenParts: string[] = [];
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 1) {
      const serialized = serializeSanitizedElement(child as Element, false);
      if (serialized) childrenParts.push(serialized);
    } else if (child.nodeType === 3) {
      const text = child.nodeValue ?? "";
      if (text.trim()) {
        childrenParts.push(escapeXmlText(text));
      }
    }
  }

  const attrString = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
  if (childrenParts.length === 0) {
    return `<${outTag}${attrString}/>`;
  }
  return `<${outTag}${attrString}>${childrenParts.join("")}</${outTag}>`;
}

export type SanitizeSvgResult =
  | { ok: true; svg: string; dataUrl: string; byteLength: number }
  | { ok: false; error: string };

export function sanitizeGeneratedSvg(rawSvg: string): SanitizeSvgResult {
  const cleaned = stripMarkdownCodeFence(rawSvg).trim();
  if (!cleaned) {
    return { ok: false, error: "SVG vazio." };
  }
  const svgStart = cleaned.search(/<svg\b/i);
  const svgEnd = cleaned.toLowerCase().lastIndexOf("</svg>");
  const candidate =
    svgStart >= 0 && svgEnd > svgStart
      ? cleaned.slice(svgStart, svgEnd + 6)
      : cleaned;

  if (typeof DOMParser === "undefined") {
    return { ok: false, error: "Analisador SVG indisponível neste ambiente." };
  }

  // Strip DTD/entities/PIs before XML parsing.
  const withoutDeclarations = candidate
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "");

  const parser = new DOMParser();
  const doc = parser.parseFromString(withoutDeclarations, "image/svg+xml");
  const parserError = doc.querySelector("parsererror");
  if (parserError) {
    return { ok: false, error: "O SVG gerado contém sintaxe XML inválida." };
  }
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== "svg") {
    return { ok: false, error: "O elemento raiz não é um <svg> válido." };
  }

  const sanitized = serializeSanitizedElement(root, true);
  if (!sanitized) {
    return { ok: false, error: "Não foi possível sanitizar o SVG gerado." };
  }
  const byteLength = getUtf8ByteLength(sanitized);
  if (byteLength > MAX_SVG_BYTES) {
    return {
      ok: false,
      error: `O diagrama SVG excedeu o limite de ${Math.round(MAX_SVG_BYTES / 1024)} KB.`,
    };
  }
  // Ensure there is at least one visual child inside <svg>.
  if (!/<(?:path|circle|ellipse|rect|line|polyline|polygon|text|g)\b/i.test(sanitized)) {
    return { ok: false, error: "O diagrama SVG não contém elementos gráficos." };
  }

  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(sanitized)}`;
  return { ok: true, svg: sanitized, dataUrl, byteLength };
}

export interface CompressRasterOptions {
  maxWidth?: number;
  maxHeight?: number;
  maxBytes?: number;
  maxDataUrlChars?: number;
  /** Optional injection for tests without a real canvas rasterizer. */
  renderWebpDataUrl?: (params: {
    sourceDataUrl: string;
    width: number;
    height: number;
    quality: number;
  }) => Promise<string> | string;
}

function fitDimensions(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxWidth, height: maxHeight };
  }
  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new AiImageGenerationError(
          "compression_failed",
          "Não foi possível decodificar a imagem para compressão.",
        ),
      );
    img.src = src;
  });
}

export async function compressRasterImageToWebp(
  sourceDataUrl: string,
  options: CompressRasterOptions = {},
): Promise<{ dataUrl: string; byteLength: number; width: number; height: number }> {
  const maxWidth = options.maxWidth ?? MAX_RASTER_MAX_WIDTH;
  const maxHeight = options.maxHeight ?? MAX_RASTER_MAX_HEIGHT;
  const maxBytes = options.maxBytes ?? MAX_RASTER_WEBP_BYTES;
  const maxDataUrlChars = options.maxDataUrlChars ?? MAX_RASTER_WEBP_DATA_URL_CHARS;

  const scales = [1, 0.8, 0.65, 0.5];
  const qualities = [0.78, 0.64, 0.5, 0.38, 0.28];

  if (options.renderWebpDataUrl) {
    for (const scale of scales) {
      const width = Math.max(64, Math.round(maxWidth * scale));
      const height = Math.max(48, Math.round(maxHeight * scale));
      for (const quality of qualities) {
        const candidate = await options.renderWebpDataUrl({
          sourceDataUrl,
          width,
          height,
          quality,
        });
        const byteLength = estimateDataUrlBytes(candidate);
        if (
          isRasterImageDataUrl(candidate) &&
          byteLength <= maxBytes &&
          candidate.length <= maxDataUrlChars
        ) {
          return { dataUrl: candidate, byteLength, width, height };
        }
      }
    }
    throw new AiImageGenerationError(
      "compression_failed",
      `Não foi possível comprimir a imagem abaixo de ${Math.round(maxBytes / 1024)} KB.`,
    );
  }

  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw new AiImageGenerationError(
      "compression_failed",
      "Compressão de imagem indisponível neste ambiente.",
    );
  }

  const img = await loadHtmlImage(sourceDataUrl);
  const naturalW = img.naturalWidth || img.width || maxWidth;
  const naturalH = img.naturalHeight || img.height || maxHeight;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new AiImageGenerationError(
      "compression_failed",
      "Não foi possível criar o canvas de compressão.",
    );
  }

  for (const scale of scales) {
    const fitted = fitDimensions(
      naturalW,
      naturalH,
      Math.max(120, Math.round(maxWidth * scale)),
      Math.max(90, Math.round(maxHeight * scale)),
    );
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    ctx.clearRect(0, 0, fitted.width, fitted.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, fitted.width, fitted.height);
    ctx.drawImage(img, 0, 0, fitted.width, fitted.height);

    for (const quality of qualities) {
      const candidate = canvas.toDataURL("image/webp", quality);
      if (!candidate.startsWith("data:image/webp;base64,")) {
        // Fallback to JPEG if browser lacks WebP canvas encoder.
        const jpegCandidate = canvas.toDataURL("image/jpeg", quality);
        const jpegBytes = estimateDataUrlBytes(jpegCandidate);
        if (jpegBytes <= maxBytes && jpegCandidate.length <= maxDataUrlChars) {
          return {
            dataUrl: jpegCandidate,
            byteLength: jpegBytes,
            width: fitted.width,
            height: fitted.height,
          };
        }
        continue;
      }
      const byteLength = estimateDataUrlBytes(candidate);
      if (byteLength <= maxBytes && candidate.length <= maxDataUrlChars) {
        return {
          dataUrl: candidate,
          byteLength,
          width: fitted.width,
          height: fitted.height,
        };
      }
    }
  }

  throw new AiImageGenerationError(
    "compression_failed",
    `Não foi possível comprimir a imagem abaixo de ${Math.round(maxBytes / 1024)} KB.`,
  );
}

export interface GeneratedQuestionImageResult {
  mode: QuestionImageMode;
  imageUrl: string;
  imageAlt: string;
  byteLength: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateQuestionImageInput {
  questionPrompt: string;
  hint?: string;
  grade?: string;
  lessonTitle?: string;
  language?: "pt" | "en";
  aiKey: ClientAiKey;
  teacherUid?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export interface GenerateQuestionRasterInput extends GenerateQuestionImageInput {
  schoolAllowAiRasterImages?: boolean | null;
  schoolAiRasterModel?: GeminiImageModelId | string | null;
  deckQuestions: readonly DeckImageQuotaCandidate[];
  targetQuestionId: string;
  compressOptions?: CompressRasterOptions;
}

function buildDiagramSvgPrompt(input: GenerateQuestionImageInput): string {
  const isEn = input.language === "en";
  const gradeLine = input.grade?.trim()
    ? `Target grade level: ${input.grade.trim()}.`
    : "Target audience: K-12 classroom.";
  const hintLine = input.hint?.trim()
    ? `Teacher visual hint: ${input.hint.trim()}.`
    : "No extra visual hint provided; create the clearest helpful diagram for the question.";
  const titleLine = input.lessonTitle?.trim()
    ? `Lesson topic: ${input.lessonTitle.trim()}.`
    : "";

  return [
    "You are a pedagogical vector illustrator creating a clean educational SVG diagram for a classroom quiz question.",
    "STRICT RULES:",
    "- Output ONLY valid JSON matching: {\"svg\": \"<svg ...>...</svg>\", \"imageAlt\": \"...\"}.",
    "- The SVG must have viewBox=\"0 0 480 320\", xmlns=\"http://www.w3.org/2000/svg\", light crisp background (#FFFFFF or #F8FAFC), readable high-contrast shapes, and stay concise (under 10 KB).",
    "- NEVER include <script>, <style>, <foreignObject>, <image>, <a>, event handlers (on*), external URLs, or animations.",
    "- Use only basic SVG primitives: svg, g, rect, circle, ellipse, line, polyline, polygon, path, text, tspan, defs, linearGradient, radialGradient, stop, marker, clipPath, title, desc.",
    "- NEVER write or highlight the correct answer or answer letter inside the diagram.",
    "- Keep all content strictly appropriate and safe for school students.",
    `- Write imageAlt in ${isEn ? "English" : "Brazilian Portuguese"} (10 to 240 chars), objectively describing what is shown without revealing the answer.`,
    titleLine,
    gradeLine,
    `Question prompt: ${input.questionPrompt.trim()}`,
    hintLine,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildRasterImagePrompt(input: GenerateQuestionImageInput): string {
  const gradeLine = input.grade?.trim()
    ? `Style calibrated for grade level: ${input.grade.trim()}.`
    : "Friendly, clear educational textbook illustration style.";
  const hintLine = input.hint?.trim()
    ? `Teacher visual description: ${input.hint.trim()}.`
    : "Illustrate the core concept clearly for students.";
  const titleLine = input.lessonTitle?.trim()
    ? `Lesson topic: ${input.lessonTitle.trim()}.`
    : "";

  return [
    "Create a clean, child-safe educational illustration for a classroom quiz question.",
    "Rules: No text, no letters, no numbers that reveal the answer, no watermarks, crisp simple shapes and clean light background so it remains legible when resized small.",
    titleLine,
    gradeLine,
    `Question context: ${input.questionPrompt.trim()}`,
    hintLine,
  ]
    .filter(Boolean)
    .join("\n");
}

function recordImageUsage(params: {
  aiKey: ClientAiKey;
  teacherUid?: string;
  usageType: "generate_diagram_svg" | "generate_image_raster";
  model: string;
  inputTokens: number;
  outputTokens: number;
}) {
  if (!params.teacherUid || isServerManagedAiKey(params.aiKey.apiKey)) return;
  void recordAiUsageWithRetry({
    usageId: buildAiUsageId(),
    month: getCurrentUsageMonth(),
    schoolId:
      params.aiKey.scopeType === "school" ? (params.aiKey.schoolId ?? null) : null,
    scopeType: params.aiKey.scopeType ?? "all_teachers",
    teacherUid: params.teacherUid,
    keyId: params.aiKey.keyId ?? "inline_key",
    provider: "gemini",
    model: params.model,
    usageType: params.usageType,
    inputTokens: Math.max(0, Math.round(params.inputTokens)),
    outputTokens: Math.max(0, Math.round(params.outputTokens)),
  });
}

async function parseErrorMessage(res: Response, apiKey: string): Promise<string> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    const parts = [body?.error?.status, body?.error?.message]
      .filter((part): part is string => Boolean(part && String(part).trim()))
      .join(": ");
    return redactAiSecrets(parts, apiKey);
  } catch {
    return "";
  }
}

export async function generateQuestionDiagramSvg(
  input: GenerateQuestionImageInput,
): Promise<GeneratedQuestionImageResult> {
  if (input.aiKey.provider === "nvidia_nim") {
    throw new AiImageGenerationError(
      "unsupported_provider",
      "A geração de diagramas SVG requer uma chave Gemini ativa.",
    );
  }

  const model = input.aiKey.model?.trim() || "gemini-3.5-flash-lite";
  let text = "";
  let promptTokens = 0;
  let outTokens = 0;
  let effectiveModel = model;

  if (isServerManagedAiKey(input.aiKey.apiKey)) {
    const proxyRes = await callServerAiProxy<{
      text?: string;
      error?: string;
      code?: string;
      model?: string;
      usage?: { inputTokens?: number; outputTokens?: number };
    }>(
      {
        action: "generate_content",
        usageType: "generate_diagram_svg",
        schoolId: input.aiKey.schoolId ?? undefined,
        parts: [{ text: buildDiagramSvgPrompt(input) }],
        temperature: 0.35,
      },
      { signal: input.signal, fetchImpl: input.fetchImpl },
    );

    if (!proxyRes.ok) {
      const detail = proxyRes.data?.error
        ? redactAiSecrets(String(proxyRes.data.error))
        : "";
      const code: AiImageErrorCode =
        proxyRes.data?.code === "quota_exceeded" ||
        isPaidTierOrQuotaError(proxyRes.status, detail)
          ? "free_tier_or_quota"
          : "network";
      throw new AiImageGenerationError(
        code,
        detail || `Não foi possível gerar o diagrama (${proxyRes.status}).`,
        proxyRes.status,
      );
    }

    text = String(proxyRes.data.text ?? "").trim();
    effectiveModel = proxyRes.data.model ?? model;
    promptTokens = Number(proxyRes.data.usage?.inputTokens ?? 0);
    outTokens = Number(proxyRes.data.usage?.outputTokens ?? 0);
  } else {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const doFetch = input.fetchImpl ?? fetch;

    let res: Response;
    try {
      res = await doFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": input.aiKey.apiKey.trim(),
        },
        signal: input.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: buildDiagramSvgPrompt(input) }],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.35,
          },
        }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      throw new AiImageGenerationError(
        "network",
        "Falha de conexão ao gerar o diagrama SVG com IA.",
      );
    }

    if (!res.ok) {
      const detail = await parseErrorMessage(res, input.aiKey.apiKey);
      const code: AiImageErrorCode = isPaidTierOrQuotaError(res.status, detail)
        ? "free_tier_or_quota"
        : "network";
      throw new AiImageGenerationError(
        code,
        detail
          ? `Não foi possível gerar o diagrama (${res.status}): ${detail}`
          : `Não foi possível gerar o diagrama (${res.status}).`,
        res.status,
      );
    }

    const rawJson = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    promptTokens = Number(rawJson.usageMetadata?.promptTokenCount ?? 0);
    const candTokens = Number(rawJson.usageMetadata?.candidatesTokenCount ?? 0);
    const thoughtsTokens = Number(rawJson.usageMetadata?.thoughtsTokenCount ?? 0);
    const totalTokens = Number(rawJson.usageMetadata?.totalTokenCount ?? 0);
    outTokens =
      candTokens > 0 || thoughtsTokens > 0
        ? candTokens + thoughtsTokens
        : totalTokens > promptTokens
          ? totalTokens - promptTokens
          : 0;

    recordImageUsage({
      aiKey: input.aiKey,
      teacherUid: input.teacherUid,
      usageType: "generate_diagram_svg",
      model,
      inputTokens: promptTokens,
      outputTokens: outTokens,
    });

    text = (rawJson.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("\n")
      .trim();
  }

  let parsed: { svg?: unknown; imageAlt?: unknown };
  try {
    parsed = JSON.parse(stripMarkdownCodeFence(text)) as {
      svg?: unknown;
      imageAlt?: unknown;
    };
  } catch {
    throw new AiImageGenerationError(
      "invalid_output",
      "A IA não retornou um JSON válido para o diagrama SVG.",
    );
  }

  if (typeof parsed.svg !== "string") {
    throw new AiImageGenerationError(
      "invalid_svg",
      "A IA não retornou um diagrama SVG válido.",
    );
  }

  const sanitized = sanitizeGeneratedSvg(parsed.svg);
  if (!sanitized.ok) {
    throw new AiImageGenerationError("invalid_svg", sanitized.error);
  }

  const imageAlt = normalizeImageAlt(
    parsed.imageAlt,
    input.hint?.trim() || input.questionPrompt,
    input.language ?? "pt",
  );

  return {
    mode: "svg",
    imageUrl: sanitized.dataUrl,
    imageAlt,
    byteLength: sanitized.byteLength,
    model: effectiveModel,
    inputTokens: Math.max(0, Math.round(promptTokens)),
    outputTokens: Math.max(0, Math.round(outTokens)),
  };
}

interface ExtractedRasterPayload {
  mimeType: string;
  base64Data: string;
  altText?: string;
  inputTokens: number;
  outputTokens: number;
}

function extractRasterPayload(rawJson: unknown): ExtractedRasterPayload | null {
  const obj = rawJson as {
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        mime_type?: string;
        data?: string;
        text?: string;
      }>;
    }>;
    outputs?: Array<{
      type?: string;
      mime_type?: string;
      data?: string;
      text?: string;
    }>;
    output_image?: { mime_type?: string; data?: string };
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
    usage?: {
      total_input_tokens?: number;
      input_tokens?: number;
      total_output_tokens?: number;
      output_tokens?: number;
    };
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  } | null;

  if (!obj) return null;

  let mimeType = "image/png";
  let base64Data = "";
  let altText: string | undefined;

  // Interactions API primary shape: steps[].content[]
  if (Array.isArray(obj.steps)) {
    for (const step of obj.steps) {
      if (!Array.isArray(step.content)) continue;
      for (const block of step.content) {
        if (block?.type === "image" && typeof block.data === "string" && block.data.trim()) {
          base64Data = block.data.trim();
          if (typeof block.mime_type === "string" && block.mime_type.trim()) {
            mimeType = block.mime_type.trim();
          }
        } else if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
          altText = block.text.trim();
        }
      }
    }
  }

  // Convenience / alternate shapes
  if (!base64Data && Array.isArray(obj.outputs)) {
    for (const block of obj.outputs) {
      if (block?.type === "image" && typeof block.data === "string" && block.data.trim()) {
        base64Data = block.data.trim();
        if (typeof block.mime_type === "string" && block.mime_type.trim()) {
          mimeType = block.mime_type.trim();
        }
      }
    }
  }
  if (!base64Data && obj.output_image?.data) {
    base64Data = obj.output_image.data.trim();
    if (obj.output_image.mime_type) mimeType = obj.output_image.mime_type.trim();
  }
  if (!base64Data && Array.isArray(obj.candidates)) {
    for (const cand of obj.candidates) {
      for (const part of cand.content?.parts ?? []) {
        if (part.inlineData?.data) {
          base64Data = part.inlineData.data.trim();
          if (part.inlineData.mimeType) mimeType = part.inlineData.mimeType.trim();
        } else if (part.text?.trim()) {
          altText = part.text.trim();
        }
      }
    }
  }

  if (!base64Data) return null;

  const rawIn =
    obj.usage?.total_input_tokens ??
    obj.usage?.input_tokens ??
    obj.usageMetadata?.promptTokenCount ??
    0;
  const rawOut =
    obj.usage?.total_output_tokens ??
    obj.usage?.output_tokens ??
    obj.usageMetadata?.candidatesTokenCount ??
    0;

  return {
    mimeType,
    base64Data,
    altText,
    inputTokens: Number.isFinite(Number(rawIn)) ? Math.max(0, Number(rawIn)) : 0,
    outputTokens:
      Number.isFinite(Number(rawOut)) && Number(rawOut) > 0
        ? Number(rawOut)
        : DEFAULT_RASTER_OUTPUT_TOKENS,
  };
}

export async function generateQuestionRasterImage(
  input: GenerateQuestionRasterInput,
): Promise<GeneratedQuestionImageResult> {
  const access = resolveRasterAccess({
    provider: input.aiKey.provider,
    scopeType: input.aiKey.scopeType,
    schoolAllowAiRasterImages: input.schoolAllowAiRasterImages,
    schoolAiRasterModel: input.schoolAiRasterModel,
  });

  if (!access.allowed) {
    if (access.reason === "unsupported_provider") {
      throw new AiImageGenerationError(
        "unsupported_provider",
        "A geração de ilustrações requer uma chave Gemini paga habilitada.",
      );
    }
    throw new AiImageGenerationError(
      "access_denied",
      access.reason === "school_disabled"
        ? "A escola não tem geração de ilustrações com IA habilitada. Use Diagrama didático (SVG)."
        : "A geração de ilustrações está desativada para a chave geral. Use uma chave pessoal paga ou Diagrama didático (SVG).",
    );
  }

  const quota = checkRasterDeckQuota(
    input.deckQuestions,
    input.targetQuestionId,
  );
  if (!quota.allowed) {
    throw new AiImageGenerationError(
      quota.reason === "max_raster_count" ? "deck_raster_limit" : "deck_size_limit",
      quota.reason === "max_raster_count"
        ? `Este baralho já atingiu o limite gratuito de ${MAX_RASTER_IMAGES_PER_DECK} imagens raster embutidas. Use Diagrama didático (SVG) ou substitua a imagem de outra questão.`
        : "Adicionar outra imagem raster ultrapassaria o limite de armazenamento gratuito (145 KB) do baralho. Use Diagrama didático (SVG).",
    );
  }

  const model = access.model;
  let rawJson: unknown;

  if (isServerManagedAiKey(input.aiKey.apiKey)) {
    const proxyRes = await callServerAiProxy<{
      rawResponse?: unknown;
      error?: string;
      code?: string;
    }>(
      {
        action: "generate_image_raster",
        usageType: "generate_image_raster",
        schoolId: input.aiKey.schoolId ?? undefined,
        input: buildRasterImagePrompt(input),
        aspectRatio: "4:3",
        imageSize: "1K",
      },
      { signal: input.signal, fetchImpl: input.fetchImpl },
    );

    if (!proxyRes.ok) {
      const detail = proxyRes.data?.error
        ? redactAiSecrets(String(proxyRes.data.error))
        : "";
      const code: AiImageErrorCode =
        proxyRes.status === 403 && proxyRes.data?.code === "access_denied"
          ? "access_denied"
          : proxyRes.data?.code === "quota_exceeded" ||
              isPaidTierOrQuotaError(proxyRes.status, detail)
            ? "free_tier_or_quota"
            : "network";
      throw new AiImageGenerationError(
        code,
        detail || `A chave atual não pôde gerar a ilustração (${proxyRes.status}).`,
        proxyRes.status,
      );
    }
    rawJson = proxyRes.data.rawResponse;
  } else {
    const doFetch = input.fetchImpl ?? fetch;

    let res: Response;
    try {
      res = await doFetch(GEMINI_INTERACTIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": input.aiKey.apiKey.trim(),
          "Api-Revision": GEMINI_API_REVISION,
        },
        signal: input.signal,
        body: JSON.stringify({
          model,
          input: buildRasterImagePrompt(input),
          response_format: {
            type: "image",
            aspect_ratio: "4:3",
            image_size: "1K",
          },
        }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      throw new AiImageGenerationError(
        "network",
        "Falha de conexão ao gerar a ilustração com IA.",
      );
    }

    if (!res.ok) {
      const detail = await parseErrorMessage(res, input.aiKey.apiKey);
      const code: AiImageErrorCode = isPaidTierOrQuotaError(res.status, detail)
        ? "free_tier_or_quota"
        : "network";
      throw new AiImageGenerationError(
        code,
        detail
          ? `A chave atual não pôde gerar a ilustração (${res.status}): ${detail}`
          : `A chave atual não pôde gerar a ilustração (${res.status}).`,
        res.status,
      );
    }

    rawJson = (await res.json()) as unknown;
  }

  const extracted = extractRasterPayload(rawJson);
  if (!extracted) {
    throw new AiImageGenerationError(
      "invalid_output",
      "A resposta da IA não trouxe uma imagem válida.",
    );
  }

  recordImageUsage({
    aiKey: input.aiKey,
    teacherUid: input.teacherUid,
    usageType: "generate_image_raster",
    model,
    inputTokens: extracted.inputTokens,
    outputTokens: extracted.outputTokens,
  });

  const sourceDataUrl = extracted.base64Data.startsWith("data:image/")
    ? extracted.base64Data
    : `data:${extracted.mimeType};base64,${extracted.base64Data}`;

  const compressed = await compressRasterImageToWebp(
    sourceDataUrl,
    input.compressOptions,
  );

  const imageAlt = normalizeImageAlt(
    input.hint?.trim() || extracted.altText,
    input.questionPrompt,
    input.language ?? "pt",
  );

  const finalQuota = checkRasterDeckQuota(
    input.deckQuestions,
    input.targetQuestionId,
    compressed.dataUrl,
    imageAlt,
  );
  if (!finalQuota.allowed) {
    throw new AiImageGenerationError(
      finalQuota.reason === "max_raster_count" ? "deck_raster_limit" : "deck_size_limit",
      "A imagem gerada ultrapassaria o limite de armazenamento gratuito (145 KB) do baralho. Use Diagrama didático (SVG).",
    );
  }

  return {
    mode: "raster",
    imageUrl: compressed.dataUrl,
    imageAlt,
    byteLength: compressed.byteLength,
    model,
    inputTokens: Math.round(extracted.inputTokens),
    outputTokens: Math.round(extracted.outputTokens),
  };
}
