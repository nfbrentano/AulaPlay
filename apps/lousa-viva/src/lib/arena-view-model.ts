import {
  getActiveQuestions,
  getCollectiveSelectedOption,
  getCurrentQuestion,
  getGameshowState,
  getOpenBoxBoard,
  getSpeakingState,
  getTugOfWarState,
  getUnjumbleState,
  getWheelState,
  mapArenaKeyToCommand,
  tokenizeUnjumbleSentence,
  type GameAction,
  type MatchState,
} from "@/lib/game-engine";
import { keyBelongsToFocusedControl } from "@/lib/focused-control";
import {
  areSingleKeyShortcutsEnabled,
  isSingleCharacterKey,
} from "@/lib/display-preferences";

export function computeArenaViewModel(state: MatchState, imageFailed: boolean) {
  const currentQuestion = getCurrentQuestion(state);
  const activeQuestions = getActiveQuestions(state.questions);
  const isCollective = state.dynamic === "collective_challenge";
  const isTugOfWar = state.dynamic === "tug_of_war";
  const isMemoryGame = state.dynamic === "memory_game";
  const isGameshow = state.dynamic === "gameshow_quiz";
  const isOpenTheBox = state.dynamic === "open_the_box";
  const isSpeakingCards = state.dynamic === "speaking_cards";
  const isUnjumble = state.dynamic === "unjumble";
  const isFlashCards = state.dynamic === "flash_cards";
  const isWheel = state.dynamic === "spin_the_wheel";

  const openBoxBoard = isOpenTheBox ? getOpenBoxBoard(state) : null;
  const speakingState = isSpeakingCards ? getSpeakingState(state) : null;
  const unjumbleState = isUnjumble ? getUnjumbleState(state) : null;
  const wheelState = isWheel ? getWheelState(state) : null;
  const gameshowState = isGameshow ? getGameshowState(state) : null;

  const isWheelSpinScreen =
    isWheel &&
    state.phase === "QUESTION_ACTIVE" &&
    ((wheelState?.selectedQuestionId ?? null) === null ||
      Boolean(wheelState?.spinning));
  const isLastWheelTurn =
    isWheel && wheelState
      ? (wheelState.removeAfterSpin &&
          wheelState.remainingQuestionIds.length <= 1) ||
        (!wheelState.removeAfterSpin &&
          wheelState.spinsCompleted + 1 >=
            (wheelState.maxSpins ?? wheelState.initialQuestionIds.length))
      : false;
  const hideUnjumbleLiteralPrompt =
    isUnjumble &&
    Boolean(currentQuestion) &&
    Boolean(unjumbleState) &&
    tokenizeUnjumbleSentence(currentQuestion!.prompt).join(" ") ===
      tokenizeUnjumbleSentence(unjumbleState!.targetSentence).join(" ");
  const speakingUseTimer = isSpeakingCards && Boolean(speakingState?.useTimer);
  const isOpenBoxGrid =
    isOpenTheBox &&
    state.phase === "QUESTION_ACTIVE" &&
    (openBoxBoard?.activeBoxNumber ?? null) === null;
  const openBoxRemainingClosed = openBoxBoard
    ? openBoxBoard.boxes.filter((box) => !box.opened).length
    : 0;
  const activeTeam =
    state.teams.find((team) => team.id === state.activeTeamId) ?? state.teams[0]!;
  const gameshowActiveMultiplier = isGameshow
    ? Math.max(
        1,
        (gameshowState?.multiplierByTeamId[activeTeam.id] ?? 1) *
          (state.doublePointsTeamIds.includes(activeTeam.id) ? 2 : 1),
      )
    : 1;
  const gameshowQuestionsUntilBonus =
    isGameshow && gameshowState && gameshowState.bonusInterval > 0
      ? gameshowState.bonusInterval -
        (state.currentQuestionIndex % gameshowState.bonusInterval)
      : 0;
  const hasGameshowRemainingAfterBlock =
    isGameshow &&
    state.currentQuestionIndex + gameshowQuestionsUntilBonus <
      activeQuestions.length;
  const gameshowTimerPercent =
    isGameshow && currentQuestion && currentQuestion.timeLimitSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (state.timeLeftSeconds / currentQuestion.timeLimitSeconds) * 100,
            ),
          ),
        )
      : 0;
  const tugOfWar = getTugOfWarState(state);
  const tugKnockoutReached =
    isTugOfWar && Math.abs(tugOfWar.position) >= tugOfWar.targetPulls;
  const collectiveSelectedOption = isCollective
    ? getCollectiveSelectedOption(state)
    : undefined;
  const isRevealed = state.phase === "REVEAL_ANSWER";
  const isScoreboard = state.phase === "SCOREBOARD";
  const showImage = Boolean(currentQuestion?.imageUrl) && !imageFailed;

  const collectiveCorrectTotal = state.questionRecords.reduce(
    (sum, rec) => sum + rec.correctAnswers,
    0,
  );
  const collectiveTotal = state.questionRecords.reduce(
    (sum, rec) => sum + rec.totalAnswers,
    0,
  );
  const collectivePercent =
    collectiveTotal > 0
      ? Math.round((collectiveCorrectTotal / collectiveTotal) * 100)
      : 0;

  const showTimer =
    !isMemoryGame &&
    !isOpenBoxGrid &&
    !isWheelSpinScreen &&
    !isFlashCards &&
    (!isSpeakingCards || speakingUseTimer) &&
    state.phase === "QUESTION_ACTIVE";

  return {
    currentQuestion,
    activeQuestions,
    isCollective,
    isGameshow,
    isMemoryGame,
    gameshowState,
    isWheelSpinScreen,
    isLastWheelTurn,
    hideUnjumbleLiteralPrompt,
    isOpenBoxGrid,
    openBoxRemainingClosed,
    activeTeam,
    gameshowActiveMultiplier,
    gameshowQuestionsUntilBonus,
    hasGameshowRemainingAfterBlock,
    gameshowTimerPercent,
    tugKnockoutReached,
    collectiveSelectedOption,
    isRevealed,
    isScoreboard,
    showImage,
    collectiveCorrectTotal,
    collectiveTotal,
    collectivePercent,
    showTimer,
  };
}

