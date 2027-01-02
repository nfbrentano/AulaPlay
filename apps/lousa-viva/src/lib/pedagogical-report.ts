import {
  GameSessionSummarySchema,
  type GameSessionPlayerRanking,
  type GameSessionQuestionStat,
  type GameSessionSummary,
  type GameSessionTeamRanking,
} from "@lousa-viva/contracts/schemas";

import {
  formatMessage,
  getMessages,
  type AppLocale,
} from "@/lib/i18n";

export const ATTENTION_THRESHOLD_PERCENT = 70;
export const ALL_MASTERED_MESSAGE =
  "Excelente domínio da turma em todas as perguntas!";

export interface AchievementBadge {
  id: string;
  label: string;
  description: string;
}

/** A question nobody answered says nothing about what the class knows. */
export function wasAnswered(stat: { totalAnswers: number }): boolean {
  return stat.totalAnswers > 0;
}

export interface ThermometerAnalysis {
  overallAccuracy: number;
  /** False when no question got an answer: there is no rate to show. */
  hasAnswers: boolean;
  /** True when every team or player ended with zero: there is no 1st place. */
  hasNoScores: boolean;
  allAttentionQuestions: GameSessionQuestionStat[];
  attentionPoints: GameSessionQuestionStat[];
  isAllMastered: boolean;
  statusMessage: string;
  podium: GameSessionTeamRanking[];
  achievements: AchievementBadge[];
}

