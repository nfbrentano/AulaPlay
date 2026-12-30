"use client";

import { boardReadAloudContent } from "@/lib/read-aloud-content";
import { useReadAloud } from "@/lib/use-read-aloud";
import {
  useSingleKeyShortcuts,
  useSoundMuted,
} from "@/components/PreferencesProvider";
import { useAppTheme } from "@/components/ThemeProvider";
import { isSoundMuted, setSoundMuted } from "@/lib/display-preferences";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  ErrorState,
  GameButton,
  LoadingState,
} from "@/components/ui";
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
  loadMatchState,
  saveMatchState,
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
import {
  createMatchId,
  matchReportPath,
  pendingMatchSave,
  recordFinishedMatch,
  sessionFromMatchState,
} from "@/lib/finish-match";
import { loadTeacherSession } from "@/lib/teacher-firestore";
import { GameshowBonusStage } from "./GameshowBonusStage";
import { ArenaHeader } from "./arena/ArenaHeader";
import { ArenaScoreboardView } from "./arena/ArenaScoreboardView";
import { ArenaStageContent } from "./arena/ArenaStageContent";
import { ArenaFooter } from "./arena/ArenaFooter";
import { ArenaDialogs } from "./arena/ArenaDialogs";
import { ShortcutsDialog } from "./arena/ShortcutsDialog";
import { LiveRegion } from "@/components/ui/LiveRegion";
import { getArenaAnnouncement } from "@/lib/arena-announcement";
import { trackClickedControl } from "@/lib/focused-control";

interface ArenaClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
}