export function handleArenaKeyPress(
  event: KeyboardEvent,
  state: MatchState,
  handlers: {
    dispatchAction: (action: GameAction) => void;
    toggleMute: () => void;
    toggleFullscreen: () => void;
    toggleReadAloud?: () => void;
    openShortcuts?: () => void;
  },
): void {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  ) {
    return;
  }
  if (event.defaultPrevented || keyBelongsToFocusedControl(event)) return;

  if (isSingleCharacterKey(event.key) && !areSingleKeyShortcutsEnabled()) {
    return;
  }
  if (event.key === "?") {
    handlers.openShortcuts?.();
    return;
  }

  const cmd = mapArenaKeyToCommand(event.key, state);
  if (!cmd) return;
  if (event.key === " ") {
    event.preventDefault();
  }

  switch (cmd.kind) {
    case "SELECT_OPTION": {
      const targetTeamId =
        cmd.teamIndex !== undefined
          ? (state.teams[cmd.teamIndex]?.id ?? state.activeTeamId)
          : state.activeTeamId;
      handlers.dispatchAction({
        type:
          state.dynamic === "tug_of_war"
            ? "TUG_OF_WAR_ANSWER"
            : "SELECT_TEAM_OPTION",
        teamId: targetTeamId,
        optionId: cmd.optionId,
      });
      break;
    }
    case "OPEN_BOX":
      handlers.dispatchAction({
        type: "OPEN_BOX_SELECT",
        boxNumber: cmd.boxNumber,
      });
      break;
    case "TOGGLE_PAUSE":
      handlers.dispatchAction({ type: "TOGGLE_PAUSE" });
      break;
    case "REVEAL_ANSWER":
      handlers.dispatchAction({ type: "REVEAL_ANSWER" });
      break;
    case "ADVANCE_STEP":
      handlers.dispatchAction({ type: "ADVANCE_STEP" });
      break;
    case "TOGGLE_READ_ALOUD":
      handlers.toggleReadAloud?.();
      break;
    case "TOGGLE_MUTE":
      handlers.toggleMute();
      break;
    case "TOGGLE_FULLSCREEN":
      handlers.toggleFullscreen();
      break;
    case "SPEAKING_TOGGLE_HINT":
      handlers.dispatchAction({ type: "SPEAKING_TOGGLE_HINT" });
      break;
    case "SPEAKING_NEXT_CARD":
      handlers.dispatchAction({ type: "SPEAKING_MARK_RESULT" });
      break;
    case "FLASHCARD_FLIP":
      handlers.dispatchAction({ type: "FLASHCARD_FLIP" });
      break;
    case "FLASHCARD_MARK_KNOWN":
      handlers.dispatchAction({ type: "FLASHCARD_MARK_KNOWN" });
      break;
    case "FLASHCARD_MARK_REVIEW":
      handlers.dispatchAction({ type: "FLASHCARD_MARK_REVIEW" });
      break;
    case "WHEEL_SPIN_START":
      handlers.dispatchAction({ type: "WHEEL_SPIN_START" });
      break;
  }
}
