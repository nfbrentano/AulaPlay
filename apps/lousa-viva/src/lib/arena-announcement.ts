import {
  getFlashCardsState,
  type EditableDeckQuestion,
  type MatchState,
} from "@/lib/game-engine";
import { formatMessage, type MessagesDictionary } from "@/lib/i18n";

function correctAnswerText(question: EditableDeckQuestion): string {
  const option = question.options.find(
    (o) => o.id === question.correctOptionId,
  );
  return option ? `${option.id}, ${option.text}` : question.correctOptionId;
}

/** What a screen reader hears when the arena changes; "" says nothing. */
export function getArenaAnnouncement(
  state: MatchState,
  view: {
    question: EditableDeckQuestion;
    totalQuestions: number;
    isOpenBoxGrid: boolean;
    isWheelSpinScreen: boolean;
  },
  t: MessagesDictionary,
): string {
  const { question } = view;
  const writtenAnswer =
    state.dynamic === "anagram" || state.dynamic === "unjumble"
      ? question.targetAnswer?.trim() || question.targetSentence?.trim()
      : undefined;

  if (state.paused) return t.a11y.paused;
  if (state.phase === "SCOREBOARD") return t.a11y.scoreboard;
  if (state.phase === "REVEAL_ANSWER") {
    return formatMessage(t.a11y.correctAnswer, {
      answer: writtenAnswer || correctAnswerText(question),
    });
  }
  if (state.phase !== "QUESTION_ACTIVE" || state.dynamic === "memory_game") {
    return "";
  }
  if (view.isOpenBoxGrid) return t.arena.footerOpenBoxPrompt;
  if (view.isWheelSpinScreen) return t.arena.footerWheelPrompt;

  const counter = formatMessage(t.arena.questionCounter, {
    current: state.currentQuestionIndex + 1,
    total: view.totalQuestions,
  });
  if (state.dynamic === "flash_cards") {
    const cards = getFlashCardsState(state);
    const answer =
      question.targetAnswer?.trim() ||
      question.targetSentence?.trim() ||
      question.options.find((o) => o.id === question.correctOptionId)?.text ||
      "";
    const showsAnswer = Boolean(cards?.isFlipped) !== Boolean(cards?.invertSides);
    return `${counter}: ${showsAnswer ? answer : question.prompt}`;
  }
  return counter;
}

/** Screen-reader text for the student scoreboard; omits rank until calculated. */
export function getStudentScoreboardAnnouncement(
  rank: number | null | undefined,
  scoreText: string,
  t: MessagesDictionary,
): string {
  if (typeof rank === "number" && Number.isFinite(rank) && rank > 0) {
    return formatMessage(t.a11y.studentScoreboard, { rank, score: scoreText });
  }
  return formatMessage(t.a11y.studentScoreboardNoRank, { score: scoreText });
}
