"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { getExitFlowMessages } from "@/lib/exit-flow-i18n";
import {
  buildGameSessionSummary,
  createInitialMatchState,
  gameReducer,
  getActiveQuestions,
  getCollectiveSelectedOption,
  getCurrentQuestion,
  getGameshowState,
  getActiveOpenBox,
  getAnagramState,
  getFlashCardsState,
  getMemoryBoard,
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
import {
  loadArenaThemePreference,
  loadAudioMutedPreference,
  loadMatchState,
  saveArenaThemePreference,
  saveAudioMutedPreference,
  saveMatchState,
  saveMatchSummary,
} from "@/lib/match-storage";
import { OPTION_PALETTE } from "@/lib/option-palette";
import {
  playFinishSound,
  playGameshowBonusFanfare,
  playGameshowBonusRevealSound,
  playGameshowTickSound,
  playRevealSound,
  playSelectSound,
  playTeamErrorSound,
  playWheelSpinSound,
  playWildcardSound,
} from "@/lib/sound-effects";
import { useAuth } from "@/components/AuthProvider";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { buildApiUrl, shouldUseClientSideIngest } from "@/lib/client-ingest";
import { AnagramBoard } from "@/components/AnagramBoard";
import { SpeakingCardsStage } from "@/components/SpeakingCardsStage";
import { UnjumbleBoard } from "@/components/UnjumbleBoard";
import { FlashCardsStage } from "@/components/FlashCardsStage";
import { SpinWheelStage } from "@/components/SpinWheelStage";
import { loadTeacherSession } from "@/lib/teacher-firestore";
import { resolveInitialAppTheme } from "@/lib/theme-storage";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";
import { OptionShapeIcon } from "./OptionShapeIcon";
import { TugOfWarDualPanels, TugOfWarStage } from "./TugOfWarStage";
import { MemoryBoardClient } from "./MemoryBoardClient";
import { GameshowBonusStage } from "./GameshowBonusStage";
import { OpenTheBoxBoard } from "./OpenTheBoxBoard";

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
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const { locale, t, formatNumber } = useLocale();
  const exitText = useMemo(() => getExitFlowMessages(locale), [locale]);

  const closeImageZoom = useCallback(() => {
    setImageZoomOpen(false);
  }, []);

  const closeEndConfirm = useCallback(() => {
    setEndConfirmOpen(false);
  }, []);

  const closeBackToLobbyConfirm = useCallback(() => {
    setBackToLobbyConfirmOpen(false);
  }, []);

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
    saveMatchState({
      ...state,
      paused: true,
    });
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
      hasExplicitArenaTheme = rawArenaTheme === "light" || rawArenaTheme === "dark";
    } catch {
      hasExplicitArenaTheme = false;
    }
    const storedTheme = hasExplicitArenaTheme
      ? loadArenaThemePreference()
      : resolveInitialAppTheme();
    setTheme(storedTheme);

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

  // Reset broken-image flag and zoom modal on question change
  useEffect(() => {
    setImageFailed(false);
    setImageZoomOpen(false);
  }, [currentQuestion?.id]);

  // Sync theme <meta name="color-scheme"> cleanly and restore app theme on unmount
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

  // Persist every state change & handle FINISHED transition
  useEffect(() => {
    if (!state) return;
    saveMatchState(state);

    if (state.phase === "FINISHED") {
      const summary = buildGameSessionSummary(state);
      saveMatchSummary(summary);
      playFinishSound(muted);
      router.replace(`/results/${state.sessionId}`);
    }
  }, [muted, router, state]);

  // 1-second question countdown timer (purely local / offline; not used in memory_game or untimed speaking_cards)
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
      setState((prev) => (prev ? gameReducer(prev, { type: "TICK_TIMER" }) : prev));
    }, 1000);
    return () => clearInterval(interval);
  }, [state?.phase, state?.paused, state?.dynamic, state?.openBoxBoard?.activeBoxNumber, state?.speakingState?.useTimer, state?.wheelState?.selectedQuestionId, state?.wheelState?.spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakingTimerExpired = Boolean(
    state?.dynamic === "speaking_cards" && state.speakingState?.timerExpired,
  );
  useEffect(() => {
    if (speakingTimerExpired) {
      playRevealSound(muted, false);
    }
  }, [muted, speakingTimerExpired]);

  // Optional suspense tick audio during final 10 seconds of Gameshow Quiz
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
      } else if (
        action.type === "TUG_OF_WAR_ANSWER" ||
        (action.type === "SELECT_TEAM_OPTION" && prev.dynamic === "tug_of_war")
      ) {
        if (next.phase === "REVEAL_ANSWER") {
          playRevealSound(muted, getTugOfWarState(next).lastOutcome === "pull");
        } else if (next !== prev) {
          playTeamErrorSound(muted);
        }
      } else if (action.type === "SELECT_TEAM_OPTION") {
        playSelectSound(muted);
      } else if (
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
      } else if (
        action.type === "ANAGRAM_REMOVE_TILE" ||
        action.type === "ANAGRAM_CLEAR"
      ) {
        if (next !== prev) {
          playSelectSound(muted);
        }
      } else if (action.type === "ANAGRAM_HINT") {
        if (next.phase === "REVEAL_ANSWER") {
          playRevealSound(muted, true);
        } else if (next !== prev) {
          playWildcardSound(muted);
        }
      } else if (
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
      } else if (
        action.type === "UNJUMBLE_REMOVE_TOKEN" ||
        action.type === "UNJUMBLE_CLEAR"
      ) {
        if (next !== prev) {
          playSelectSound(muted);
        }
      } else if (action.type === "UNJUMBLE_HINT") {
        if (next.phase === "REVEAL_ANSWER") {
          playRevealSound(muted, true);
        } else if (next !== prev) {
          playWildcardSound(muted);
        }
      } else if (
        action.type === "FLASHCARD_FLIP" ||
        action.type === "FLASHCARD_UNDO"
      ) {
        if (next !== prev) {
          playSelectSound(muted);
        }
      } else if (action.type === "FLASHCARD_MARK_KNOWN") {
        if (next !== prev) {
          playRevealSound(muted, true);
        }
      } else if (action.type === "FLASHCARD_MARK_REVIEW") {
        if (next !== prev) {
          playWildcardSound(muted);
        }
      } else if (
        action.type === "SPEAKING_TOGGLE_HINT" ||
        action.type === "SPEAKING_RETURN_CARD" ||
        action.type === "SPEAKING_SHUFFLE"
      ) {
        if (next !== prev) {
          playSelectSound(muted);
        }
      } else if (
        action.type === "SPEAKING_MARK_RESULT" ||
        action.type === "SPEAKING_DEAL_NEXT"
      ) {
        if (next !== prev) {
          const isPass =
            action.type === "SPEAKING_MARK_RESULT" && action.outcome === "pass";
          playRevealSound(muted, !isPass);
        }
      } else if (action.type === "OPEN_BOX_SELECT") {
        playWildcardSound(muted);
      } else if (action.type === "WHEEL_SPIN_START") {
        if (next !== prev) {
          playWheelSpinSound(muted);
        }
      } else if (action.type === "WHEEL_SPIN_COMPLETE") {
        if (next !== prev) {
          playWildcardSound(muted);
        }
      } else if (
        action.type === "ACTIVATE_WILDCARD_5050" ||
        action.type === "ACTIVATE_WILDCARD_2X" ||
        action.type === "ACTIVATE_WILDCARD_EXTRA_TIME"
      ) {
        playWildcardSound(muted);
      } else if (action.type === "GAMESHOW_PICK_BONUS") {
        const picked = getGameshowState(next).bonusCards.find(
          (c) => c.id === action.cardId,
        );
        playGameshowBonusRevealSound(muted, picked?.effect !== "zero");
      } else if (action.type === "ADVANCE_STEP") {
        if (
          next.dynamic === "gameshow_quiz" &&
          getGameshowState(next).pendingBonusRound &&
          !getGameshowState(prev).pendingBonusRound
        ) {
          playGameshowBonusFanfare(muted);
        }
      } else if (action.type === "REVEAL_ANSWER") {
        const latest = next.questionRecords[next.questionRecords.length - 1];
        playRevealSound(muted, (latest?.correctAnswers ?? 0) > 0);
      }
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

  // Keyboard shortcuts: Space, 1-4, ArrowRight, M, F
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!state || endConfirmOpen || imageZoomOpen) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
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
          dispatchAction({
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
          dispatchAction({
            type: "OPEN_BOX_SELECT",
            boxNumber: cmd.boxNumber,
          });
          break;
        case "TOGGLE_PAUSE":
          dispatchAction({ type: "TOGGLE_PAUSE" });
          break;
        case "REVEAL_ANSWER":
          dispatchAction({ type: "REVEAL_ANSWER" });
          break;
        case "ADVANCE_STEP":
          dispatchAction({ type: "ADVANCE_STEP" });
          break;
        case "TOGGLE_MUTE":
          toggleMute();
          break;
        case "TOGGLE_FULLSCREEN":
          toggleFullscreen();
          break;
        case "SPEAKING_TOGGLE_HINT":
          dispatchAction({ type: "SPEAKING_TOGGLE_HINT" });
          break;
        case "SPEAKING_NEXT_CARD":
          dispatchAction({ type: "SPEAKING_MARK_RESULT" });
          break;
        case "FLASHCARD_FLIP":
          dispatchAction({ type: "FLASHCARD_FLIP" });
          break;
        case "FLASHCARD_MARK_KNOWN":
          dispatchAction({ type: "FLASHCARD_MARK_KNOWN" });
          break;
        case "FLASHCARD_MARK_REVIEW":
          dispatchAction({ type: "FLASHCARD_MARK_REVIEW" });
          break;
        case "WHEEL_SPIN_START":
          dispatchAction({ type: "WHEEL_SPIN_START" });
          break;
      }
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
          <Link
            href="/"
            className="touch-target mt-4 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            {t.arena.backHomeBtn}
          </Link>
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

  const activeQuestions = getActiveQuestions(state.questions);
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
  const anagramState = isAnagram ? getAnagramState(state) : null;
  const speakingState = isSpeakingCards ? getSpeakingState(state) : null;
  const unjumbleState = isUnjumble ? getUnjumbleState(state) : null;
  const flashCardsState = isFlashCards ? getFlashCardsState(state) : null;
  const wheelState = isWheel ? getWheelState(state) : null;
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
    Boolean(unjumbleState) &&
    tokenizeUnjumbleSentence(currentQuestion.prompt).join(" ") ===
      tokenizeUnjumbleSentence(unjumbleState!.targetSentence).join(" ");
  const speakingUseTimer = isSpeakingCards && Boolean(speakingState?.useTimer);
  const activeOpenBox = isOpenTheBox ? getActiveOpenBox(state) : null;
  const isOpenBoxGrid =
    isOpenTheBox &&
    state.phase === "QUESTION_ACTIVE" &&
    (openBoxBoard?.activeBoxNumber ?? null) === null;
  const openBoxRemainingClosed = openBoxBoard
    ? openBoxBoard.boxes.filter((box) => !box.opened).length
    : 0;
  const gameshowState = isGameshow ? getGameshowState(state) : null;
  const activeTeam =
    state.teams.find((t) => t.id === state.activeTeamId) ?? state.teams[0]!;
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
    isGameshow && currentQuestion.timeLimitSeconds > 0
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
  const showImage = Boolean(currentQuestion.imageUrl) && !imageFailed;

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
      {/* Top Bar 16:9 (desktop) & responsive wrap (mobile/tablet) */}
      <header
        style={{
          backgroundColor: "var(--arena-surface)",
          borderColor: "var(--arena-border)",
        }}
        className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 sm:gap-4 border-b px-3 sm:px-5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-bold text-white">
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
                    total: activeQuestions.length,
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
              {t.arena.gameshowTag}
            </span>
          )}
          <h1 className="truncate text-sm sm:text-base font-bold lg:text-lg">
            {state.lessonTitle}
          </h1>
          {!isMemoryGame && !isOpenBoxGrid && currentQuestion.bnccCode && (
            <span
              className={`hidden shrink-0 rounded-md px-2.5 py-0.5 text-xs font-bold sm:inline-block ${
                theme === "dark"
                  ? "bg-indigo-950 text-indigo-200"
                  : "bg-indigo-100 text-indigo-900"
              }`}
            >
              {currentQuestion.bnccCode}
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

          {!isMemoryGame &&
            !isOpenBoxGrid &&
            !isWheelSpinScreen &&
            !isFlashCards &&
            (!isSpeakingCards || speakingUseTimer) &&
            state.phase === "QUESTION_ACTIVE" && (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span
                aria-label={t.arena.timeRemainingAria}
                className={`rounded-lg px-2.5 sm:px-3.5 py-1 font-mono text-base sm:text-lg font-extrabold ${
                  state.timeLeftSeconds <= 5
                    ? "bg-red-600 text-white"
                    : state.timeLeftSeconds <= 10
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-900 text-white"
                }`}
              >
                {state.timeLeftSeconds}s
              </span>
              <button
                type="button"
                onClick={() =>
                  dispatchAction({ type: "ADD_TIME", seconds: 15 })
                }
                title={t.arena.add15sTitle}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--arena-border)",
                  color: "var(--arena-muted)",
                }}
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => dispatchAction({ type: "TOGGLE_PAUSE" })}
                className="rounded-lg border px-2.5 sm:px-3 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--arena-border)",
                  color: "var(--arena-muted)",
                }}
              >
                {state.paused ? (
                  <>
                    <span className="sm:hidden">{t.arena.resumeMobile}</span>
                    <span className="hidden sm:inline">{t.arena.resumeDesktop}</span>
                  </>
                ) : (
                  t.arena.pauseLabel
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            aria-expanded={mobileControlsOpen}
            aria-controls="arena-secondary-controls"
            onClick={() => setMobileControlsOpen((prev) => !prev)}
            className="sm:hidden rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{
              borderColor: "var(--arena-border)",
              color: "var(--arena-muted)",
            }}
          >
            {t.arena.settingsMobileBtn}
          </button>

          <div
            id="arena-secondary-controls"
            style={{ borderColor: "var(--arena-border)" }}
            className={`${
              mobileControlsOpen
                ? "flex w-full border-t pt-2 sm:w-auto sm:border-t-0 sm:pt-0"
                : "hidden"
            } sm:flex flex-wrap items-center gap-2`}
          >
            <LanguageToggle />
            <button
              type="button"
              onClick={() =>
                setTheme((prevTheme) => (prevTheme === "light" ? "dark" : "light"))
              }
              title={t.arena.contrastTitle}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                borderColor: "var(--arena-border)",
                color: "var(--arena-muted)",
              }}
            >
              {theme === "light" ? t.arena.darkThemeBtn : t.arena.lightThemeBtn}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={t.arena.muteTitle}
              aria-pressed={muted}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                borderColor: "var(--arena-border)",
                color: "var(--arena-muted)",
              }}
            >
              {muted ? t.arena.soundMuted : t.arena.soundOn}
            </button>

            {canFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                title={t.arena.fullscreenTitle}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--arena-border)",
                  color: "var(--arena-muted)",
                }}
              >
                {t.arena.fullscreenBtn}
              </button>
            )}

            {state.phase !== "FINISHED" && (
              <>
                <button
                  type="button"
                  onClick={() => setBackToLobbyConfirmOpen(true)}
                  className={`min-h-[44px] inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                    theme === "dark"
                      ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                      : "border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  {t.arena.backToLobbyBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setEndConfirmOpen(true)}
                  className={`min-h-[44px] inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    theme === "dark"
                      ? "border-red-700/80 bg-red-950/70 text-red-200 hover:bg-red-900/70"
                      : "border-red-300 bg-red-50 text-red-800 hover:bg-red-100"
                  }`}
                >
                  {exitText.teacherEndMatchButton}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Stage (100% viewport without scroll on lg+) */}
      {isScoreboard && isGameshow && gameshowState?.pendingBonusRound ? (
        <GameshowBonusStage
          gameshow={gameshowState}
          teams={state.teams}
          nextQuestionNumber={state.currentQuestionIndex + 2}
          totalQuestions={activeQuestions.length}
          theme={theme}
          onPickCard={(cardId) =>
            dispatchAction({ type: "GAMESHOW_PICK_BONUS", cardId })
          }
          onContinue={() => dispatchAction({ type: "ADVANCE_STEP" })}
        />
      ) : isScoreboard ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-5 sm:gap-6 px-4 py-5 sm:px-8 sm:py-6 min-h-0">
          {isCollective ? (
            <>
              <h2 className="text-center text-2xl sm:text-3xl font-extrabold lg:text-4xl">
                {t.arena.collectiveScoreboardTitle}
              </h2>
              <div
                style={{
                  backgroundColor: "var(--arena-surface)",
                  borderColor: "var(--arena-border)",
                }}
                className="w-full max-w-2xl rounded-2xl border p-5 sm:p-6 text-center shadow-sm"
              >
                <p className="font-mono text-4xl sm:text-5xl font-black text-emerald-600">
                  {collectivePercent}%
                </p>
                <p className="mt-2 text-sm sm:text-base font-semibold">
                  {formatMessage(t.arena.collectiveScoreboardDetail, {
                    correct: collectiveCorrectTotal,
                    total: collectiveTotal,
                  })}
                </p>
                <progress
                  className="collective-progress mt-4"
                  max={100}
                  value={collectivePercent}
                  aria-label={t.arena.collectiveProgressAria}
                />
              </div>
            </>
          ) : (
            <>
              <h2 className="text-center text-2xl sm:text-3xl font-extrabold lg:text-4xl">
                {isGameshow
                  ? t.arena.gameshowScoreboardTitle
                  : t.arena.partialScoreboardTitle}
              </h2>
              <div className="grid w-full max-w-4xl gap-3 sm:grid-cols-2">
                {[...state.teams]
                  .sort((a, b) => b.score - a.score)
                  .map((team, rankIdx) => (
                    <div
                      key={team.id}
                      style={{
                        backgroundColor: "var(--arena-surface)",
                        borderColor: team.color,
                      }}
                      className="arena-motion flex items-center justify-between rounded-2xl border-l-8 px-4 sm:px-6 py-3.5 sm:py-4 shadow-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl sm:text-2xl font-black opacity-75">
                          #{rankIdx + 1}
                        </span>
                        <span className="truncate text-lg sm:text-xl font-bold">
                          {team.name}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xl sm:text-2xl font-black">
                        {formatNumber(team.score)} {t.common.pts}
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => dispatchAction({ type: "ADVANCE_STEP" })}
            className="min-h-[44px] inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-indigo-600 px-8 py-3.5 text-base sm:text-lg font-bold text-white shadow hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {t.arena.nextQuestionArrow}
          </button>
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-3 px-3 py-3 sm:px-6 sm:py-4 min-h-0">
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

          {/* Memory Game Board — replaces the whole question area */}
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

          {/* Open the Box Board — replaces the whole question area while picking */}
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

          {/* Tug of War Visual Rope Stage */}
          {isTugOfWar && state.teams.length >= 2 && (
            <TugOfWarStage
              leftTeam={state.teams[0]!}
              rightTeam={state.teams[1]!}
              tugOfWar={tugOfWar}
              isRevealed={isRevealed}
              theme={theme}
            />
          )}

          {/* Spin the Wheel Stage */}
          {isWheelSpinScreen && wheelState && (
            <SpinWheelStage
              wheel={wheelState}
              questions={activeQuestions}
              teams={state.teams}
              theme={theme}
              onSpinStart={() => dispatchAction({ type: "WHEEL_SPIN_START" })}
              onSpinComplete={() =>
                dispatchAction({ type: "WHEEL_SPIN_COMPLETE" })
              }
            />
          )}

          {/* Flash Cards Stage */}
          {isFlashCards && flashCardsState && currentQuestion && (
            <FlashCardsStage
              question={currentQuestion}
              flashCards={flashCardsState}
              totalQuestions={activeQuestions.length}
              theme={theme}
              showImage={showImage}
              onOpenZoom={() => setImageZoomOpen(true)}
              onImageError={() => setImageFailed(true)}
              onFlip={() => dispatchAction({ type: "FLASHCARD_FLIP" })}
              onMarkKnown={() => dispatchAction({ type: "FLASHCARD_MARK_KNOWN" })}
              onMarkReview={() =>
                dispatchAction({ type: "FLASHCARD_MARK_REVIEW" })
              }
              onUndo={() => dispatchAction({ type: "FLASHCARD_UNDO" })}
              onFinish={() => setEndConfirmOpen(true)}
            />
          )}

          {/* Speaking Cards Stage */}
          {isSpeakingCards && speakingState && currentQuestion && (
            <SpeakingCardsStage
              question={currentQuestion}
              speaking={speakingState}
              teams={state.teams}
              activeTeamId={activeTeam.id}
              timeLeftSeconds={state.timeLeftSeconds}
              theme={theme}
              showImage={showImage}
              onOpenZoom={() => setImageZoomOpen(true)}
              onImageError={() => setImageFailed(true)}
              onToggleHint={() => dispatchAction({ type: "SPEAKING_TOGGLE_HINT" })}
              onReturnCard={() => dispatchAction({ type: "SPEAKING_RETURN_CARD" })}
              onShuffleRemaining={() => dispatchAction({ type: "SPEAKING_SHUFFLE" })}
              onMarkResult={(outcome) =>
                dispatchAction({ type: "SPEAKING_MARK_RESULT", outcome })
              }
              onFinish={() => setEndConfirmOpen(true)}
            />
          )}

          {/* Team Selector & Wildcards Bar */}
          {!isCollective &&
            !isTugOfWar &&
            !isMemoryGame &&
            !isOpenTheBox &&
            !isWheel &&
            !isFlashCards &&
            !(isSpeakingCards && state.teams.length <= 1) && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div
                role="region"
                aria-label={t.arena.teamsRegionAria}
                className="flex max-w-full items-center gap-2 overflow-x-auto pb-1 snap-x snap-proximity"
              >
                {state.teams.map((team) => {
                  const isActive = team.id === state.activeTeamId;
                  const selectedOpt = state.selections[team.id];
                  const hasWildcard2x = state.doublePointsTeamIds.includes(team.id);
                  const bonusMult = isGameshow
                    ? (gameshowState?.multiplierByTeamId[team.id] ?? 1)
                    : 1;
                  const totalMult = (hasWildcard2x ? 2 : 1) * bonusMult;

                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() =>
                        dispatchAction({
                          type: "SET_ACTIVE_TEAM",
                          teamId: team.id,
                        })
                      }
                      style={{
                        borderColor: isActive ? team.color : "var(--arena-border)",
                        backgroundColor: isActive
                          ? team.color
                          : "var(--arena-surface)",
                        color: isActive ? "#FFFFFF" : "var(--arena-text)",
                      }}
                      className={`flex shrink-0 snap-start items-center gap-2 rounded-xl border-2 px-3.5 py-1.5 text-sm font-bold shadow-sm ${
                        isGameshow && isActive ? "gameshow-spotlight" : ""
                      }`}
                    >
                      <span>{team.name}</span>
                      <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-xs">
                        {formatNumber(team.score)}
                      </span>
                      {selectedOpt && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-xs font-black text-slate-900">
                          {selectedOpt}
                        </span>
                      )}
                      {totalMult > 1 && (
                        <span className="rounded bg-amber-300 px-1.5 py-0.5 text-xs font-black text-slate-950">
                          {totalMult}x
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {state.phase === "QUESTION_ACTIVE" && (
                <div className="flex flex-wrap items-center gap-2">
                  {state.turnMode === "turn_based" && state.teams.length >= 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatchAction({ type: "PICK_RANDOM_TEAM" })
                      }
                      className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold ${
                        theme === "dark"
                          ? "border-indigo-500/70 bg-indigo-950/80 text-indigo-100"
                          : "border-indigo-400 bg-indigo-50 text-indigo-950"
                      }`}
                    >
                      {t.arena.pickRandomTeam}
                    </button>
                  )}

                  {Boolean(state.selections[activeTeam.id]) && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatchAction({
                          type: "CLEAR_SELECTION",
                          teamId: activeTeam.id,
                        })
                      }
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        theme === "dark"
                          ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                          : "border-slate-400 bg-white text-slate-900 hover:bg-slate-100"
                      }`}
                    >
                      {formatMessage(t.arena.clearSelectionTeam, {
                        team: activeTeam.name,
                      })}
                    </button>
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
                      <button
                        type="button"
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
                        className={`min-h-[44px] sm:min-h-0 rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold disabled:opacity-40 ${
                          theme === "dark"
                            ? "border-amber-500/80 bg-amber-950/70 text-amber-200"
                            : "border-amber-500 bg-amber-100 text-amber-950"
                        }`}
                      >
                        {formatMessage(t.arena.wildcard5050, {
                          team: activeTeam.name,
                        })}
                      </button>
                      <button
                        type="button"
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
                        className={`min-h-[44px] sm:min-h-0 rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold disabled:opacity-40 ${
                          theme === "dark"
                            ? "border-purple-500/80 bg-purple-950/70 text-purple-200"
                            : "border-purple-500 bg-purple-100 text-purple-950"
                        }`}
                      >
                        {formatMessage(t.arena.wildcard2x, {
                          team: activeTeam.name,
                        })}
                      </button>
                      {isGameshow && (
                        <button
                          type="button"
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
                          className={`min-h-[44px] sm:min-h-0 rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold disabled:opacity-40 ${
                            theme === "dark"
                              ? "border-cyan-500/80 bg-cyan-950/70 text-cyan-200"
                              : "border-cyan-600 bg-cyan-50 text-cyan-950"
                          }`}
                        >
                          {formatMessage(t.arena.wildcardExtraTime, {
                            team: activeTeam.name,
                          })}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Prompt + Optional Slide Image */}
          {!isMemoryGame &&
            !isOpenBoxGrid &&
            !isWheelSpinScreen &&
            !isSpeakingCards &&
            !isFlashCards && (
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
                <p className="mb-2 inline-block rounded-lg bg-amber-500/20 px-3 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
                  {formatMessage(t.arena.openBoxBonus200, {
                    box: activeOpenBox.boxNumber,
                  })}
                </p>
              )}
              {isOpenTheBox && activeOpenBox?.bonusType === "double" && (
                <p className="mb-2 inline-block rounded-lg bg-purple-500/20 px-3 py-1 text-xs font-extrabold text-purple-800 dark:bg-purple-400/20 dark:text-purple-200">
                  {formatMessage(t.arena.openBoxBonusDouble, {
                    box: activeOpenBox.boxNumber,
                  })}
                </p>
              )}
              {isWheel && (
                <p
                  style={{ borderColor: activeTeam.color }}
                  className="mb-2 inline-flex items-center gap-2 rounded-lg border-l-4 bg-indigo-500/15 px-3 py-1 text-xs font-extrabold"
                >
                  {formatMessage(t.arena.wheelTurnOf, {
                    team: activeTeam.name,
                    score: formatNumber(activeTeam.score),
                  })}
                </p>
              )}
              <p
                className={`font-extrabold leading-snug ${
                  isTugOfWar
                    ? "text-base sm:text-xl lg:text-2xl xl:text-[26px]"
                    : "text-lg sm:text-2xl lg:text-[30px] xl:text-[34px]"
                }`}
              >
                {hideUnjumbleLiteralPrompt
                  ? t.arena.unjumbleOrderPrompt
                  : currentQuestion.prompt}
              </p>

              {isRevealed && (
                <div
                  className={`mt-3 rounded-xl border px-3.5 py-2.5 sm:px-4 ${
                    theme === "dark"
                      ? "border-emerald-500/70 bg-emerald-950/80 text-emerald-100"
                      : "border-emerald-400 bg-emerald-50 text-emerald-950"
                  }`}
                >
                  <p className="text-xs sm:text-sm font-extrabold">
                    {formatMessage(t.arena.explanationHeading, {
                      answer:
                        isAnagram && anagramState
                          ? anagramState.targetText
                          : isUnjumble && unjumbleState
                            ? tokenizeUnjumbleSentence(
                                unjumbleState.targetSentence,
                              ).join(" ")
                            : currentQuestion.correctOptionId,
                    })}
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium">
                    {currentQuestion.explanation ?? t.arena.explanationFallback}
                  </p>
                </div>
              )}
            </div>

            {showImage && (
              <button
                type="button"
                onClick={() => setImageZoomOpen(true)}
                aria-label={t.arena.zoomImageAria}
                className="group relative flex h-44 md:h-full max-h-44 md:max-h-56 w-full md:w-72 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentQuestion.imageUrl}
                  alt={t.arena.zoomImageAlt}
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-contain transition group-hover:scale-[1.02]"
                />
                <span className="absolute right-2 bottom-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
                  {t.arena.zoomBadge}
                </span>
              </button>
            )}
          </section>
          )} {/* end !isMemoryGame prompt section */}

          {/* Options Grid: Anagram Board, Unjumble Board, Tug of War, or shared 2x2 grid */}
          {!isMemoryGame &&
            !isOpenBoxGrid &&
            !isWheelSpinScreen &&
            !isSpeakingCards &&
            !isFlashCards &&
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
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 lg:flex-1 min-h-0">
            {currentQuestion.options.map((option) => {
              const spec = OPTION_PALETTE[option.id];
              const usesDarkOptionText = spec.text === "#0F172A";
              const isEliminated = state.eliminatedOptionIds.includes(
                option.id,
              );
              const isCorrect = option.id === currentQuestion.correctOptionId;
              const isClassPicked =
                isCollective && collectiveSelectedOption === option.id;
              const teamsPickingThis = isCollective
                ? []
                : state.teams.filter(
                    (t) => state.selections[t.id] === option.id,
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
                    borderColor:
                      isRevealed && isCorrect
                        ? usesDarkOptionText
                          ? "#0F172A"
                          : "#FACC15"
                        : spec.border,
                    color: spec.text,
                  }}
                  className={`arena-motion arena-option-btn select-none flex items-center justify-between gap-3 sm:gap-4 rounded-2xl border-4 px-4 py-3 sm:px-5 text-left shadow-sm transition ${
                    isEliminated ? "opacity-25 line-through" : ""
                  } ${
                    isRevealed && !isCorrect ? "opacity-45" : ""
                  } ${
                    isRevealed && isCorrect
                      ? usesDarkOptionText
                        ? theme === "dark"
                          ? "ring-4 ring-white shadow-lg"
                          : "ring-4 ring-slate-950 shadow-lg"
                        : "ring-4 ring-yellow-300 shadow-lg"
                      : ""
                  } ${
                    !isRevealed && isClassPicked
                      ? usesDarkOptionText
                        ? "ring-4 ring-slate-950"
                        : "ring-4 ring-white"
                      : ""
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        usesDarkOptionText ? "bg-slate-950/15" : "bg-black/25"
                      }`}
                    >
                      <OptionShapeIcon shape={spec.shape} className="h-6 w-6" />
                    </span>
                    <span className="text-xl font-black shrink-0">
                      {option.id}
                    </span>
                    <span className="sm:line-clamp-2 text-base sm:text-lg font-bold lg:text-xl">
                      {option.text}
                    </span>
                  </div>

                  {isClassPicked && (
                    <span className="shrink-0 rounded-md border-2 border-white bg-slate-950/85 px-2.5 py-1 text-xs font-extrabold text-white shadow-sm">
                      {t.arena.classAnswerTag}
                    </span>
                  )}

                  {teamsPickingThis.length > 0 && (
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      {teamsPickingThis.map((pickingTeam) => (
                        <span
                          key={pickingTeam.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/20 bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-950 shadow-sm"
                        >
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: pickingTeam.color }}
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                          />
                          {pickingTeam.name.replace(/^(Equipe|Team)\s+/i, "")}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
            </section>
          ))} {/* end !isMemoryGame options section */}

          {/* Bottom Controls */}
          <footer
            style={{
              backgroundColor: "var(--arena-bg)",
              borderColor: "var(--arena-border)",
            }}
            className="sticky bottom-0 z-10 lg:static flex shrink-0 flex-wrap items-center justify-between gap-2 sm:gap-4 border-t lg:border-t-0 py-2.5 lg:py-0 lg:pt-1 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
          >
            <p
              style={{ color: "var(--arena-muted)" }}
              className="pointer-fine-only text-xs font-medium"
            >
              {isMemoryGame
                ? t.arena.hintMemory
                : isOpenBoxGrid
                  ? t.arena.hintOpenBox
                  : isWheelSpinScreen
                    ? t.arena.hintWheel
                    : isTugOfWar
                      ? formatMessage(t.arena.hintTug, {
                          team1:
                            state.teams[0]?.name ?? t.arena.tugTeam1Fallback,
                          team2:
                            state.teams[1]?.name ?? t.arena.tugTeam2Fallback,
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
                        : memoryBoard?.hidePending
                          ? t.arena.footerMemoryPending
                          : t.arena.footerMemoryFindPairs}
              </span>
            ) : state.phase === "QUESTION_ACTIVE" ? (
              <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
                {isCollective && collectiveSelectedOption && (
                  <button
                    type="button"
                    onClick={() => dispatchAction({ type: "CLEAR_SELECTION" })}
                    className={`min-h-[44px] inline-flex items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                      theme === "dark"
                        ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                        : "border-slate-400 bg-white text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    {t.arena.clearSelectionBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dispatchAction({ type: "REVEAL_ANSWER" })}
                  className="min-h-[44px] inline-flex flex-1 sm:flex-initial items-center justify-center rounded-xl bg-slate-900 px-6 py-2.5 text-center text-sm font-bold text-white shadow hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {isTugOfWar || isAnagram
                    ? t.arena.revealAnswer
                    : t.arena.revealAnswerShortcut}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => dispatchAction({ type: "ADVANCE_STEP" })}
                className="min-h-[44px] inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-indigo-600 px-6 py-2.5 text-center text-sm font-bold text-white shadow hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                {tugKnockoutReached ||
                (isOpenTheBox && openBoxRemainingClosed <= 1) ||
                isLastWheelTurn ||
                (!isWheel &&
                  state.currentQuestionIndex >= activeQuestions.length - 1)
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
                        gameshowState &&
                        gameshowState.bonusInterval > 0 &&
                        (state.currentQuestionIndex + 1) %
                          gameshowState.bonusInterval ===
                          0
                      ? t.arena.openBonusRoundBtn
                      : t.arena.seeScoreboardBtn}
              </button>
            )}
          </footer>
        </main>
      )}

      {showImage && (
        <dialog
          ref={zoomDialogRef}
          aria-labelledby="zoom-image-title"
          {...({ closedby: "any" } as Record<string, string>)}
          className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-full max-w-5xl rounded-2xl border border-slate-300 bg-slate-950 p-3 sm:p-4 text-white shadow-2xl backdrop:bg-slate-950/80"
        >
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="zoom-image-title" className="text-sm font-bold">
              {t.arena.zoomDialogTitle}
            </h2>
            <button
              type="button"
              onClick={() => zoomDialogRef.current?.close()}
              className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-slate-200"
            >
              {t.arena.zoomCloseEsc}
            </button>
          </div>
          <div className="flex max-h-[78dvh] items-center justify-center overflow-hidden rounded-xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentQuestion.imageUrl}
              alt={t.arena.zoomExpandedAlt}
              className="max-h-[74dvh] w-auto max-w-full object-contain"
            />
          </div>
        </dialog>
      )}

      <dialog
        ref={endDialogRef}
        aria-labelledby="arena-end-match-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="missed-modal m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <h2
          id="arena-end-match-title"
          className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
        >
          {exitText.teacherEndConfirmTitle}
        </h2>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          {exitText.teacherEndConfirmBodyBoard}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={closeEndConfirm}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            {exitText.teacherEndCancelAction}
          </button>
          {state.phase === "QUESTION_ACTIVE" &&
            !state.paused &&
            state.dynamic !== "memory_game" &&
            !isOpenBoxGrid && (
              <button
                type="button"
                onClick={() => {
                  dispatchAction({ type: "TOGGLE_PAUSE" });
                  closeEndConfirm();
                }}
                className="min-h-[44px] rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-200"
              >
                {exitText.teacherPauseInsteadButton}
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              closeEndConfirm();
              dispatchAction({ type: "FINISH_GAME" });
            }}
            className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-500"
          >
            {exitText.teacherEndConfirmAction}
          </button>
        </div>
      </dialog>

      <dialog
        ref={backToLobbyDialogRef}
        aria-labelledby="arena-back-lobby-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="missed-modal m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <h2
          id="arena-back-lobby-title"
          className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
        >
          {t.arena.backToLobbyConfirmTitle}
        </h2>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          {t.arena.backToLobbyConfirmBody}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={closeBackToLobbyConfirm}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            {t.arena.backToLobbyCancelAction}
          </button>
          <button
            type="button"
            onClick={handleConfirmBackToLobby}
            className="min-h-[44px] rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {t.arena.backToLobbyConfirmAction}
          </button>
        </div>
      </dialog>
    </div>
  );
}
