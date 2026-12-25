import type { ContentLanguage } from "@lousa-viva/contracts";

export interface SpeechSegment {
  text: string;
  language: ContentLanguage;
}

const BLANK_WORD: Record<ContentLanguage, string> = {
  pt: "lacuna",
  en: "blank",
  es: "espacio en blanco",
  fr: "espace à compléter",
};

// Emoji, stars, bullets and other marks a voice would describe aloud.
const DECORATIVE =
  /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}★☆●○■□▪▫▶►◆◇✓✔✗✘•]/gu;

/** Turns on-screen text into something a voice can read. */
export function prepareSpeechText(
  text: string,
  language: ContentLanguage,
): string {
  return text
    .replace(/_{2,}/g, ` ${BLANK_WORD[language]} `)
    .replace(DECORATIVE, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

function segment(
  text: string,
  language: ContentLanguage,
): SpeechSegment | null {
  const prepared = prepareSpeechText(text, language);
  return prepared ? { text: prepared, language } : null;
}

export function textSegments(
  parts: ReadonlyArray<string | null | undefined>,
  language: ContentLanguage,
): SpeechSegment[] {
  return parts.flatMap((part) => {
    const next = part ? segment(part, language) : null;
    return next ? [next] : [];
  });
}

export interface SpokenOption {
  id: string;
  text: string;
}

/** Prompt first, then each option with its letter before the text. */
export function questionSegments(params: {
  prompt: string;
  options: readonly SpokenOption[];
  eliminatedOptionIds?: readonly string[];
  language: ContentLanguage;
  optionsLanguage?: ContentLanguage;
}): SpeechSegment[] {
  const eliminated = params.eliminatedOptionIds ?? [];
  const optionsLanguage = params.optionsLanguage ?? params.language;
  return [
    ...textSegments([params.prompt], params.language),
    ...textSegments(
      params.options
        .filter((option) => !eliminated.includes(option.id))
        .map((option) => `${option.id}. ${option.text}`),
      optionsLanguage,
    ),
  ];
}
