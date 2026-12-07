import type { CanonicalLessonPayload, CanonicalSlide, StructuredQuiz } from "./lesson.js";

const DANGEROUS_BLOCK_PATTERNS: readonly RegExp[] = [
  /<!--[\s\S]*?-->/gi,
  /<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi,
  /<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi,
  /<\s*iframe\b[^>]*>[\s\S]*?<\s*\/\s*iframe\s*>/gi,
  /<\s*object\b[^>]*>[\s\S]*?<\s*\/\s*object\s*>/gi,
  /<\s*embed\b[^>]*>[\s\S]*?<\s*\/\s*embed\s*>/gi,
  /<\s*svg\b[^>]*>[\s\S]*?<\s*\/\s*svg\s*>/gi,
];

const ADJACENT_TABLE_CELL_PATTERN = /<\s*\/\s*t[dh]\s*>\s*<\s*t[dh]\b[^>]*>/gi;
const BLOCK_BREAK_TAG_PATTERN =
  /<\s*br\s*\/?\s*>|<\s*\/\s*(?:p|div|li|tr|h[1-6]|blockquote|section|article)\s*>/gi;
const HTML_TAG_PATTERN = /<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^>]*)?(?:>|$)/g;
const EVENT_HANDLER_PATTERN = /\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_PROTOCOL_PATTERN = /\b(?:javascript|vbscript)\s*:|\bdata\s*:\s*text\/html\b/gi;

function decodeSafeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&ndash;|&#8211;/gi, "–")
    .replace(/&mdash;|&#8212;/gi, "—")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&amp;|&#38;/gi, "&");
}

/**
 * Strips executable HTML, scripts, inline event handlers, and dangerous URL protocols
 * while preserving plain text, HTML block line breaks, and Portuguese characters.
 */
export function sanitizeText(input: string): string {
  let current = input.replace(/\0/g, "");
  let previous = "";

  // Iterate until stable to defeat nested tag tricks such as "<<script>script>".
  while (current !== previous) {
    previous = current;
    for (const pattern of DANGEROUS_BLOCK_PATTERNS) {
      current = current.replace(pattern, " ");
    }
    current = current
      .replace(ADJACENT_TABLE_CELL_PATTERN, " - ")
      .replace(BLOCK_BREAK_TAG_PATTERN, "\n")
      .replace(HTML_TAG_PATTERN, " ")
      .replace(EVENT_HANDLER_PATTERN, " ")
      .replace(DANGEROUS_PROTOCOL_PATTERN, "");
  }

  return decodeSafeHtmlEntities(current)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function sanitizeOptionalText(input: string | undefined): string | undefined {
  if (input === undefined) {
    return undefined;
  }
  return sanitizeText(input);
}

function sanitizeStructuredQuiz(quiz: StructuredQuiz): StructuredQuiz {
  const sanitizedOptions = quiz.options.map((option) => sanitizeText(option));
  return {
    question: sanitizeText(quiz.question),
    options: sanitizedOptions,
    ...(quiz.correctIndex !== undefined ? { correctIndex: quiz.correctIndex } : {}),
    ...(quiz.explanation !== undefined
      ? { explanation: sanitizeText(quiz.explanation) }
      : {}),
  };
}

function sanitizeSlide(slide: CanonicalSlide): CanonicalSlide {
  return {
    ...slide,
    ...(slide.title !== undefined ? { title: sanitizeText(slide.title) } : {}),
    ...(slide.bodyText !== undefined ? { bodyText: sanitizeText(slide.bodyText) } : {}),
    ...(slide.bulletPoints !== undefined
      ? { bulletPoints: slide.bulletPoints.map((item) => sanitizeText(item)) }
      : {}),
    ...(slide.imageAlt !== undefined ? { imageAlt: sanitizeText(slide.imageAlt) } : {}),
    ...(slide.structuredQuiz !== undefined
      ? { structuredQuiz: sanitizeStructuredQuiz(slide.structuredQuiz) }
      : {}),
  };
}

/**
 * Returns a sanitized copy of a CanonicalLessonPayload ready for persistence or rendering.
 */
export function sanitizeCanonicalLessonPayload(
  payload: CanonicalLessonPayload,
): CanonicalLessonPayload {
  return {
    ...payload,
    lesson: {
      ...payload.lesson,
      title: sanitizeText(payload.lesson.title),
      ...(payload.lesson.subject !== undefined
        ? { subject: sanitizeText(payload.lesson.subject) }
        : {}),
      ...(payload.lesson.grade !== undefined
        ? { grade: sanitizeText(payload.lesson.grade) }
        : {}),
      ...(payload.lesson.authorName !== undefined
        ? { authorName: sanitizeText(payload.lesson.authorName) }
        : {}),
      ...(payload.lesson.bnccCodes !== undefined
        ? { bnccCodes: payload.lesson.bnccCodes.map((code) => sanitizeText(code)) }
        : {}),
    },
    slides: payload.slides.map((slide) => sanitizeSlide(slide)),
  };
}
