import type {
  LiveRoomPacingMode,
  LiveRoomPlayerFeedback,
  OptionId,
} from "@lousa-viva/contracts";
import { stripCycleQuestionSuffix } from "./crypto-hack";
import {
  computeLiveAnswerScore,
  createEmptyDistribution,
  type LiveRoomAnswerDoc,
  type LiveRoomDynamic,
  type LiveRoomHostQuestion,
  type LiveRoomPlayerDoc,
} from "./live-room-firestore";

/**
 * Player totals are always rebuilt from the answers, never added to the stored
 * value. Grading twice (page reload, overlapping updates) gives the same result.
 */
export interface LivePlayerTotals {
  score: number;
  correctCount: number;
  answeredCount: number;
  streak: number;
  totalResponseMs: number;
  lastFeedback: LiveRoomPlayerFeedback | null;
}

const EMPTY_TOTALS: LivePlayerTotals = {
  score: 0,
  correctCount: 0,
  answeredCount: 0,
  streak: 0,
  totalResponseMs: 0,
  lastFeedback: null,
};

export function groupAnswersByPlayer(
  answers: readonly LiveRoomAnswerDoc[],
): Map<string, LiveRoomAnswerDoc[]> {
  const grouped = new Map<string, LiveRoomAnswerDoc[]>();
  for (const ans of answers) {
    const list = grouped.get(ans.playerId);
    if (list) list.push(ans);
    else grouped.set(ans.playerId, [ans]);
  }
  return grouped;
}

function addAnswer(
  totals: LivePlayerTotals,
  answer: LiveRoomAnswerDoc,
  question: LiveRoomHostQuestion,
  dynamic: LiveRoomDynamic | undefined,
): LivePlayerTotals {
  const isCorrect = answer.optionId === question.correctOptionId;
  const streak = isCorrect ? totals.streak + 1 : 0;
  // Crypto Hack balances come from terminals and hacks, not from answers.
  const pointsEarned =
    dynamic === "crypto_hack"
      ? 0
      : computeLiveAnswerScore({
          isCorrect,
          basePoints: question.points,
          responseMs: answer.responseMs,
          timeLimitSeconds: question.timeLimitSeconds,
          nextStreak: streak,
          dynamic,
        });
  return {
    score: totals.score + pointsEarned,
    correctCount: totals.correctCount + (isCorrect ? 1 : 0),
    answeredCount: totals.answeredCount + 1,
    streak,
    totalResponseMs: totals.totalResponseMs + answer.responseMs,
    lastFeedback: {
      questionId: answer.questionId,
      isCorrect,
      pointsEarned,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
    },
  };
}

/**
 * Self-paced rooms: answers count in the order they were submitted.
 * Returns null when an answer has no known question (answer key rebuilt on another
 * device without the extra decks), because the totals would be incomplete.
 */
export function computeSelfPacedTotals(params: {
  answers: readonly LiveRoomAnswerDoc[];
  questionById: ReadonlyMap<string, LiveRoomHostQuestion>;
  dynamic?: LiveRoomDynamic;
}): LivePlayerTotals | null {
  const ordered = [...params.answers].sort(
    (a, b) =>
      a.submittedAtMs - b.submittedAtMs ||
      (a.answerId < b.answerId ? -1 : a.answerId > b.answerId ? 1 : 0),
  );
  let totals = EMPTY_TOTALS;
  for (const answer of ordered) {
    const question = params.questionById.get(
      stripCycleQuestionSuffix(answer.questionId),
    );
    if (!question) return null;
    totals = addAnswer(totals, answer, question, params.dynamic);
  }
  return totals;
}

/**
 * Teacher-paced rooms: goes through the revealed questions; a missing answer breaks the streak.
 * Returns null when an answer has no known question, as in self-paced rooms.
 */
export function computeLiveSyncTotals(params: {
  answers: readonly LiveRoomAnswerDoc[];
  revealedQuestions: readonly LiveRoomHostQuestion[];
  questionById: ReadonlyMap<string, LiveRoomHostQuestion>;
  dynamic?: LiveRoomDynamic;
}): LivePlayerTotals | null {
  if (params.answers.some((a) => !params.questionById.has(a.questionId))) {
    return null;
  }
  const byQuestion = new Map(params.answers.map((a) => [a.questionId, a]));
  let totals = EMPTY_TOTALS;
  for (const question of params.revealedQuestions) {
    const answer = byQuestion.get(question.id);
    totals = answer
      ? addAnswer(totals, answer, question, params.dynamic)
      : {
          ...totals,
          streak: 0,
          lastFeedback: {
            questionId: question.id,
            isCorrect: false,
            pointsEarned: 0,
            correctOptionId: question.correctOptionId,
            ...(question.explanation
              ? { explanation: question.explanation }
              : {}),
          },
        };
  }
  return totals;
}

