"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, GameButton } from "@/components/ui";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { useEscapeKey } from "@/lib/use-escape-key";
import { getExitFlowMessages } from "@/lib/exit-flow-i18n";
import {
  buildGameSessionSummary,
  createInitialMatchState,
  gameReducer,
  getCurrentQuestion,
  type GameAction,
  type MatchState,
} from "@/lib/game-engine";
import {
  loadArenaThemePreference,
  loadAudioMutedPreference,
  loadMatchState,
  saveArenaThemePreference,
  saveAudioMutedPreference,
  saveMatchState,
  saveMatchSummary,
} from "@/lib/match-storage";
import {
  playFinishSound,
  playGameshowTickSound,
  playRevealSound,
} from "@/lib/sound-effects";
import { playArenaActionSound } from "@/lib/arena-sound-dispatch";
import {
  computeArenaViewModel,
  handleArenaKeyPress,
} from "@/lib/arena-view-model";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { buildApiUrl, shouldUseClientSideIngest } from "@/lib/client-ingest";
import { loadTeacherSession } from "@/lib/teacher-firestore";
import { resolveInitialAppTheme } from "@/lib/theme-storage";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";
import { GameshowBonusStage } from "./GameshowBonusStage";
import { ArenaHeader } from "./arena/ArenaHeader";
import { ArenaScoreboardView } from "./arena/ArenaScoreboardView";
import { ArenaStageContent } from "./arena/ArenaStageContent";
import { ArenaFooter } from "./arena/ArenaFooter";
import { ArenaDialogs } from "./arena/ArenaDialogs";
import { trackClickedControl } from "@/lib/focused-control";

interface ArenaClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
}

