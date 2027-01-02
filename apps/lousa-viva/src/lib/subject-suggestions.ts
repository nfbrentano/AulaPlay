export const SUBJECT_SUGGESTIONS_PT: readonly string[] = [
  "Língua Portuguesa",
  "Matemática",
  "Ciências",
  "Biologia",
  "Física",
  "Química",
  "História",
  "Geografia",
  "Língua Inglesa",
  "Língua Espanhola",
  "Arte",
  "Educação Física",
  "Filosofia",
  "Sociologia",
];

export const SUBJECT_SUGGESTIONS_EN: readonly string[] = [
  "Portuguese",
  "Mathematics",
  "Science",
  "Biology",
  "Physics",
  "Chemistry",
  "History",
  "Geography",
  "English",
  "Spanish",
  "Art",
  "Physical Education",
  "Philosophy",
  "Sociology",
];

export function getSubjectSuggestions(locale: string): readonly string[] {
  return locale.toLowerCase().startsWith("en")
    ? SUBJECT_SUGGESTIONS_EN
    : SUBJECT_SUGGESTIONS_PT;
}

export interface SearchableDeckLike {
  title: string;
  subject?: string | null;
  grade?: string | null;
}

/** Accent-insensitive filter matching title, subject or grade. */
export function filterSavedDecks<T extends SearchableDeckLike>(
  decks: readonly T[],
  rawQuery: string,
): T[] {
  const normalizedQuery = rawQuery
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (!normalizedQuery) return [...decks];
  return decks.filter((deck) => {
    const haystack = `${deck.title} ${deck.subject ?? ""} ${deck.grade ?? ""}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
