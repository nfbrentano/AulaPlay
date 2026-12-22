import {
  getGameshowState,
  getTugOfWarState,
  type GameAction,
  type MatchState,
} from "@/lib/game-engine";
import {
  playGameshowBonusFanfare,
  playGameshowBonusRevealSound,
  playRevealSound,
  playSelectSound,
  playTeamErrorSound,
  playWheelSpinSound,
  playWildcardSound,
} from "@/lib/sound-effects";

/**
 * Triggers appropriate UI feedback audio based on an Arena reducer transition.
 */
export function playArenaActionSound(
  prev: MatchState,
  next: MatchState,
  action: GameAction,
  muted: boolean,
): void {
  if (action.type === "MEMORY_FLIP_CARD") {
    const prevMatched = prev.memoryBoard?.matchedPairIds.length ?? 0;
    const nextMatched = next.memoryBoard?.matchedPairIds.length ?? 0;
    if (nextMatched > prevMatched) {
      playRevealSound(muted, true);
    } else if (
      next.memoryBoard?.hidePending &&
      !prev.memoryBoard?.hidePending
    ) {
      playTeamErrorSound(muted);
    } else if (next !== prev) {
      playSelectSound(muted);
    }
    return;
  }

  if (
    action.type === "TUG_OF_WAR_ANSWER" ||
    (action.type === "SELECT_TEAM_OPTION" && prev.dynamic === "tug_of_war")
  ) {
    if (next.phase === "REVEAL_ANSWER") {
      playRevealSound(muted, getTugOfWarState(next).lastOutcome === "pull");
    } else if (next !== prev) {
      playTeamErrorSound(muted);
    }
    return;
  }

  if (action.type === "SELECT_TEAM_OPTION") {
    playSelectSound(muted);
    return;
  }

  if (
    action.type === "ANAGRAM_PICK_TILE" ||
    action.type === "ANAGRAM_CHECK" ||
    action.type === "ANAGRAM_SUBMIT"
  ) {
    if (next.phase === "REVEAL_ANSWER") {
      playRevealSound(muted, true);
    } else if (
      next.anagramState?.lastAttemptWrong &&
      !prev.anagramState?.lastAttemptWrong
    ) {
      playTeamErrorSound(muted);
    } else if (next !== prev) {
      playSelectSound(muted);
    }
    return;
  }

  if (
    action.type === "ANAGRAM_REMOVE_TILE" ||
    action.type === "ANAGRAM_CLEAR" ||
    action.type === "UNJUMBLE_REMOVE_TOKEN" ||
    action.type === "UNJUMBLE_CLEAR" ||
    action.type === "FLASHCARD_FLIP" ||
    action.type === "FLASHCARD_UNDO" ||
    action.type === "SPEAKING_TOGGLE_HINT" ||
    action.type === "SPEAKING_RETURN_CARD" ||
    action.type === "SPEAKING_SHUFFLE"
  ) {
    if (next !== prev) {
      playSelectSound(muted);
    }
    return;
  }

  if (
    action.type === "ANAGRAM_HINT" ||
    action.type === "UNJUMBLE_HINT" ||
    action.type === "FLASHCARD_MARK_REVIEW" ||
    action.type === "WHEEL_SPIN_COMPLETE"
  ) {
    if (next.phase === "REVEAL_ANSWER") {
      playRevealSound(muted, true);
    } else if (next !== prev) {
      playWildcardSound(muted);
    }
    return;
  }

  if (
    action.type === "UNJUMBLE_PICK_TOKEN" ||
    action.type === "UNJUMBLE_CHECK"
  ) {
    if (next.phase === "REVEAL_ANSWER") {
      playRevealSound(muted, true);
    } else if (next.unjumbleState?.lastError) {
      playTeamErrorSound(muted);
    } else if (next !== prev) {
      playSelectSound(muted);
    }
    return;
  }

  if (action.type === "FLASHCARD_MARK_KNOWN") {
    if (next !== prev) {
      playRevealSound(muted, true);
    }
    return;
  }

  if (
    action.type === "SPEAKING_MARK_RESULT" ||
    action.type === "SPEAKING_DEAL_NEXT"
  ) {
    if (next !== prev) {
      const isPass =
        action.type === "SPEAKING_MARK_RESULT" && action.outcome === "pass";
      playRevealSound(muted, !isPass);
    }
    return;
  }

  if (action.type === "OPEN_BOX_SELECT") {
    playWildcardSound(muted);
    return;
  }

  if (action.type === "WHEEL_SPIN_START") {
    if (next !== prev) {
      playWheelSpinSound(muted);
    }
    return;
  }

  if (
    action.type === "ACTIVATE_WILDCARD_5050" ||
    action.type === "ACTIVATE_WILDCARD_2X" ||
    action.type === "ACTIVATE_WILDCARD_EXTRA_TIME"
  ) {
    playWildcardSound(muted);
    return;
  }

  if (action.type === "GAMESHOW_PICK_BONUS") {
    const picked = getGameshowState(next).bonusCards.find(
      (c) => c.id === action.cardId,
    );
    playGameshowBonusRevealSound(muted, picked?.effect !== "zero");
    return;
  }

  if (action.type === "ADVANCE_STEP") {
    if (
      next.dynamic === "gameshow_quiz" &&
      getGameshowState(next).pendingBonusRound &&
      !getGameshowState(prev).pendingBonusRound
    ) {
      playGameshowBonusFanfare(muted);
    }
    return;
  }

  if (action.type === "REVEAL_ANSWER") {
    const latest = next.questionRecords[next.questionRecords.length - 1];
    playRevealSound(muted, (latest?.correctAnswers ?? 0) > 0);
  }
}
