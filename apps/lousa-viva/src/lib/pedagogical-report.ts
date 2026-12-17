import {
  GameSessionSummarySchema,
  type GameSessionPlayerRanking,
  type GameSessionQuestionStat,
  type GameSessionSummary,
  type GameSessionTeamRanking,
} from "@lousa-viva/contracts/schemas";

export const ATTENTION_THRESHOLD_PERCENT = 70;
export const ALL_MASTERED_MESSAGE =
  "Excelente domínio da turma em todas as questões!";

export interface AchievementBadge {
  id: string;
  label: string;
  description: string;
}

export interface ThermometerAnalysis {
  overallAccuracy: number;
  allAttentionQuestions: GameSessionQuestionStat[];
  attentionPoints: GameSessionQuestionStat[];
  isAllMastered: boolean;
  statusMessage: string;
  podium: GameSessionTeamRanking[];
  achievements: AchievementBadge[];
}

export function analyzeThermometer(
  summary: GameSessionSummary,
): ThermometerAnalysis {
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

  const allAttentionQuestions = summary.questionStats
    .filter((item) => item.accuracyPercent < ATTENTION_THRESHOLD_PERCENT)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

  const attentionPoints = allAttentionQuestions.slice(0, 2);
  const isAllMastered = attentionPoints.length === 0;
  const statusMessage = isAllMastered
    ? ALL_MASTERED_MESSAGE
    : "Pontos de Atenção identificados para revisão imediata.";

  const isCollective = summary.dynamic === "collective_challenge";
  const isQrLive = summary.mode === "qr_live";
  const podium = isCollective || isQrLive
    ? []
    : (summary.teamRankings ?? []).filter((ranking) => ranking.rank <= 3);

  const achievements: AchievementBadge[] = [];
  if (isAllMastered) {
    achievements.push({
      id: "mastery",
      label: "Domínio da Turma",
      description: "Todas as questões atingiram 70% ou mais de acerto.",
    });
  }
  if (isCollective && computedAccuracy >= 80) {
    achievements.push({
      id: "collective_goal",
      label: "Meta da Turma Batida",
      description: "A turma superou a meta cooperativa de 80% de acertos.",
    });
  }
  if (!isCollective && !isQrLive && (summary.teamRankings?.length ?? 0) >= 2) {
    const topScore = summary.teamRankings![0]?.score ?? 0;
    const secondScore = summary.teamRankings![1]?.score ?? 0;
    if (topScore > 0 && topScore === secondScore) {
      achievements.push({
        id: "shared_podium",
        label: "Empate no Topo",
        description: "Equipes dividiram o 1º lugar com pontuação idêntica.",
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
      label: "Vitória por Nocaute",
      description:
        "Uma equipe puxou a corda até cruzar a meta antes do fim do baralho.",
    });
  }
  achievements.push({
    id: "completed",
    label: "Revisão Concluída",
    description: `${summary.questionStats.length} questões trabalhadas em sala.`,
  });

  return {
    overallAccuracy: computedAccuracy,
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
export function buildSummaryCsv(summary: GameSessionSummary): string {
  const analysis = analyzeThermometer(summary);
  const rows: string[][] = [
    ["Resumo Pedagógico — AulaPlay"],
    ["Aula", summary.lessonTitle],
    ["Disciplina", summary.subject ?? "Não informada"],
    ["Série", summary.grade ?? "Não informada"],
    ["Data de Conclusão", summary.completedAt],
    [
      "Modo",
      summary.mode === "qr_live"
        ? "QR Code Ao Vivo"
        : summary.dynamic === "collective_challenge"
          ? "Turma Toda na Lousa"
          : summary.dynamic === "tug_of_war"
            ? "Cabo de Guerra na Lousa"
            : "Equipes na Lousa",
    ],
    ["Dinâmica", summary.dynamic],
    ["Taxa Geral de Acerto (%)", String(analysis.overallAccuracy)],
    [],
    [
      "Questão",
      "Enunciado",
      "Código BNCC",
      "Gabarito",
      "Total de Respostas",
      "Acertos",
      "Taxa de Acerto (%)",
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
      String(stat.accuracyPercent),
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
    })),
    ...(summary.teamRankings
      ? {
          teamRankings: summary.teamRankings.map((team) => ({
            rank: team.rank,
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
      sessions: Set<string>;
      questionCount: number;
      accuracySum: number;
      attentionCount: number;
    }
  >();

  for (const summary of summaries) {
    for (const stat of summary.questionStats) {
      const codes = stat.bnccCode
        ? [stat.bnccCode.trim().toUpperCase()]
        : summary.bnccCodes.map((c) => c.trim().toUpperCase());

      for (const code of codes) {
        if (!code) continue;
        const current = buckets.get(code) ?? {
          sessions: new Set<string>(),
          questionCount: 0,
          accuracySum: 0,
          attentionCount: 0,
        };
        current.sessions.add(summary.sessionId);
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

export function filterHistorySessions<
  T extends {
    title: string;
    session: { gameDeck: { metadata: { subject?: string; grade?: string; bnccCodes: string[] } } };
    summary: GameSessionSummary | null;
    status: string;
  },
>(entries: readonly T[], searchQuery: string): T[] {
  const finished = entries.filter(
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
