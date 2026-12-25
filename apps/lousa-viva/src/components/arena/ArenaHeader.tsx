"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { ShortcutLabel } from "@/components/ui/ShortcutLabel";
import type { MatchState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { ArrowLeftIcon, GameButton, MenuIcon, StarIcon } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import type { ExitFlowMessages } from "@/lib/exit-flow-i18n";

interface ArenaHeaderProps {
  state: MatchState;
  theme: "light" | "dark";
  muted: boolean;
  canFullscreen: boolean;
  controlsOpen: boolean;
  totalActiveQuestions: number;
  currentBnccCode?: string;
  collectivePercent: number;
  gameshowQuestionsUntilBonus: number;
  hasGameshowRemainingAfterBlock: boolean;
  showTimer: boolean;
  exitText: ExitFlowMessages;
  onAddTime: () => void;
  onTogglePause: () => void;
  onToggleControls: () => void;
  onCloseControls: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onOpenBackToLobby: () => void;
  onOpenEndConfirm: () => void;
  onOpenShortcuts: () => void;
}

export function ArenaHeader({
  state,
  theme,
  muted,
  canFullscreen,
  controlsOpen,
  totalActiveQuestions,
  currentBnccCode,
  collectivePercent,
  gameshowQuestionsUntilBonus,
  hasGameshowRemainingAfterBlock,
  showTimer,
  exitText,
  onAddTime,
  onTogglePause,
  onToggleControls,
  onCloseControls,
  onToggleMute,
  onToggleFullscreen,
  onOpenBackToLobby,
  onOpenEndConfirm,
  onOpenShortcuts,
}: ArenaHeaderProps) {
  const { t } = useLocale();
  const isMemoryGame = state.dynamic === "memory_game";
  const isOpenTheBox = state.dynamic === "open_the_box";
  const isGameshow = state.dynamic === "gameshow_quiz";
  const openBoxBoard = state.openBoxBoard;
  const memoryBoard = state.memoryBoard;
  const isOpenBoxGrid =
    isOpenTheBox &&
    state.phase === "QUESTION_ACTIVE" &&
    (openBoxBoard?.activeBoxNumber ?? null) === null;

  /**
   * The panel closes together with the button that was clicked, so focus goes
   * to the button that opened the panel: the dialog gives it back there.
   */
  function openFromControls(openDialog: () => void) {
    document.getElementById("arena-controls-btn")?.focus();
    onCloseControls();
    openDialog();
  }

  return (
    <header
      style={{
        backgroundColor: "var(--arena-surface)",
        borderColor: "var(--arena-border)",
      }}
      className="relative shrink-0 border-b px-3 sm:px-5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex w-full sm:w-auto sm:min-w-[220px] sm:flex-1 items-center gap-2 sm:gap-3">
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-primary px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-bold text-on-primary">
            {isOpenTheBox && openBoxBoard
              ? formatMessage(t.arena.openBoxCounter, {
                  opened: openBoxBoard.boxes.filter((box) => box.opened).length,
                  total: openBoxBoard.boxes.length,
                })
              : isMemoryGame && memoryBoard
                ? formatMessage(t.arena.memoryCounter, {
                    matched: memoryBoard.matchedPairIds.length,
                    total: memoryBoard.cards.length / 2,
                  })
                : formatMessage(t.arena.questionCounter, {
                    current: state.currentQuestionIndex + 1,
                    total: totalActiveQuestions,
                  })}
          </span>
          {isGameshow && (
            <span
              className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black uppercase tracking-wide ${
                theme === "dark"
                  ? "border-amber-400/70 bg-amber-950/70 text-amber-200"
                  : "border-amber-500 bg-amber-100 text-amber-950"
              }`}
            >
              <StarIcon filled className="h-3 w-3 shrink-0" />
              {t.arena.gameshowTag}
            </span>
          )}
          <h1 className="min-w-0 flex-1 truncate text-sm sm:text-base font-bold lg:text-lg">
            {state.lessonTitle}
          </h1>
          {!isMemoryGame && !isOpenBoxGrid && currentBnccCode && (
            <span
              className={`hidden shrink-0 rounded-md px-2.5 py-0.5 text-xs font-bold sm:inline-block ${
                theme === "dark"
                  ? "bg-indigo-950 text-indigo-200"
                  : "bg-indigo-100 text-indigo-900"
              }`}
            >
              {currentBnccCode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {state.dynamic === "collective_challenge" && (
            <span
              className={`whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1 text-xs font-bold ${
                theme === "dark"
                  ? "bg-emerald-950 text-emerald-200"
                  : "bg-emerald-100 text-emerald-950"
              }`}
            >
              {formatMessage(t.arena.collectiveGoalHeader, {
                percent: collectivePercent,
              })}
            </span>
          )}

          {isGameshow && hasGameshowRemainingAfterBlock && (
            <span
              className={`whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1 text-xs font-bold ${
                theme === "dark"
                  ? "bg-amber-950/80 text-amber-200 border border-amber-500/50"
                  : "bg-amber-100 text-amber-950 border border-amber-400"
              }`}
            >
              {gameshowQuestionsUntilBonus === 1
                ? t.arena.bonusNextBadge
                : formatMessage(t.arena.bonusInNBadge, {
                    count: gameshowQuestionsUntilBonus,
                  })}
            </span>
          )}

          {showTimer && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                role="timer"
                aria-label={t.arena.timeRemainingAria}
                className={`rounded-lg px-2.5 sm:px-3.5 py-1 font-mono text-base sm:text-lg font-extrabold ${
                  state.timeLeftSeconds <= 5
                    ? "bg-danger text-on-danger"
                    : state.timeLeftSeconds <= 10
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-900 text-white"
                }`}
              >
                {state.timeLeftSeconds}s
              </span>
              <GameButton
                variant="secondary"
                surface="arena"
                size="sm"
                onClick={onAddTime}
                title={t.arena.add15sTitle}
              >
                +15s
              </GameButton>
              <GameButton
                variant="secondary"
                surface="arena"
                size="sm"
                onClick={onTogglePause}
              >
                {state.paused ? (
                  <>
                    <span className="sm:hidden">{t.arena.resumeMobile}</span>
                    <span className="hidden sm:inline">
                      <ShortcutLabel text={t.arena.resumeDesktop} />
                    </span>
                  </>
                ) : (
                  t.arena.pauseLabel
                )}
              </GameButton>
            </div>
          )}

          {canFullscreen && (
            <GameButton
              variant="secondary"
              surface="arena"
              size="sm"
              onClick={onToggleFullscreen}
              title={t.arena.fullscreenTitle}
              className="hidden sm:inline-flex"
            >
              {t.arena.fullscreenBtn}
            </GameButton>
          )}

          {/* No celular o painel se ancora no cabeçalho, para não sair da tela. */}
          <div className="sm:relative">
            <GameButton
              leftIcon={<MenuIcon />}
              variant="secondary"
              surface="arena"
              size="sm"
              id="arena-controls-btn"
              aria-expanded={controlsOpen}
              aria-controls="arena-secondary-controls"
              onClick={onToggleControls}
            >
              {t.arena.settingsMobileBtn}
            </GameButton>
            {controlsOpen && (
              <div
                aria-hidden="true"
                className="fixed inset-0 z-30"
                onClick={onCloseControls}
              />
            )}
            <div
              id="arena-secondary-controls"
              style={{
                backgroundColor: "var(--arena-surface)",
                borderColor: "var(--arena-border)",
              }}
              className={`absolute right-3 top-full z-40 mt-2 w-60 sm:right-0 flex-col items-stretch gap-2 rounded-xl border p-3 shadow-xl ${
                controlsOpen ? "flex" : "hidden"
              }`}
            >
              <PreferencesButton appearance="arena" />

              <GameButton
                variant="secondary"
                surface="arena"
                size="sm"
                aria-haspopup="dialog"
                onClick={() => openFromControls(onOpenShortcuts)}
              >
                {t.a11y.shortcutsBtn}
              </GameButton>

              <GameButton
                variant="secondary"
                surface="arena"
                size="sm"
                onClick={onToggleMute}
                title={t.arena.muteTitle}
                pressed={muted}
              >
                {muted ? t.arena.soundMuted : t.arena.soundOn}
              </GameButton>

              {canFullscreen && (
                <GameButton
                  variant="secondary"
                  surface="arena"
                  size="sm"
                  onClick={onToggleFullscreen}
                  title={t.arena.fullscreenTitle}
                  className="sm:hidden"
                >
                  {t.arena.fullscreenBtn}
                </GameButton>
              )}

              {state.phase !== "FINISHED" && (
                <>
                  <GameButton
                    variant="secondary"
                    surface="arena"
                    size="sm"
                    leftIcon={<ArrowLeftIcon />}
                    onClick={() => openFromControls(onOpenBackToLobby)}
                  >
                    {t.arena.backToLobbyBtn}
                  </GameButton>
                  <GameButton
                    variant="danger"
                    size="sm"
                    onClick={() => openFromControls(onOpenEndConfirm)}
                  >
                    {exitText.teacherEndMatchButton}
                  </GameButton>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
