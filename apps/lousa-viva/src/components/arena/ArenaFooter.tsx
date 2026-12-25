"use client";

import { ShortcutLabel } from "@/components/ui/ShortcutLabel";
import type { GameQuestion, OptionId } from "@lousa-viva/contracts";
import type { GameAction, MatchState, TeamState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { ArrowRightIcon, EyeIcon, GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";

interface ArenaFooterProps {
  state: MatchState;
  activeTeam: TeamState;
  totalActiveQuestions: number;
  isOpenBoxGrid: boolean;
  isWheelSpinScreen: boolean;
  isLastWheelTurn: boolean;
  tugKnockoutReached: boolean;
  openBoxRemainingClosed: number;
  gameshowBonusInterval: number;
  collectiveSelectedOption?: OptionId;
  theme: "light" | "dark";
  dispatchAction: (action: GameAction) => void;
  singleKeys?: boolean;
}

export function ArenaFooter({
  state,
  activeTeam,
  totalActiveQuestions,
  isOpenBoxGrid,
  isWheelSpinScreen,
  isLastWheelTurn,
  tugKnockoutReached,
  openBoxRemainingClosed,
  gameshowBonusInterval,
  collectiveSelectedOption,
  dispatchAction,
  singleKeys = true,
}: ArenaFooterProps) {
  const { t } = useLocale();
  const isMemoryGame = state.dynamic === "memory_game";
  const isOpenTheBox = state.dynamic === "open_the_box";
  const isWheel = state.dynamic === "spin_the_wheel";
  const isTugOfWar = state.dynamic === "tug_of_war";
  const isAnagram = state.dynamic === "anagram";
  const isSpeakingCards = state.dynamic === "speaking_cards";
  const isUnjumble = state.dynamic === "unjumble";
  const isFlashCards = state.dynamic === "flash_cards";
  const isCollective = state.dynamic === "collective_challenge";
  const isGameshow = state.dynamic === "gameshow_quiz";

  const isFinishedNext =
    tugKnockoutReached ||
    (isOpenTheBox && openBoxRemainingClosed <= 1) ||
    isLastWheelTurn ||
    (!isWheel && state.currentQuestionIndex >= totalActiveQuestions - 1);

  return (
    <footer
      style={{
        backgroundColor: "var(--arena-bg)",
        borderColor: "var(--arena-border)",
      }}
      className="sticky bottom-0 z-10 lg:static shrink-0 border-t lg:border-t-0 py-2.5 lg:py-0 lg:pt-1 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage flex-wrap items-center justify-between gap-2 sm:gap-4">
        <p
          style={{ color: "var(--arena-muted)" }}
          className="pointer-fine-only text-xs font-medium"
        >
          {!singleKeys
            ? t.a11y.singleKeysOffNote
            : isMemoryGame
            ? t.arena.hintMemory
            : isOpenBoxGrid
              ? t.arena.hintOpenBox
              : isWheelSpinScreen
                ? t.arena.hintWheel
                : isTugOfWar
                  ? formatMessage(t.arena.hintTug, {
                      team1: state.teams[0]?.name ?? t.arena.tugTeam1Fallback,
                      team2: state.teams[1]?.name ?? t.arena.tugTeam2Fallback,
                    })
                  : isAnagram
                    ? t.arena.hintAnagram
                    : isSpeakingCards
                      ? t.arena.hintSpeaking
                      : isUnjumble
                        ? t.arena.hintUnjumble
                        : isFlashCards
                          ? t.arena.hintFlash
                          : isCollective
                            ? t.arena.hintQuizClass
                            : formatMessage(t.arena.hintQuizTeam, {
                                team: activeTeam.name,
                              })}
        </p>

        {isMemoryGame ||
        isOpenBoxGrid ||
        isWheelSpinScreen ||
        isSpeakingCards ||
        isFlashCards ? (
          <span
            style={{ color: "var(--arena-muted)" }}
            className="text-xs font-semibold"
          >
            {isWheelSpinScreen
              ? t.arena.footerWheelPrompt
              : isFlashCards
                ? t.arena.footerFlashPrompt
                : isSpeakingCards
                  ? t.arena.footerSpeakingPrompt
                  : isOpenBoxGrid
                    ? t.arena.footerOpenBoxPrompt
                    : state.memoryBoard?.hidePending
                      ? t.arena.footerMemoryPending
                      : t.arena.footerMemoryFindPairs}
          </span>
        ) : state.phase === "QUESTION_ACTIVE" ? (
          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
            {isCollective && collectiveSelectedOption && (
              <GameButton
                variant="secondary"
                surface="arena"
                onClick={() => dispatchAction({ type: "CLEAR_SELECTION" })}
              >
                {t.arena.clearSelectionBtn}
              </GameButton>
            )}
            <GameButton
              variant="primary"
              accent="slate"
              leftIcon={<EyeIcon />}
              onClick={() => dispatchAction({ type: "REVEAL_ANSWER" })}
              className="flex-1 sm:flex-initial px-6 py-2.5"
            >
              {isTugOfWar || isAnagram ? (
                t.arena.revealAnswer
              ) : (
                <ShortcutLabel text={t.arena.revealAnswerShortcut} />
              )}
            </GameButton>
          </div>
        ) : (
          <GameButton
            variant="primary"
            accent="indigo"
            rightIcon={<ArrowRightIcon />}
            onClick={() => dispatchAction({ type: "ADVANCE_STEP" })}
            className="w-full sm:w-auto px-6 py-2.5"
          >
            {isFinishedNext
              ? isCollective
                ? t.arena.seeClassResultBtn
                : isTugOfWar
                  ? t.arena.seeChampionBtn
                  : t.arena.seePodiumBtn
              : isCollective ||
                  isTugOfWar ||
                  ((isAnagram || isUnjumble) && state.teams.length === 1)
                ? t.arena.nextQuestionArrow
                : isOpenTheBox
                  ? t.arena.backToBoxesBtn
                  : isWheel
                    ? t.arena.backToWheelBtn
                    : isGameshow &&
                        gameshowBonusInterval > 0 &&
                        (state.currentQuestionIndex + 1) %
                          gameshowBonusInterval ===
                          0
                      ? t.arena.openBonusRoundBtn
                      : t.arena.seeScoreboardBtn}
          </GameButton>
        )}
      </div>
    </footer>
  );
}

export type ArenaQuestionRef = GameQuestion;