export function analyzeThermometer(
  summary: GameSessionSummary,
  locale: AppLocale = "pt-BR",
): ThermometerAnalysis {
  const tr = getMessages(locale).report;
  const totalAnswersAll = summary.questionStats.reduce(
    (sum, item) => sum + item.totalAnswers,
    0,
  );
  const totalCorrectAll = summary.questionStats.reduce(
    (sum, item) => sum + item.correctAnswers,
    0,
  );

  const computedAccuracy =
    totalAnswersAll > 0
      ? Math.round((totalCorrectAll / totalAnswersAll) * 100)
      : Math.round(summary.overallAccuracy);

  const hasAnswers = summary.questionStats.some(wasAnswered);

  const allAttentionQuestions = summary.questionStats
    .filter(wasAnswered)
    .filter((item) => item.accuracyPercent < ATTENTION_THRESHOLD_PERCENT)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

  const attentionPoints = allAttentionQuestions.slice(0, 2);
  const isAllMastered = hasAnswers && attentionPoints.length === 0;
  const statusMessage = !hasAnswers
    ? tr.noAnswersMessage
    : isAllMastered
      ? tr.allMasteredMessage
      : tr.attentionIdentifiedMessage;

  const rankings =
    summary.mode === "qr_live" && !summary.teamRankings
      ? (summary.playerRankings ?? [])
      : (summary.teamRankings ?? []);
  // In tug of war the rope position can name a winner even with no points.
  const hasNoScores =
    rankings.length > 0 &&
    rankings.every((ranking) => ranking.score === 0) &&
    !(summary.tugOfWar && summary.tugOfWar.position !== 0);

  const isCollective = summary.dynamic === "collective_challenge";
  const isQrLive = summary.mode === "qr_live";
  // A QR Code room only has team rankings when it was played in teams.
  const podium = isCollective
    ? []
    : (summary.teamRankings ?? []).filter((ranking) => ranking.rank <= 3);

  const achievements: AchievementBadge[] = [];
  if (isAllMastered) {
    achievements.push({
      id: "mastery",
      label: tr.badgeMasteryLabel,
      description: tr.badgeMasteryDesc,
    });
  }
  if (isCollective && computedAccuracy >= 80) {
    achievements.push({
      id: "collective_goal",
      label: tr.badgeCollectiveLabel,
      description: tr.badgeCollectiveDesc,
    });
  }
  if (!isCollective && !isQrLive && (summary.teamRankings?.length ?? 0) >= 2) {
    const topScore = summary.teamRankings![0]?.score ?? 0;
    const secondScore = summary.teamRankings![1]?.score ?? 0;
    if (topScore > 0 && topScore === secondScore) {
      achievements.push({
        id: "shared_podium",
        label: tr.badgeSharedPodiumLabel,
        description: tr.badgeSharedPodiumDesc,
      });
    }
  }
  if (
    summary.dynamic === "tug_of_war" &&
    summary.tugOfWar &&
    Math.abs(summary.tugOfWar.position) >= summary.tugOfWar.targetPulls
  ) {
    achievements.push({
      id: "tug_knockout",
      label: tr.badgeTugKnockoutLabel,
      description: tr.badgeTugKnockoutDesc,
    });
  }
  if (
    summary.dynamic === "gameshow_quiz" &&
    (summary.gameshow?.bonusPointsAwarded ?? 0) > 0
  ) {
    achievements.push({
      id: "gameshow_bonus",
      label: tr.badgeGameshowBonusLabel,
      description: formatMessage(tr.badgeGameshowBonusDesc, {
        points: summary.gameshow!.bonusPointsAwarded,
      }),
    });
  }
  if (
    summary.dynamic === "gameshow_quiz" &&
    (summary.gameshow?.bonusRoundsCompleted ?? 0) > 0 &&
    (summary.gameshow?.bonusPointsAwarded ?? 0) === 0
  ) {
    achievements.push({
      id: "gameshow_stage",
      label: tr.badgeGameshowStageLabel,
      description: formatMessage(tr.badgeGameshowStageDesc, {
        rounds: summary.gameshow!.bonusRoundsCompleted,
      }),
    });
  }
  achievements.push({
    id: "completed",
    label: tr.badgeCompletedLabel,
    description: formatMessage(tr.badgeCompletedDesc, {
      count: summary.questionStats.length,
    }),
  });

  return {
    overallAccuracy: computedAccuracy,
    hasAnswers,
    hasNoScores,
    allAttentionQuestions,
    attentionPoints,
    isAllMastered,
    statusMessage,
    podium,
    achievements,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a UTF-8 BOM CSV summary strictly free of student PII.
 */
export function buildSummaryCsv(
  summary: GameSessionSummary,
  locale: AppLocale = "pt-BR",
): string {
  const tr = getMessages(locale).report;
  const analysis = analyzeThermometer(summary, locale);
  const rows: string[][] = [
    [tr.csvTitle],
    [tr.csvLesson, summary.lessonTitle],
    [tr.csvSubject, summary.subject ?? tr.csvNotInformed],
    [tr.csvGrade, summary.grade ?? tr.csvNotInformed],
    [tr.csvCompletedAt, summary.completedAt],
    [
      tr.csvMode,
      summary.mode === "qr_live"
        ? summary.dynamic === "speed_quiz"
          ? tr.modeQrSpeed
          : summary.dynamic === "crypto_hack"
            ? tr.modeQrCrypto
            : tr.modeQrClassic
        : summary.dynamic === "collective_challenge"
          ? tr.modeCollective
          : summary.dynamic === "tug_of_war"
            ? tr.modeTugOfWar
            : summary.dynamic === "memory_game"
              ? tr.modeMemory
              : summary.dynamic === "gameshow_quiz"
                ? tr.modeGameshow
                : summary.dynamic === "open_the_box"
                  ? tr.modeOpenBox
                  : summary.dynamic === "anagram"
                    ? tr.modeAnagram
                    : summary.dynamic === "speaking_cards"
                      ? tr.modeSpeaking
                      : summary.dynamic === "unjumble"
                        ? tr.modeUnjumble
                        : summary.dynamic === "flash_cards"
                          ? tr.modeFlashCards
                          : summary.dynamic === "spin_the_wheel"
                            ? tr.modeSpinWheel
                            : tr.modeTeams,
    ],
    [tr.csvDynamic, summary.dynamic],
    [
      tr.csvOverallAccuracy,
      analysis.hasAnswers ? String(analysis.overallAccuracy) : "",
    ],
    [],
    [
      tr.csvColQuestion,
      tr.csvColPrompt,
      tr.csvColBncc,
      tr.csvColAnswer,
      tr.csvColTotal,
      tr.csvColHits,
      tr.csvColAccuracy,
    ],
  ];

  summary.questionStats.forEach((stat, idx) => {
    rows.push([
      `Q${idx + 1}`,
      stat.prompt,
      stat.bnccCode ?? "-",
      stat.correctOptionId,
      String(stat.totalAnswers),
      String(stat.correctAnswers),
      wasAnswered(stat) ? String(stat.accuracyPercent) : "",
    ]);
  });

  const csvBody = rows
    .map((cells) => cells.map(escapeCsvCell).join(","))
    .join("\r\n");

  return `\uFEFF${csvBody}\r\n`;
}

export function sanitizeWebhookSummaryPayload(
  summary: GameSessionSummary,
): GameSessionSummary {
  return GameSessionSummarySchema.parse({
    sessionId: summary.sessionId,
    deckId: summary.deckId,
    lessonId: summary.lessonId,
    lessonTitle: summary.lessonTitle,
    ...(summary.subject ? { subject: summary.subject } : {}),
    ...(summary.grade ? { grade: summary.grade } : {}),
    bnccCodes: summary.bnccCodes,
    mode: summary.mode,
    dynamic: summary.dynamic,
    totalParticipants: summary.totalParticipants,
    overallAccuracy: summary.overallAccuracy,
    questionStats: summary.questionStats.map((stat) => ({
      questionId: stat.questionId,
      prompt: stat.prompt,
      correctOptionId: stat.correctOptionId,
      ...(stat.explanation ? { explanation: stat.explanation } : {}),
      ...(stat.bnccCode ? { bnccCode: stat.bnccCode } : {}),
      totalAnswers: stat.totalAnswers,
      correctAnswers: stat.correctAnswers,
      accuracyPercent: stat.accuracyPercent,
      ...(stat.optionCounts ? { optionCounts: stat.optionCounts } : {}),
    })),
    ...(summary.teamRankings
      ? {
          teamRankings: summary.teamRankings.map((team) => ({
            rank: team.rank,
            ...(team.teamId ? { teamId: team.teamId } : {}),
            teamName: team.teamName,
            score: team.score,
            correctCount: team.correctCount,
          })),
        }
      : {}),
    ...(summary.playerRankings
      ? {
          playerRankings: summary.playerRankings.map((player) => ({
            rank: player.rank,
            playerId: player.playerId,
            nickname: player.nickname,
            score: player.score,
            correctCount: player.correctCount,
            answeredCount: player.answeredCount,
            ...(player.teamId ? { teamId: player.teamId } : {}),
            ...(player.avgResponseMs !== undefined
              ? { avgResponseMs: player.avgResponseMs }
              : {}),
          })),
        }
      : {}),
    ...(summary.tugOfWar
      ? {
          tugOfWar: {
            position: summary.tugOfWar.position,
            targetPulls: summary.tugOfWar.targetPulls,
          },
        }
      : {}),
    ...(summary.gameshow
      ? {
          gameshow: {
            bonusPointsAwarded: summary.gameshow.bonusPointsAwarded,
            bonusRoundsCompleted: summary.gameshow.bonusRoundsCompleted,
          },
        }
      : {}),
    completedAt: summary.completedAt,
    durationSeconds: summary.durationSeconds,
  });
}

export interface BnccHistoryStat {
  bnccCode: string;
  sessionCount: number;
  questionCount: number;
  avgAccuracyPercent: number;
  attentionCount: number;
}

/**
 * Aggregates class performance across finished sessions by BNCC code (no PII).
 */
export function aggregateBnccHistorySummary(
  summaries: readonly GameSessionSummary[],
): BnccHistoryStat[] {
  const buckets = new Map<
    string,
    {
      // One per match: matches of the same lobby share `sessionId`.
      sessions: Set<GameSessionSummary>;
      questionCount: number;
      accuracySum: number;
      attentionCount: number;
    }
  >();

  for (const summary of summaries) {
    for (const stat of summary.questionStats.filter(wasAnswered)) {
      const codes = stat.bnccCode
        ? [stat.bnccCode.trim().toUpperCase()]
        : summary.bnccCodes.map((c) => c.trim().toUpperCase());

      for (const code of codes) {
        if (!code) continue;
        const current = buckets.get(code) ?? {
          sessions: new Set<GameSessionSummary>(),
          questionCount: 0,
          accuracySum: 0,
          attentionCount: 0,
        };
        current.sessions.add(summary);
        current.questionCount += 1;
        current.accuracySum += stat.accuracyPercent;
        if (stat.accuracyPercent < ATTENTION_THRESHOLD_PERCENT) {
          current.attentionCount += 1;
        }
        buckets.set(code, current);
      }
    }
  }

  return [...buckets.entries()]
    .map(([bnccCode, data]) => ({
      bnccCode,
      sessionCount: data.sessions.size,
      questionCount: data.questionCount,
      avgAccuracyPercent: Math.round(data.accuracySum / data.questionCount),
      attentionCount: data.attentionCount,
    }))
    .sort((a, b) => a.avgAccuracyPercent - b.avgAccuracyPercent);
}

export interface PlayerRankingInput {
  playerId: string;
  nickname: string;
  score: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
}

/**
 * Sorts room participants into a deterministic 1-indexed ranking list,
 * preserving tied ranks when score, correctCount and avgResponseMs match.
 */
export function buildPlayerRankings(
  players: readonly PlayerRankingInput[],
): GameSessionPlayerRanking[] {
  const enriched = players.map((p) => {
    const avgResponseMs =
      p.answeredCount > 0 ? Math.round(p.totalResponseMs / p.answeredCount) : 0;
    return { ...p, avgResponseMs };
  });

  enriched.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (a.answeredCount > 0 && b.answeredCount > 0) {
      if (a.avgResponseMs !== b.avgResponseMs) {
        return a.avgResponseMs - b.avgResponseMs;
      }
    } else if (b.answeredCount !== a.answeredCount) {
      return b.answeredCount - a.answeredCount;
    }
    return a.nickname.localeCompare(b.nickname, "pt-BR");
  });

  const rankings: GameSessionPlayerRanking[] = [];
  for (let i = 0; i < enriched.length; i += 1) {
    const current = enriched[i]!;
    const prev = i > 0 ? enriched[i - 1] : undefined;
    const isTie =
      prev &&
      prev.score === current.score &&
      prev.correctCount === current.correctCount &&
      prev.answeredCount === current.answeredCount &&
      prev.avgResponseMs === current.avgResponseMs;
    const rank = isTie ? rankings[i - 1]!.rank : i + 1;
    rankings.push({
      rank,
      playerId: current.playerId,
      nickname: current.nickname,
      score: current.score,
      correctCount: current.correctCount,
      answeredCount: current.answeredCount,
      avgResponseMs: current.avgResponseMs,
    });
  }
  return rankings;
}

