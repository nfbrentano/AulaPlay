import { parseGradeLevel } from "./grade-levels";
import { normalizeForSearch } from "./schools-firestore";

export interface LibraryFilters {
  title: string;
  subject: string;
  /** GradeLevel id, such as "ef7". */
  gradeId: string;
  bncc: string;
}

export const NO_FILTERS: LibraryFilters = { title: "", subject: "", gradeId: "", bncc: "" };

export const hasFilters = (filters: LibraryFilters) =>
  Object.values(filters).some((value) => value.trim() !== "");

const contains = (value: string | null, wanted: string) =>
  normalizeForSearch(value ?? "").includes(normalizeForSearch(wanted));

/** Every filter that is filled in must match. */
export function matchesFilters(
  card: { title: string; subject: string | null; grade: string | null; bnccCodes: string[] },
  filters: LibraryFilters,
): boolean {
  return (
    contains(card.title, filters.title) &&
    contains(card.subject, filters.subject) &&
    (!filters.gradeId || parseGradeLevel(card.grade)?.id === filters.gradeId) &&
    (!filters.bncc.trim() || card.bnccCodes.some((code) => contains(code, filters.bncc.trim())))
  );
}
