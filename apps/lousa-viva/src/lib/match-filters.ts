import type { GameSessionSummary } from "@lousa-viva/contracts";
import { analyzeThermometer } from "./pedagogical-report";
import type { SavedTeacherSessionEntry } from "./teacher-firestore";

export const MAX_CLASS_GROUP_CHARS = 40;

/** Trims and limits the class name; "" means "no class". */
export function normalizeClassGroup(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_CLASS_GROUP_CHARS).trim();
}

export type MatchPeriod = "all" | "7d" | "30d" | "90d";

export interface MatchFilters {
  text: string;
  period: MatchPeriod;
  classGroup: string;
  /** Value returned by matchGameType; "" means any. */
  gameType: string;
  subject: string;
}

export const EMPTY_MATCH_FILTERS: MatchFilters = {
  text: "",
  period: "all",
  classGroup: "",
  gameType: "",
  subject: "",
};

export function hasActiveFilters(filters: MatchFilters): boolean {
  return Boolean(
    filters.text.trim() ||
      filters.period !== "all" ||
      filters.classGroup.trim() ||
      filters.gameType ||
      filters.subject.trim(),
  );
}

export function matchGameType(summary: GameSessionSummary | null): string {
  if (!summary) return "team_battle";
  const dynamic = summary.dynamic ?? "team_battle";
  if (summary.mode !== "qr_live") return dynamic;
  if (dynamic === "speed_quiz" || dynamic === "crypto_hack") return `qr_${dynamic}`;
  return "qr_classic";
}

/** Completion date: period filters use it, never the creation date. */
export function matchCompletedAt(entry: SavedTeacherSessionEntry): string {
  return entry.summary?.completedAt ?? entry.updatedAtIso;
}

const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const;

const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function filterMatches(
  entries: readonly SavedTeacherSessionEntry[],
  filters: MatchFilters,
  now: Date = new Date(),
): SavedTeacherSessionEntry[] {
  const text = fold(filters.text);
  const classGroup = fold(filters.classGroup);
  const subject = fold(filters.subject);
  const cutoff =
    filters.period === "all"
      ? null
      : now.getTime() - PERIOD_DAYS[filters.period] * 24 * 60 * 60 * 1000;

  return entries.filter((entry) => {
    const meta = entry.session.gameDeck.metadata;
    if (cutoff !== null && !(Date.parse(matchCompletedAt(entry)) >= cutoff)) return false;
    if (classGroup && fold(entry.classGroup ?? "") !== classGroup) return false;
    if (filters.gameType && matchGameType(entry.summary) !== filters.gameType) return false;
    if (subject && fold(meta.subject ?? "") !== subject) return false;
    if (!text) return true;
    return fold(
      [
        entry.title,
        meta.subject ?? "",
        meta.grade ?? "",
        entry.classGroup ?? "",
        ...meta.bnccCodes,
        ...(entry.summary?.questionStats.map((q) => q.bnccCode ?? "") ?? []),
      ].join(" "),
    ).includes(text);
  });
}

/** Quotes a CSV cell and neutralizes values a spreadsheet would run as a formula. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^\s*[=+\-@]|^[\t\r\n]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/** One line per match. Never includes student names or nicknames. */
export function buildMatchesCsv(
  entries: readonly SavedTeacherSessionEntry[],
  labels: {
    headers: readonly string[];
    gameType: (entry: SavedTeacherSessionEntry) => string;
    date: (iso: string) => string;
  },
): string {
  const rows = entries.map((entry) => {
    const meta = entry.session.gameDeck.metadata;
    const analysis = entry.summary ? analyzeThermometer(entry.summary) : null;
    return [
      labels.date(matchCompletedAt(entry)),
      entry.title,
      entry.classGroup ?? "",
      meta.subject ?? "",
      meta.grade ?? "",
      labels.gameType(entry),
      entry.summary?.mode === "qr_live"
        ? (entry.summary.playerRankings?.length ?? 0)
        : (entry.summary?.teamRankings?.length ?? 0),
      entry.summary?.questionStats.length ?? entry.session.gameDeck.questions.length,
      analysis?.hasAnswers ? `${analysis.overallAccuracy}%` : "",
    ];
  });
  // BOM so that spreadsheets read the accents as UTF-8.
  return (
    "\uFEFF" +
    [labels.headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  );
}