export type BnccDashboardPeriod = "7d" | "30d" | "90d" | "all";

export const BNCC_SERIES_PALETTE = [
  "#4F46E5", // indigo
  "#0D9488", // teal
  "#D97706", // amber
  "#E11D48", // rose
  "#7C3AED", // violet
  "#0284C7", // sky
  "#16A34A", // emerald
  "#EA580C", // orange
] as const;

export interface BnccEvolutionSessionTick {
  sessionId: string;
  title: string;
  dateIso: string;
  dateLabel: string;
  timestampMs: number;
}

export interface BnccEvolutionPoint {
  sessionIndex: number;
  sessionId: string;
  sessionTitle: string;
  dateIso: string;
  dateLabel: string;
  accuracyPercent: number;
  questionCount: number;
}

export interface BnccEvolutionSeries {
  bnccCode: string;
  color: string;
  points: BnccEvolutionPoint[];
  avgAccuracyPercent: number;
  latestAccuracyPercent: number;
  deltaPercent: number;
}

export interface BnccEvolutionData {
  sessions: BnccEvolutionSessionTick[];
  series: BnccEvolutionSeries[];
}

function resolvePeriodDays(period: BnccDashboardPeriod): number | null {
  switch (period) {
    case "7d":
      return 7;
    case "30d":
      return 30;
    case "90d":
      return 90;
    case "all":
    default:
      return null;
  }
}

