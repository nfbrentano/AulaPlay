import {
  GameSessionSummarySchema,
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
  const podium = isCollective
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
  if (!isCollective && (summary.teamRankings?.length ?? 0) >= 2) {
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
    completedAt: summary.completedAt,
    durationSeconds: summary.durationSeconds,
  });
}
