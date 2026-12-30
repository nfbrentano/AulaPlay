"use client";

import type { OptionId } from "@lousa-viva/contracts";
import {
  getActiveOpenBox,
  getAnagramState,
  getFlashCardsState,
  getGameshowState,
  getMemoryBoard,
  getOpenBoxBoard,
  getSpeakingState,
  getTugOfWarState,
  getUnjumbleState,
  getWheelState,
  tokenizeUnjumbleSentence,
  type EditableDeckQuestion,
  type GameAction,
  type MatchState,
  type TeamState,
} from "@/lib/game-engine";
import { ARENA_THEME_TOKENS, OPTION_PALETTE } from "@/lib/option-palette";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { AnagramBoard } from "@/components/AnagramBoard";
import { ReadAloudControl } from "@/components/ReadAloudControl";
import type { ReadAloud } from "@/lib/use-read-aloud";
import { SpeakingCardsStage } from "@/components/SpeakingCardsStage";
import { UnjumbleBoard } from "@/components/UnjumbleBoard";
import { FlashCardsStage } from "@/components/FlashCardsStage";
import { SpinWheelStage } from "@/components/SpinWheelStage";
import { MemoryBoardClient } from "@/components/MemoryBoardClient";
import { OpenTheBoxBoard } from "@/components/OpenTheBoxBoard";
import { OptionShapeIcon } from "@/components/OptionShapeIcon";
import { TugOfWarDualPanels, TugOfWarStage } from "@/components/TugOfWarStage";
import {
  GameBoardGrid,
  GameFeedbackBanner,
  GameScoreBoard,
  GiftBoxIcon,
  WheelIcon,
} from "@/components/game";
import { GameButton } from "@/components/ui";

interface ArenaStageContentProps {
  state: MatchState;
  currentQuestion: EditableDeckQuestion;
  activeQuestions: EditableDeckQuestion[];
  activeTeam: TeamState;
  isRevealed: boolean;
  isOpenBoxGrid: boolean;
  isWheelSpinScreen: boolean;
  hideUnjumbleLiteralPrompt: boolean;
  showImage: boolean;
  theme: "light" | "dark";
  gameshowTimerPercent: number;
  gameshowActiveMultiplier: number;
  collectiveSelectedOption?: OptionId;
  onOpenZoom: () => void;
  onImageError: () => void;
  onOpenEndConfirm: () => void;
  dispatchAction: (action: GameAction) => void;
  reading?: ReadAloud;
}