export function ArenaClient({ sessionId, initialSession }: ArenaClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const zoomDialogRef = useRef<HTMLDialogElement>(null);
  const endDialogRef = useRef<HTMLDialogElement>(null);
  const backToLobbyDialogRef = useRef<HTMLDialogElement>(null);

  const [state, setState] = useState<MatchState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [imageFailed, setImageFailed] = useState(false);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [backToLobbyConfirmOpen, setBackToLobbyConfirmOpen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  useEscapeKey(controlsOpen, () => setControlsOpen(false));

  const { locale, t } = useLocale();
  const exitText = useMemo(() => getExitFlowMessages(locale), [locale]);

  const closeImageZoom = useCallback(() => setImageZoomOpen(false), []);
  const closeEndConfirm = useCallback(() => setEndConfirmOpen(false), []);
  const closeBackToLobbyConfirm = useCallback(
    () => setBackToLobbyConfirmOpen(false),
    [],
  );

  useAccessibleDialog(zoomDialogRef, imageZoomOpen, closeImageZoom);
  useAccessibleDialog(endDialogRef, endConfirmOpen, closeEndConfirm);
  useAccessibleDialog(
    backToLobbyDialogRef,
    backToLobbyConfirmOpen,
    closeBackToLobbyConfirm,
  );

  function handleConfirmBackToLobby() {
    closeBackToLobbyConfirm();
    if (!state) return;
    saveMatchState({ ...state, paused: true });
    router.push(`/lobby/${state.sessionId}`);
  }

  // Hydrate state from local offline storage or session fallback
  useEffect(() => {
    setCanFullscreen(
      typeof document !== "undefined" && Boolean(document.fullscreenEnabled),
    );
    setMuted(loadAudioMutedPreference());
    let hasExplicitArenaTheme = false;
    try {
      const rawArenaTheme = window.localStorage.getItem("lousa:arena-theme");
      hasExplicitArenaTheme =
        rawArenaTheme === "light" || rawArenaTheme === "dark";
    } catch {
      hasExplicitArenaTheme = false;
    }
    setTheme(
      hasExplicitArenaTheme
        ? loadArenaThemePreference()
        : resolveInitialAppTheme(),
    );

    const existing = loadMatchState(sessionId);
    if (existing) {
      const normalized =
        existing.phase === "LOBBY"
          ? gameReducer(existing, { type: "START_GAME", nowMs: Date.now() })
          : existing;
      setState(normalized);
      saveMatchState(normalized);
      return;
    }

    if (initialSession) {
      const started = gameReducer(createInitialMatchState(initialSession), {
        type: "START_GAME",
        nowMs: Date.now(),
      });
      setState(started);
      saveMatchState(started);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        if (shouldUseClientSideIngest()) {
          if (user?.uid) {
            const saved = await loadTeacherSession(user.uid, sessionId);
            if (!cancelled && saved?.session) {
              const started = gameReducer(
                createInitialMatchState(saved.session),
                { type: "START_GAME", nowMs: Date.now() },
              );
              setLoadFailed(false);
              setState(started);
              saveMatchState(started);
              return;
            }
          }
          if (!cancelled) setLoadFailed(true);
          return;
        }

        const res = await fetch(buildApiUrl(`/api/sessions/${sessionId}`));
        if (!res.ok) {
          if (!cancelled) setLoadFailed(true);
          return;
        }
        const sessionData = (await res.json()) as PublicGameSession;
        if (!cancelled) {
          const started = gameReducer(createInitialMatchState(sessionData), {
            type: "START_GAME",
            nowMs: Date.now(),
          });
          setState(started);
          saveMatchState(started);
        }
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialSession, sessionId, user?.uid]);

  const currentQuestion = state ? getCurrentQuestion(state) : undefined;

  useEffect(() => {
    setImageFailed(false);
    setImageZoomOpen(false);
  }, [currentQuestion?.id]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute("content", theme);
    }
    saveArenaThemePreference(theme);
    return () => {
      if (meta) {
        meta.setAttribute("content", resolveInitialAppTheme());
      }
    };
  }, [theme]);

  useEffect(() => {
    if (!state) return;
    saveMatchState(state);

    if (state.phase === "FINISHED") {
      saveMatchSummary(buildGameSessionSummary(state));
      playFinishSound(muted);
      router.replace(`/results/${state.sessionId}`);
    }
  }, [muted, router, state]);

  // 1-second question countdown timer (not used in memory_game or untimed speaking_cards)
  useEffect(() => {
    if (
      !state ||
      state.phase !== "QUESTION_ACTIVE" ||
      state.paused ||
      state.dynamic === "memory_game" ||
      (state.dynamic === "speaking_cards" && !state.speakingState?.useTimer) ||
      (state.dynamic === "open_the_box" &&
        (state.openBoxBoard?.activeBoxNumber ?? null) === null) ||
      (state.dynamic === "spin_the_wheel" &&
        ((state.wheelState?.selectedQuestionId ?? null) === null ||
          Boolean(state.wheelState?.spinning)))
    ) {
      return;
    }
    const interval = setInterval(() => {
      setState((prev) =>
        prev ? gameReducer(prev, { type: "TICK_TIMER" }) : prev,
      );
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state?.phase,
    state?.paused,
    state?.dynamic,
    state?.openBoxBoard?.activeBoxNumber,
    state?.speakingState?.useTimer,
    state?.wheelState?.selectedQuestionId,
    state?.wheelState?.spinning,
  ]);

  const speakingTimerExpired = Boolean(
    state?.dynamic === "speaking_cards" && state.speakingState?.timerExpired,
  );
  useEffect(() => {
    if (speakingTimerExpired) {
      playRevealSound(muted, false);
    }
  }, [muted, speakingTimerExpired]);

  const gameshowDynamic = state?.dynamic;
  const gameshowPhase = state?.phase;
  const gameshowPaused = state?.paused;
  const gameshowTimeLeft = state?.timeLeftSeconds;
  useEffect(() => {
    if (
      gameshowDynamic !== "gameshow_quiz" ||
      gameshowPhase !== "QUESTION_ACTIVE" ||
      gameshowPaused ||
      gameshowTimeLeft === undefined ||
      gameshowTimeLeft <= 0 ||
      gameshowTimeLeft > 10
    ) {
      return;
    }
    playGameshowTickSound(muted, gameshowTimeLeft <= 5);
  }, [
    muted,
    gameshowDynamic,
    gameshowPaused,
    gameshowPhase,
    gameshowTimeLeft,
  ]);

  function dispatchAction(action: GameAction) {
    setState((prev) => {
      if (!prev) return prev;
      const next = gameReducer(prev, action);
      playArenaActionSound(prev, next, action, muted);
      return next;
    });
  }

  function toggleMute() {
    setMuted((prev) => {
      const next = !prev;
      saveAudioMutedPreference(next);
      return next;
    });
  }

  function toggleFullscreen() {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;
    if (!document.fullscreenElement) {
      void rootRef.current?.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }

  useEffect(() => trackClickedControl(window), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!state || endConfirmOpen || imageZoomOpen) return;
      handleArenaKeyPress(event, state, {
        dispatchAction,
        toggleMute,
        toggleFullscreen,
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (loadFailed) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t.arena.notFoundTitle}
          </h1>
          <GameButton
            variant="primary"
            href="/"
            leftIcon={<ArrowLeftIcon />}
            className="mt-4"
          >
            {t.arena.backHomeBtn}
          </GameButton>
        </div>
      </main>
    );
  }

  if (!state || !currentQuestion) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
        <progress aria-label={t.arena.loadingAria} className="loading-spinner" />
      </main>
    );
  }

  const vm = computeArenaViewModel(state, imageFailed);

  return (
    <div
      ref={rootRef}
      data-arena-theme={theme}
      style={{
        backgroundColor: "var(--arena-bg)",
        color: "var(--arena-text)",
      }}
      className="flex min-h-dvh w-full flex-col lg:h-dvh lg:overflow-hidden select-none"
    >
      <ArenaHeader
        state={state}
        theme={theme}
        muted={muted}
        canFullscreen={canFullscreen}
        controlsOpen={controlsOpen}
        totalActiveQuestions={vm.activeQuestions.length}
        currentBnccCode={currentQuestion.bnccCode}
        collectivePercent={vm.collectivePercent}
        gameshowQuestionsUntilBonus={vm.gameshowQuestionsUntilBonus}
        hasGameshowRemainingAfterBlock={vm.hasGameshowRemainingAfterBlock}
        showTimer={vm.showTimer}
        exitText={exitText}
        onAddTime={() => dispatchAction({ type: "ADD_TIME", seconds: 15 })}
        onTogglePause={() => dispatchAction({ type: "TOGGLE_PAUSE" })}
        onToggleControls={() => setControlsOpen((prev) => !prev)}
        onCloseControls={() => setControlsOpen(false)}
        onToggleTheme={() =>
          setTheme((prevTheme) => (prevTheme === "light" ? "dark" : "light"))
        }
        onToggleMute={toggleMute}
        onToggleFullscreen={toggleFullscreen}
        onOpenBackToLobby={() => setBackToLobbyConfirmOpen(true)}
        onOpenEndConfirm={() => setEndConfirmOpen(true)}
      />

      {vm.isScoreboard &&
      vm.isGameshow &&
      vm.gameshowState?.pendingBonusRound ? (
        <GameshowBonusStage
          gameshow={vm.gameshowState}
          teams={state.teams}
          nextQuestionNumber={state.currentQuestionIndex + 2}
          totalQuestions={vm.activeQuestions.length}
          theme={theme}
          onPickCard={(cardId) =>
            dispatchAction({ type: "GAMESHOW_PICK_BONUS", cardId })
          }
          onContinue={() => dispatchAction({ type: "ADVANCE_STEP" })}
        />
      ) : vm.isScoreboard ? (
        <ArenaScoreboardView
          isCollective={vm.isCollective}
          isGameshow={vm.isGameshow}
          collectivePercent={vm.collectivePercent}
          collectiveCorrectTotal={vm.collectiveCorrectTotal}
          collectiveTotal={vm.collectiveTotal}
          teams={state.teams}
          onAdvance={() => dispatchAction({ type: "ADVANCE_STEP" })}
        />
      ) : (
        <>
          <ArenaStageContent
            state={state}
            currentQuestion={currentQuestion}
            activeQuestions={vm.activeQuestions}
            activeTeam={vm.activeTeam}
            isRevealed={vm.isRevealed}
            isOpenBoxGrid={vm.isOpenBoxGrid}
            isWheelSpinScreen={vm.isWheelSpinScreen}
            hideUnjumbleLiteralPrompt={vm.hideUnjumbleLiteralPrompt}
            showImage={vm.showImage}
            theme={theme}
            gameshowTimerPercent={vm.gameshowTimerPercent}
            gameshowActiveMultiplier={vm.gameshowActiveMultiplier}
            collectiveSelectedOption={vm.collectiveSelectedOption}
            onOpenZoom={() => setImageZoomOpen(true)}
            onImageError={() => setImageFailed(true)}
            onOpenEndConfirm={() => setEndConfirmOpen(true)}
            dispatchAction={dispatchAction}
          />
          <ArenaFooter
            state={state}
            activeTeam={vm.activeTeam}
            totalActiveQuestions={vm.activeQuestions.length}
            isOpenBoxGrid={vm.isOpenBoxGrid}
            isWheelSpinScreen={vm.isWheelSpinScreen}
            isLastWheelTurn={vm.isLastWheelTurn}
            tugKnockoutReached={vm.tugKnockoutReached}
            openBoxRemainingClosed={vm.openBoxRemainingClosed}
            gameshowBonusInterval={vm.gameshowState?.bonusInterval ?? 0}
            collectiveSelectedOption={vm.collectiveSelectedOption}
            theme={theme}
            dispatchAction={dispatchAction}
          />
        </>
      )}

      <ArenaDialogs
        showImage={vm.showImage}
        imageUrl={currentQuestion.imageUrl}
        showPauseOption={
          state.phase === "QUESTION_ACTIVE" &&
          !state.paused &&
          !vm.isMemoryGame &&
          !vm.isOpenBoxGrid
        }
        exitText={exitText}
        zoomDialogRef={zoomDialogRef}
        endDialogRef={endDialogRef}
        backToLobbyDialogRef={backToLobbyDialogRef}
        onCloseEndConfirm={closeEndConfirm}
        onPauseInstead={() => {
          dispatchAction({ type: "TOGGLE_PAUSE" });
          closeEndConfirm();
        }}
        onConfirmFinish={() => {
          closeEndConfirm();
          dispatchAction({ type: "FINISH_GAME" });
        }}
        onCloseBackToLobby={closeBackToLobbyConfirm}
        onConfirmBackToLobby={handleConfirmBackToLobby}
      />
    </div>
  );
}