function formatShortDatePtBr(isoString: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return isoString.slice(0, 10);
  }
}

function resolveEntryTimestampMs(entry: {
  summary: GameSessionSummary | null;
  updatedAtIso?: string;
}): number {
  const iso = entry.summary?.completedAt ?? entry.updatedAtIso ?? "";
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Filters finished sessions within a lookback window (`7d`, `30d`, `90d`, `all`)
 * and returns them sorted chronologically ascending by completion date.
 */
export function filterSessionsByPeriod<
  T extends {
    status: string;
    summary: GameSessionSummary | null;
    updatedAtIso?: string;
  },
>(
  entries: readonly T[],
  period: BnccDashboardPeriod,
  now: Date = new Date(),
): T[] {
  const finished = entries.filter(
    (item) =>
      (item.status === "finished" || item.summary !== null) &&
      item.summary !== null,
  );

  const days = resolvePeriodDays(period);
  const cutoffMs =
    days !== null ? now.getTime() - days * 24 * 60 * 60 * 1000 : null;

  const filtered =
    cutoffMs === null
      ? finished
      : finished.filter((entry) => resolveEntryTimestampMs(entry) >= cutoffMs);

  return [...filtered].sort(
    (a, b) => resolveEntryTimestampMs(a) - resolveEntryTimestampMs(b),
  );
}

/**
 * Builds chronological per-session accuracy series grouped by BNCC code
 * for the inline SVG progress chart.
 */
export function buildBnccEvolutionSeries<
  T extends {
    sessionId: string;
    title: string;
    status: string;
    summary: GameSessionSummary | null;
    updatedAtIso?: string;
  },
>(entries: readonly T[]): BnccEvolutionData {
  const chronological = [...entries]
    .filter(
      (item): item is T & { summary: GameSessionSummary } =>
        (item.status === "finished" || item.summary !== null) &&
        item.summary !== null,
    )
    .sort((a, b) => resolveEntryTimestampMs(a) - resolveEntryTimestampMs(b));

  const sessionTicks: BnccEvolutionSessionTick[] = [];
  const pointsByCode = new Map<string, BnccEvolutionPoint[]>();

  for (const entry of chronological) {
    const summary = entry.summary;
    const dateIso = summary.completedAt || entry.updatedAtIso || "";
    const timestampMs = resolveEntryTimestampMs(entry);

    const perCodeInSession = new Map<
      string,
      { accuracySum: number; questionCount: number }
    >();

    for (const stat of summary.questionStats.filter(wasAnswered)) {
      const codes = stat.bnccCode
        ? [stat.bnccCode.trim().toUpperCase()]
        : summary.bnccCodes.map((c) => c.trim().toUpperCase());

      for (const code of codes) {
        if (!code) continue;
        const current = perCodeInSession.get(code) ?? {
          accuracySum: 0,
          questionCount: 0,
        };
        current.accuracySum += stat.accuracyPercent;
        current.questionCount += 1;
        perCodeInSession.set(code, current);
      }
    }

    if (perCodeInSession.size === 0) {
      continue;
    }

    const sessionIndex = sessionTicks.length;
    const dateLabel = formatShortDatePtBr(dateIso);
    sessionTicks.push({
      sessionId: entry.sessionId,
      title: entry.title || summary.lessonTitle,
      dateIso,
      dateLabel,
      timestampMs,
    });

    for (const [code, bucket] of perCodeInSession.entries()) {
      const list = pointsByCode.get(code) ?? [];
      list.push({
        sessionIndex,
        sessionId: entry.sessionId,
        sessionTitle: entry.title || summary.lessonTitle,
        dateIso,
        dateLabel,
        accuracyPercent: Math.round(bucket.accuracySum / bucket.questionCount),
        questionCount: bucket.questionCount,
      });
      pointsByCode.set(code, list);
    }
  }

  const orderedEntries = [...pointsByCode.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], "pt-BR"),
  );

  const series: BnccEvolutionSeries[] = orderedEntries.map(
    ([bnccCode, points], idx) => {
      const totalQuestions = points.reduce(
        (sum, p) => sum + p.questionCount,
        0,
      );
      const weightedSum = points.reduce(
        (sum, p) => sum + p.accuracyPercent * p.questionCount,
        0,
      );
      const avgAccuracyPercent =
        totalQuestions > 0 ? Math.round(weightedSum / totalQuestions) : 0;
      const firstAccuracy = points[0]?.accuracyPercent ?? 0;
      const latestAccuracy = points[points.length - 1]?.accuracyPercent ?? 0;

      return {
        bnccCode,
        color: BNCC_SERIES_PALETTE[idx % BNCC_SERIES_PALETTE.length]!,
        points,
        avgAccuracyPercent,
        latestAccuracyPercent: latestAccuracy,
        deltaPercent: latestAccuracy - firstAccuracy,
      };
    },
  );

  return {
    sessions: sessionTicks,
    series,
  };
}

export function filterHistorySessions<
  T extends {
    title: string;
    session: { gameDeck: { metadata: { subject?: string; grade?: string; bnccCodes: string[] } } };
    summary: GameSessionSummary | null;
    status: string;
    updatedAtIso?: string;
  },
>(
  entries: readonly T[],
  searchQuery: string,
  options?: { period?: BnccDashboardPeriod; now?: Date },
): T[] {
  const finished = options?.period
    ? filterSessionsByPeriod(entries, options.period, options.now)
    : entries.filter(
        (item) => item.status === "finished" || item.summary !== null,
      );
  const needle = searchQuery.trim().toLowerCase();
  if (!needle) {
    return finished;
  }

  return finished.filter((item) => {
    const meta = item.session.gameDeck.metadata;
    const haystack = [
      item.title,
      meta.subject ?? "",
      meta.grade ?? "",
      ...(meta.bnccCodes ?? []),
      ...(item.summary?.questionStats.map((q) => q.bnccCode ?? "") ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}