export function ArenaStageContent({
  state,
  currentQuestion,
  activeQuestions,
  activeTeam,
  isRevealed,
  isOpenBoxGrid,
  isWheelSpinScreen,
  hideUnjumbleLiteralPrompt,
  showImage,
  theme,
  gameshowTimerPercent,
  gameshowActiveMultiplier,
  collectiveSelectedOption,
  onOpenZoom,
  onImageError,
  onOpenEndConfirm,
  dispatchAction,
  reading,
}: ArenaStageContentProps) {
  const { t, formatNumber } = useLocale();

  const isCollective = state.dynamic === "collective_challenge";
  const isTugOfWar = state.dynamic === "tug_of_war";
  const isMemoryGame = state.dynamic === "memory_game";
  const isGameshow = state.dynamic === "gameshow_quiz";
  const isOpenTheBox = state.dynamic === "open_the_box";
  const isAnagram = state.dynamic === "anagram";
  const isSpeakingCards = state.dynamic === "speaking_cards";
  const isUnjumble = state.dynamic === "unjumble";
  const isFlashCards = state.dynamic === "flash_cards";
  const isWheel = state.dynamic === "spin_the_wheel";

  const memoryBoard = isMemoryGame ? getMemoryBoard(state) : null;
  const openBoxBoard = isOpenTheBox ? getOpenBoxBoard(state) : null;
  const activeOpenBox = isOpenTheBox ? getActiveOpenBox(state) : null;
  const anagramState = isAnagram ? getAnagramState(state) : null;
  const speakingState = isSpeakingCards ? getSpeakingState(state) : null;
  const unjumbleState = isUnjumble ? getUnjumbleState(state) : null;
  const flashCardsState = isFlashCards ? getFlashCardsState(state) : null;
  const wheelState = isWheel ? getWheelState(state) : null;
  const gameshowState = isGameshow ? getGameshowState(state) : null;
  const tugOfWar = getTugOfWarState(state);

  const showTeamBar =
    !isCollective &&
    !isTugOfWar &&
    !isMemoryGame &&
    !isOpenTheBox &&
    !isWheel &&
    !isFlashCards &&
    !(isSpeakingCards && state.teams.length <= 1);

  const showQuestionCard =
    !isMemoryGame &&
    !isOpenBoxGrid &&
    !isWheelSpinScreen &&
    !isSpeakingCards &&
    !isFlashCards;

  return (
    <main id="main"
      className={`mx-auto flex w-full flex-1 flex-col gap-3 px-3 py-3 sm:px-6 sm:py-4 min-h-0 ${
        isMemoryGame ? "max-w-[1600px]" : "max-w-7xl 2xl:max-w-page-stage"
      } ${isTugOfWar ? "lg:overflow-y-auto" : ""}`}
    >
      {isGameshow && state.phase === "QUESTION_ACTIVE" && (
        <div
          aria-hidden="true"
          className="h-2 w-full shrink-0 overflow-hidden rounded-full bg-slate-300/60 dark:bg-slate-800"
        >
          <div
            style={{ width: `${gameshowTimerPercent}%` }}
            className={`h-full rounded-full transition-[width] duration-500 ${
              state.timeLeftSeconds <= 5
                ? "bg-red-500"
                : state.timeLeftSeconds <= 10
                  ? "bg-amber-400"
                  : "bg-indigo-500"
            }`}
          />
        </div>
      )}

      {!showQuestionCard && reading && (
        <ReadAloudControl
          reading={reading}
          surface="arena"
          shortcut="L"
          className="shrink-0 self-end"
        />
      )}

      {isMemoryGame && memoryBoard && (
        <MemoryBoardClient
          board={memoryBoard}
          teams={state.teams}
          phase={state.phase}
          theme={theme}
          onFlip={(cardId) => dispatchAction({ type: "MEMORY_FLIP_CARD", cardId })}
          onHideCards={() => dispatchAction({ type: "MEMORY_HIDE_CARDS" })}
        />
      )}

      {isOpenTheBox && isOpenBoxGrid && openBoxBoard && (
        <OpenTheBoxBoard
          board={openBoxBoard}
          teams={state.teams}
          phase={state.phase}
          onSelectBox={(boxNumber) =>
            dispatchAction({ type: "OPEN_BOX_SELECT", boxNumber })
          }
        />
      )}

      {isTugOfWar && state.teams.length >= 2 && (
        <TugOfWarStage
          leftTeam={state.teams[0]!}
          rightTeam={state.teams[1]!}
          tugOfWar={tugOfWar}
          isRevealed={isRevealed}
          theme={theme}
        />
      )}

      {isWheelSpinScreen && wheelState && (
        <SpinWheelStage
          wheel={wheelState}
          questions={activeQuestions}
          teams={state.teams}
          theme={theme}
          onSpinStart={() => dispatchAction({ type: "WHEEL_SPIN_START" })}
          onSpinComplete={() => dispatchAction({ type: "WHEEL_SPIN_COMPLETE" })}
        />
      )}

      {isFlashCards && flashCardsState && (
        <FlashCardsStage
          question={currentQuestion}
          flashCards={flashCardsState}
          totalQuestions={activeQuestions.length}
          theme={theme}
          showImage={showImage}
          onOpenZoom={onOpenZoom}
          onImageError={onImageError}
          onFlip={() => dispatchAction({ type: "FLASHCARD_FLIP" })}
          onMarkKnown={() => dispatchAction({ type: "FLASHCARD_MARK_KNOWN" })}
          onMarkReview={() => dispatchAction({ type: "FLASHCARD_MARK_REVIEW" })}
          onUndo={() => dispatchAction({ type: "FLASHCARD_UNDO" })}
          onFinish={onOpenEndConfirm}
        />
      )}

      {isSpeakingCards && speakingState && (
        <SpeakingCardsStage
          question={currentQuestion}
          speaking={speakingState}
          teams={state.teams}
          activeTeamId={activeTeam.id}
          timeLeftSeconds={state.timeLeftSeconds}
          theme={theme}
          showImage={showImage}
          onOpenZoom={onOpenZoom}
          onImageError={onImageError}
          onToggleHint={() => dispatchAction({ type: "SPEAKING_TOGGLE_HINT" })}
          onReturnCard={() => dispatchAction({ type: "SPEAKING_RETURN_CARD" })}
          onShuffleRemaining={() => dispatchAction({ type: "SPEAKING_SHUFFLE" })}
          onMarkResult={(outcome) =>
            dispatchAction({ type: "SPEAKING_MARK_RESULT", outcome })
          }
          onFinish={onOpenEndConfirm}
        />
      )}

      {showTeamBar && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <GameScoreBoard
            variant="chips"
            ariaLabel={t.arena.teamsRegionAria}
            spotlightActive={isGameshow}
            onSelectTeam={(teamId) =>
              dispatchAction({ type: "SET_ACTIVE_TEAM", teamId })
            }
            teams={state.teams.map((team) => {
              const hasWildcard2x = state.doublePointsTeamIds.includes(team.id);
              const bonusMult = isGameshow
                ? (gameshowState?.multiplierByTeamId[team.id] ?? 1)
                : 1;
              return {
                id: team.id,
                name: team.name,
                color: team.color,
                scoreText: formatNumber(team.score),
                selectedTag: state.selections[team.id],
                multiplier: (hasWildcard2x ? 2 : 1) * bonusMult,
                isActive: team.id === state.activeTeamId,
              };
            })}
          />

          {state.phase === "QUESTION_ACTIVE" && (
            <div className="flex flex-wrap items-center gap-2">
              {state.turnMode === "turn_based" && state.teams.length >= 2 && (
                <GameButton
                  variant="secondary"
                  accent="indigo"
                  size="sm"
                  onClick={() => dispatchAction({ type: "PICK_RANDOM_TEAM" })}
                >
                  {t.arena.pickRandomTeam}
                </GameButton>
              )}

              {Boolean(state.selections[activeTeam.id]) && (
                <GameButton
                  variant="secondary"
                  surface="arena"
                  size="sm"
                  onClick={() =>
                    dispatchAction({
                      type: "CLEAR_SELECTION",
                      teamId: activeTeam.id,
                    })
                  }
                >
                  {formatMessage(t.arena.clearSelectionTeam, {
                    team: activeTeam.name,
                  })}
                </GameButton>
              )}

              {(state.dynamic === "team_battle" || isGameshow) && (
                <>
                  {isGameshow && gameshowActiveMultiplier > 1 && (
                    <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                      {formatMessage(t.arena.multiplierActive, {
                        mult: gameshowActiveMultiplier,
                      })}
                    </span>
                  )}
                  <GameButton
                    variant="secondary"
                    accent="amber"
                    size="sm"
                    disabled={
                      activeTeam.used5050 ||
                      state.eliminatedOptionIds.length > 0 ||
                      currentQuestion.options.length < 3
                    }
                    onClick={() =>
                      dispatchAction({
                        type: "ACTIVATE_WILDCARD_5050",
                        teamId: activeTeam.id,
                      })
                    }
                  >
                    {formatMessage(t.arena.wildcard5050, {
                      team: activeTeam.name,
                    })}
                  </GameButton>
                  <GameButton
                    variant="secondary"
                    accent="violet"
                    size="sm"
                    disabled={
                      activeTeam.used2x ||
                      state.doublePointsTeamIds.includes(activeTeam.id)
                    }
                    onClick={() =>
                      dispatchAction({
                        type: "ACTIVATE_WILDCARD_2X",
                        teamId: activeTeam.id,
                      })
                    }
                  >
                    {formatMessage(t.arena.wildcard2x, {
                      team: activeTeam.name,
                    })}
                  </GameButton>
                  {isGameshow && (
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      disabled={Boolean(
                        gameshowState?.extraTimeUsedByTeamId[activeTeam.id],
                      )}
                      onClick={() =>
                        dispatchAction({
                          type: "ACTIVATE_WILDCARD_EXTRA_TIME",
                          teamId: activeTeam.id,
                          seconds: 15,
                        })
                      }
                    >
                      {formatMessage(t.arena.wildcardExtraTime, {
                        team: activeTeam.name,
                      })}
                    </GameButton>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {showQuestionCard && (
        <section
          style={{
            backgroundColor: "var(--arena-surface)",
            borderColor: "var(--arena-border)",
          }}
          className={`flex flex-col md:flex-row ${
            isTugOfWar ? "md:flex-[0.7]" : "md:flex-[1.2]"
          } items-stretch md:items-center gap-4 md:gap-6 rounded-2xl border p-4 sm:p-5 shadow-sm min-h-0`}
        >
          <div className="flex-1 min-w-0">
            {isOpenTheBox && activeOpenBox?.bonusType === "plus_200" && (
              <p className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
                <GiftBoxIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {formatMessage(t.arena.openBoxBonus200, {
                    box: activeOpenBox.boxNumber,
                  })}
                </span>
              </p>
            )}
            {isOpenTheBox && activeOpenBox?.bonusType === "double" && (
              <p className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-purple-500/20 px-3 py-1 text-xs font-extrabold text-purple-800 dark:bg-purple-400/20 dark:text-purple-200">
                <GiftBoxIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {formatMessage(t.arena.openBoxBonusDouble, {
                    box: activeOpenBox.boxNumber,
                  })}
                </span>
              </p>
            )}
            {isWheel && (
              <p
                style={{ borderColor: activeTeam.color }}
                className="mb-2 inline-flex items-center gap-2 rounded-lg border-l-4 bg-indigo-500/15 px-3 py-1 text-xs font-extrabold"
              >
                <WheelIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {formatMessage(t.arena.wheelTurnOf, {
                    team: activeTeam.name,
                    score: formatNumber(activeTeam.score),
                  })}
                </span>
              </p>
            )}
            <p
              className={`font-extrabold leading-snug ${
                isTugOfWar
                  ? "text-base sm:text-xl lg:text-2xl xl:text-[26px] 2xl:text-4xl"
                  : "text-lg sm:text-2xl lg:text-[30px] xl:text-[34px] 2xl:text-[clamp(40px,min(3.6vw,6.4vh),72px)] 2xl:leading-snug"
              }`}
            >
              {hideUnjumbleLiteralPrompt
                ? t.arena.unjumbleOrderPrompt
                : currentQuestion.prompt}
            </p>

            {reading && (
              <ReadAloudControl
                reading={reading}
                surface="arena"
                shortcut={isAnagram ? undefined : "L"}
                className="mt-3"
              />
            )}

            {isRevealed && (
              <GameFeedbackBanner
                role="none"
                tone="success"
                className="mt-3 !max-w-none !justify-start !text-left"
                title={formatMessage(t.arena.explanationHeading, {
                  answer:
                    isAnagram && anagramState
                      ? anagramState.targetText
                      : isUnjumble && unjumbleState
                        ? tokenizeUnjumbleSentence(
                            unjumbleState.targetSentence,
                          ).join(" ")
                        : currentQuestion.correctOptionId,
                })}
                detail={
                  currentQuestion.explanation ?? t.arena.explanationFallback
                }
              />
            )}
          </div>

          {showImage && (
            <button
              type="button"
              onClick={onOpenZoom}
              aria-label={t.arena.zoomImageAria}
              className="group relative flex h-44 md:h-full max-h-44 md:max-h-56 w-full md:w-72 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentQuestion.imageUrl}
                alt={currentQuestion.imageAlt || t.arena.zoomImageAlt}
                onError={onImageError}
                className="h-full w-full object-contain transition group-hover:scale-[1.02]"
              />
              <span className="absolute right-2 bottom-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-xs font-bold text-white shadow-xs">
                {t.arena.zoomBadge}
              </span>
            </button>
          )}
        </section>
      )}

      {showQuestionCard &&
        (isAnagram && anagramState ? (
          <section className="lg:flex-1 min-h-0 flex items-center justify-center">
            <AnagramBoard
              anagram={anagramState}
              teams={state.teams}
              activeTeamId={activeTeam.id}
              isRevealed={isRevealed}
              paused={state.paused}
              theme={theme}
              onPickTile={(tileId) =>
                dispatchAction({ type: "ANAGRAM_PICK_TILE", tileId })
              }
              onRemoveSlot={(slotIndex) =>
                dispatchAction({ type: "ANAGRAM_REMOVE_TILE", slotIndex })
              }
              onClear={() => dispatchAction({ type: "ANAGRAM_CLEAR" })}
              onHint={() => dispatchAction({ type: "ANAGRAM_HINT" })}
              onCheck={() => dispatchAction({ type: "ANAGRAM_CHECK" })}
            />
          </section>
        ) : isUnjumble && unjumbleState ? (
          <section className="lg:flex-1 min-h-0 flex items-center justify-center">
            <UnjumbleBoard
              unjumble={unjumbleState}
              teams={state.teams}
              activeTeamId={activeTeam.id}
              isRevealed={isRevealed}
              paused={state.paused}
              theme={theme}
              onPickToken={(tokenId) =>
                dispatchAction({ type: "UNJUMBLE_PICK_TOKEN", tokenId })
              }
              onRemoveToken={(slotIndex) =>
                dispatchAction({ type: "UNJUMBLE_REMOVE_TOKEN", slotIndex })
              }
              onClear={() => dispatchAction({ type: "UNJUMBLE_CLEAR" })}
              onHint={() => dispatchAction({ type: "UNJUMBLE_HINT" })}
              onCheck={() => dispatchAction({ type: "UNJUMBLE_CHECK" })}
            />
          </section>
        ) : isTugOfWar && state.teams.length >= 2 ? (
          <TugOfWarDualPanels
            leftTeam={state.teams[0]!}
            rightTeam={state.teams[1]!}
            question={currentQuestion}
            selections={state.selections}
            eliminatedOptionIds={state.eliminatedOptionIds}
            tugOfWar={tugOfWar}
            isRevealed={isRevealed}
            theme={theme}
            onAnswer={(teamId, optionId) =>
              dispatchAction({
                type: "TUG_OF_WAR_ANSWER",
                teamId,
                optionId,
              })
            }
          />
        ) : (
          <GameBoardGrid
            maxWidth="full"
            columnsClass="grid-cols-1 sm:grid-cols-2"
            className="lg:flex-1"
          >
            {currentQuestion.options.map((option) => {
              const spec = OPTION_PALETTE[option.id];
              const usesDarkOptionText =
                spec.text === ARENA_THEME_TOKENS.light.text;
              const isEliminated = state.eliminatedOptionIds.includes(option.id);
              const isCorrect = option.id === currentQuestion.correctOptionId;
              const isClassPicked =
                isCollective && collectiveSelectedOption === option.id;
              const teamsPickingThis = isCollective
                ? []
                : state.teams.filter(
                    (team) => state.selections[team.id] === option.id,
                  );

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={isRevealed || isEliminated}
                  aria-pressed={
                    isCollective && !isRevealed ? isClassPicked : undefined
                  }
                  onClick={() =>
                    dispatchAction({
                      type: "SELECT_TEAM_OPTION",
                      teamId: activeTeam.id,
                      optionId: option.id,
                    })
                  }
                  style={{
                    backgroundColor: spec.bg,
                    borderColor: isRevealed && isCorrect ? undefined : spec.border,
                    color: spec.text,
                  }}
                  className={`arena-motion arena-option-btn select-none flex items-center justify-between gap-3 sm:gap-4 rounded-2xl border-4 px-4 py-3 sm:px-5 text-left shadow-sm transition ${
                    isEliminated ? "opacity-25 line-through" : ""
                  } ${isRevealed && !isCorrect ? "opacity-45" : ""} ${
                    isRevealed && isCorrect
                      ? usesDarkOptionText
                        ? theme === "dark"
                          ? "border-white ring-4 ring-white shadow-lg"
                          : "border-slate-950 ring-4 ring-slate-950 shadow-lg"
                        : "border-amber-300 ring-4 ring-amber-300 shadow-lg"
                      : ""
                  } ${
                    !isRevealed && isClassPicked
                      ? usesDarkOptionText
                        ? "ring-4 ring-slate-950"
                        : "ring-4 ring-white"
                      : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        usesDarkOptionText ? "bg-slate-950/15" : "bg-black/25"
                      }`}
                    >
                      <OptionShapeIcon
                        shape={spec.shape}
                        className="h-7 w-7"
                      />
                    </span>
                    <span className="text-xl sm:text-2xl font-black shrink-0 2xl:text-4xl">
                      {option.id}
                    </span>
                    <span className="line-clamp-3 text-base sm:text-xl font-bold lg:text-2xl 2xl:text-[clamp(28px,min(2.2vw,4vh),44px)] 2xl:leading-tight">
                      {option.text}
                    </span>
                  </div>

                  {isClassPicked && (
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-950 shadow">
                      {t.arena.classAnswerTag}
                    </span>
                  )}

                  {teamsPickingThis.length > 0 && (
                    <div className="flex shrink-0 flex-wrap justify-end gap-1.5 max-w-[35%]">
                      {teamsPickingThis.map((team) => (
                        <span
                          key={team.id}
                          className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-950 shadow"
                        >
                          {team.name}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </GameBoardGrid>
        ))}
    </main>
  );
}
