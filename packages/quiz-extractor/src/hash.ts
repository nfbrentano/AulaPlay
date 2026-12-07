import { createHash } from "node:crypto";
import type { CanonicalLessonPayload } from "@lousa-viva/contracts";
import { EXTRACTOR_VERSION } from "./types.js";

const TRIVIAL_SLIDE_LABEL_PATTERN =
  /^(?:aula|slide|m[oó]dulo|cap[ií]tulo|tema|unidade)\s*\d*\s*$/i;

export function computeContentHash(payload: CanonicalLessonPayload): string {
  const normalized = {
    extractorVersion: EXTRACTOR_VERSION,
    lesson: {
      id: payload.lesson.id.trim(),
      title: payload.lesson.title.trim(),
      subject: payload.lesson.subject?.trim() ?? "",
      grade: payload.lesson.grade?.trim() ?? "",
      bnccCodes: (payload.lesson.bnccCodes ?? []).map((code) => code.trim().toUpperCase()),
    },
    slides: payload.slides.map((slide) => ({
      index: slide.index,
      kind: slide.kind ?? "unknown",
      title: slide.title?.trim() ?? "",
      bodyText: slide.bodyText?.trim() ?? "",
      bulletPoints: (slide.bulletPoints ?? []).map((item) => item.trim()),
      imageUrl: slide.imageUrl?.trim() ?? "",
      structuredQuiz: slide.structuredQuiz ?? null,
    })),
  };

  return createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

/**
 * Checks whether the lesson contains enough meaningful pedagogical text
 * (beyond trivial labels like "Aula 1") to support question extraction or generation.
 */
export function hasExtractablePedagogicalContent(
  payload: CanonicalLessonPayload,
): boolean {
  const segments: string[] = [];

  for (const slide of payload.slides) {
    const slideSegments = [
      slide.title ?? "",
      slide.bodyText ?? "",
      ...(slide.bulletPoints ?? []),
      slide.structuredQuiz?.question ?? "",
      ...(slide.structuredQuiz?.options ?? []),
    ]
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && !TRIVIAL_SLIDE_LABEL_PATTERN.test(part));

    if (slideSegments.length > 0) {
      segments.push(slideSegments.join(" "));
    }
  }

  if (segments.length === 0) {
    return false;
  }

  const combinedText = segments.join(" ").replace(/\s+/g, " ").trim();
  const words = combinedText.split(" ").filter((word) => word.length >= 2);
  return combinedText.length >= 35 && words.length >= 6;
}
