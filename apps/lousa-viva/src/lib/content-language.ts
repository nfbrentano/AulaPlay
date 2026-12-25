import {
  ContentLanguageSchema,
  type ContentLanguage,
} from "@lousa-viva/contracts/schemas";

export interface DeckLanguages {
  language?: ContentLanguage;
  optionsLanguage?: ContentLanguage;
}

/** Decks saved before the language existed are Portuguese. */
export const DEFAULT_CONTENT_LANGUAGE: ContentLanguage = "pt";

export function toContentLanguage(code: string): ContentLanguage | undefined {
  const parsed = ContentLanguageSchema.safeParse(code);
  return parsed.success ? parsed.data : undefined;
}

/** Only the two language fields, and only when set. */
export function pickDeckLanguages(source: DeckLanguages): DeckLanguages {
  return {
    ...(source.language ? { language: source.language } : {}),
    ...(source.optionsLanguage
      ? { optionsLanguage: source.optionsLanguage }
      : {}),
  };
}

/** A room can join several decks, so each question carries its own language. */
export function withDeckLanguages<T extends object>(
  questions: readonly T[],
  deck: DeckLanguages,
): Array<T & DeckLanguages> {
  const languages = pickDeckLanguages(deck);
  return questions.map((question) => ({ ...question, ...languages }));
}