export function ArenaClient({ sessionId, initialSession }: ArenaClientProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const recordingRef = useRef(false);

  const [state, setState] = useState<MatchState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const muted = useSoundMuted();
  const { theme } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [backToLobbyConfirmOpen, setBackToLobbyConfirmOpen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const singleKeys = useSingleKeyShortcuts();
  useEscapeKey(controlsOpen, () => setControlsOpen(false));

  const { locale, t } = useLocale();
  const exitText = useMemo(() => getExitFlowMessages(locale), [locale]);

  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const closeImageZoom = useCallback(() => setImageZoomOpen(false), []);
  const closeEndConfirm = useCallback(() => setEndConfirmOpen(false), []);
  const closeBackToLobbyConfirm = useCallback(
    () => setBackToLobbyConfirmOpen(false),
    [],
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
    const stored = loadMatchState(sessionId);
    // A finished game without an id was recorded by the previous version under
    // the lobby code: mark it, so it is not recorded a second time.
    const existing =
      stored?.phase === "FINISHED" && !stored.matchId
        ? { ...stored, matchId: stored.sessionId }
        : stored;
    if (existing) {
      const normalized =
        existing.phase === "LOBBY"
          ? gameReducer(existing, { type: "START_GAME", nowMs: Date.now() })
          : existing;
      // A game that cannot start yet goes back to the lobby, which says why.
      if (normalized.phase === "LOBBY") {
        router.replace(`/lobby/${sessionId}`);
        return;
      }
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
  }, [initialSession, router, sessionId, user?.uid]);

  const currentQuestion = state ? getCurrentQuestion(state) : undefined;
  const readingView =
    state && currentQuestion
      ? computeArenaViewModel(state, imageFailed)
      : null;
  const readingContent =
    state && currentQuestion && readingView
      ? boardReadAloudContent(state, currentQuestion, {
          isOpenBoxGrid: readingView.isOpenBoxGrid,
          isWheelSpinScreen: readingView.isWheelSpinScreen,
          ...(readingView.hideUnjumbleLiteralPrompt
            ? {
                // The instruction is interface text, in the app's language.
                instruction: {
                  text: t.arena.unjumbleOrderPrompt,
                  language: locale === "en-US" ? "en" : "pt",
                } as const,
              }
            : {}),
        })
      : null;
  const reading = useReadAloud({
    segments: readingContent?.segments ?? [],
    contentKey: readingContent?.contentKey ?? "none",
    autoKey: readingContent?.autoKey ?? null,
    onlineVoice: "teacher",
  });

  useEffect(() => {
    setImageFailed(false);
    setImageZoomOpen(false);
  }, [currentQuestion?.id]);

  useEffect(() => {
    if (!state) return;
    saveMatchState(state);

    if (state.phase === "FINISHED") {
      if (authLoading) return;
      // A match that already has an id was recorded: never record it again,
      // or a deleted match would come back.
      let matchId = state.matchId;
      if (!matchId) {
        if (recordingRef.current) return;
        recordingRef.current = true;
        matchId = createMatchId();
        saveMatchState({ ...state, matchId });
        void recordFinishedMatch(user?.uid ?? null, {
          matchId,
          session: sessionFromMatchState(state),
          summary: buildGameSessionSummary(state),
          ...(state.classGroup ? { classGroup: state.classGroup } : {}),
        });
        setState({ ...state, matchId });
        return;
      }
      // Leaving only after the save: the page change would cut it off.
      let active = true;
      const code = state.sessionId;
      const id = matchId;
      void (pendingMatchSave(id) ?? Promise.resolve()).finally(() => {
        if (!active) return;
        playFinishSound(muted);
        router.replace(matchReportPath(code, id));
      });
      return () => {
        active = false;
      };
    }
  }, [authLoading, muted, router, state, user?.uid]);

  // 1-second question countdown timer (not used in memory_game or untimed speaking_cards)
  useEffect(() => {
    if (
      !state ||
      state.phase !== "QUESTION_ACTIVE" ||
      state.paused ||
      // The clock waits for the voice; never persisted, unlike `paused`.
      reading.speaking ||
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
    reading.speaking,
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
      reading.speaking ||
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
    reading.speaking,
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
    setSoundMuted(!isSoundMuted());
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
      // Any open dialog (preferences included) keeps the keys to itself.
      if (!state || document.querySelector("dialog[open]")) return;
      handleArenaKeyPress(event, state, {
        dispatchAction,
        toggleMute,
        toggleFullscreen,
        toggleReadAloud: reading.toggle,
        openShortcuts: () => setShortcutsOpen(true),
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (loadFailed) {
    return (
      <ErrorState
        layout="page"
        title={t.arena.notFoundTitle}
        description={t.arena.notFoundHint}
        actions={
          <GameButton variant="primary" href="/" leftIcon={<ArrowLeftIcon />}>
            {t.arena.backHomeBtn}
          </GameButton>
        }
      />
    );
  }

  if (!state || !currentQuestion) {
    return (
      <LoadingState layout="page" label={t.arena.loadingAria} />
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
      <LiveRegion
        message={getArenaAnnouncement(
          state,
          {
            question: currentQuestion,
            totalQuestions: vm.activeQuestions.length,
            isOpenBoxGrid: vm.isOpenBoxGrid,
            isWheelSpinScreen: vm.isWheelSpinScreen,
          },
          t,
        )}
      />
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
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleControls={() => setControlsOpen((prev) => !prev)}
        onCloseControls={() => setControlsOpen(false)}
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
            reading={reading}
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
        singleKeys={singleKeys}
          />
        </>
      )}

      <ShortcutsDialog
        open={shortcutsOpen}
        state={state}
        onClose={closeShortcuts}
      />

      <ArenaDialogs
        showImage={vm.showImage}
        imageUrl={currentQuestion.imageUrl}
        imageAlt={currentQuestion.imageAlt}
        showPauseOption={
          state.phase === "QUESTION_ACTIVE" &&
          !state.paused &&
          !vm.isMemoryGame &&
          !vm.isOpenBoxGrid
        }
        exitText={exitText}
        zoomOpen={imageZoomOpen}
        endConfirmOpen={endConfirmOpen}
        backToLobbyOpen={backToLobbyConfirmOpen}
        onCloseZoom={closeImageZoom}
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