export function playerMatchesTotals(
  player: LiveRoomPlayerDoc,
  totals: LivePlayerTotals,
  options: { ignoreScore?: boolean } = {},
): boolean {
  return (
    (options.ignoreScore || player.score === totals.score) &&
    player.correctCount === totals.correctCount &&
    player.answeredCount === totals.answeredCount &&
    player.streak === totals.streak &&
    player.totalResponseMs === totals.totalResponseMs &&
    player.lastFeedback?.questionId === totals.lastFeedback?.questionId &&
    player.lastFeedback?.isCorrect === totals.lastFeedback?.isCorrect &&
    player.lastFeedback?.pointsEarned === totals.lastFeedback?.pointsEarned
  );
}

export interface RegradedPlayer {
  /** The player with up-to-date totals. */
  player: LiveRoomPlayerDoc;
  /** Set only when the stored totals differ and must be saved. */
  totals: LivePlayerTotals | null;
}

/**
 * Rebuilds the totals of each player. With `answersComplete` false (connection
 * problem), a player whose answers are partly missing keeps the stored totals.
 */
export function regradePlayers(params: {
  players: readonly LiveRoomPlayerDoc[];
  answers: readonly LiveRoomAnswerDoc[];
  questions: readonly LiveRoomHostQuestion[];
  pacingMode: LiveRoomPacingMode;
  /** How many questions were already revealed (teacher-paced rooms). */
  revealedCount: number;
  dynamic?: LiveRoomDynamic;
  answersComplete: boolean;
}): RegradedPlayer[] {
  const { dynamic } = params;
  const questionById = new Map(params.questions.map((q) => [q.id, q]));
  const revealedQuestions = params.questions.slice(0, params.revealedCount);
  const byPlayer = groupAnswersByPlayer(params.answers);
  const isCrypto = dynamic === "crypto_hack";

  return params.players.map((player) => {
    const answers = byPlayer.get(player.playerId) ?? [];
    const totals =
      params.pacingMode === "self_paced"
        ? computeSelfPacedTotals({ answers, questionById, dynamic })
        : computeLiveSyncTotals({
            answers,
            revealedQuestions,
            questionById,
            dynamic,
          });
    if (
      !totals ||
      (!params.answersComplete && totals.answeredCount < player.answeredCount) ||
      playerMatchesTotals(player, totals, { ignoreScore: isCrypto })
    ) {
      return { player, totals: null };
    }
    return {
      player: {
        ...player,
        ...totals,
        score: isCrypto ? player.score : totals.score,
      },
      totals,
    };
  });
}

/** True only when there is at least one active player and all have answered `questionId`. */
export function hasAllActivePlayersAnswered(params: {
  activePlayers: readonly Pick<LiveRoomPlayerDoc, "playerId">[];
  answers: readonly Pick<LiveRoomAnswerDoc, "playerId" | "questionId">[];
  questionId: string;
}): boolean {
  if (params.activePlayers.length === 0) return false;
  const answeredIds = new Set<string>();
  for (const ans of params.answers) {
    if (ans.questionId === params.questionId) {
      answeredIds.add(ans.playerId);
    }
  }
  return params.activePlayers.every((player) => answeredIds.has(player.playerId));
}

export interface LiveQuestionProgress {
  distribution: Record<OptionId, number>;
  answeredCount: number;
}

/**
 * Computes in-memory option distribution and unique answered count for active
 * (non-kicked, non-left) players on a question without writing to `/liveRooms/{pin}`.
 */
export function computeLiveQuestionProgress(params: {
  players: readonly Pick<LiveRoomPlayerDoc, "playerId" | "kicked" | "left">[];
  answers: readonly Pick<LiveRoomAnswerDoc, "playerId" | "questionId" | "optionId">[];
  questionId: string | null | undefined;
}): LiveQuestionProgress {
  const distribution = createEmptyDistribution();
  if (!params.questionId) {
    return { distribution, answeredCount: 0 };
  }

  const activeIds = new Set<string>();
  for (const player of params.players) {
    if (!player.kicked && !player.left) {
      activeIds.add(player.playerId);
    }
  }

  const answeredPlayers = new Set<string>();
  for (const ans of params.answers) {
    if (
      ans.questionId === params.questionId &&
      activeIds.has(ans.playerId) &&
      !answeredPlayers.has(ans.playerId)
    ) {
      answeredPlayers.add(ans.playerId);
      if (ans.optionId in distribution) {
        distribution[ans.optionId] += 1;
      }
    }
  }

  return {
    distribution,
    answeredCount: answeredPlayers.size,
  };
}
