import type { CanonicalSlide } from "@lousa-viva/contracts";

const BNCC_CODE_PATTERN =
  /\b(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{2,3}\d{2,3}|EI\d{2}[A-Z]{2}\d{2})\b/i;

export function extractBnccCodeFromText(text: string): string | undefined {
  const match = text.match(BNCC_CODE_PATTERN);
  return match?.[1]?.toUpperCase();
}

export function resolveQuestionBnccCode(
  slide: CanonicalSlide,
  lessonBnccCodes?: string[],
): string | undefined {
  const slideText = [
    slide.title ?? "",
    slide.bodyText ?? "",
    ...(slide.bulletPoints ?? []),
  ].join(" ");

  const fromSlide = extractBnccCodeFromText(slideText);
  if (fromSlide) {
    return fromSlide;
  }

  const firstLessonCode = lessonBnccCodes?.[0]?.trim();
  return firstLessonCode ? firstLessonCode.toUpperCase() : undefined;
}
