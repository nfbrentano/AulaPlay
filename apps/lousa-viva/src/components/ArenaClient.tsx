"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicGameSession } from "@lousa-viva/contracts";
import {
  buildGameSessionSummary,
  createInitialMatchState,
  gameReducer,
  getActiveQuestions,
  getCollectiveSelectedOption,
  getCurrentQuestion,
  getGameshowState,
  getActiveOpenBox,
  getMemoryBoard,
  getOpenBoxBoard,
  getTugOfWarState,
  mapArenaKeyToCommand,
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
  playWildcardSound,
} from "@/lib/sound-effects";
import { useAuth } from "@/components/AuthProvider";
import { buildApiUrl, shouldUseClientSideIngest } from "@/lib/client-ingest";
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

  const [state, setState] = useState<MatchState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [imageFailed, setImageFailed] = useState(false);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const closeImageZoom = useCallback(() => {
    setImageZoomOpen(false);
  }, []);

  useAccessibleDialog(zoomDialogRef, imageZoomOpen, closeImageZoom);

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

  // 1-second question countdown timer (purely local / offline; not used in memory_game)
  useEffect(() => {
    if (
      !state ||
      state.phase !== "QUESTION_ACTIVE" ||
      state.paused ||
      state.dynamic === "memory_game" ||
      (state.dynamic === "open_the_box" &&
        (state.openBoxBoard?.activeBoxNumber ?? null) === null)
    ) {
      return;
    }
    const interval = setInterval(() => {
      setState((prev) => (prev ? gameReducer(prev, { type: "TICK_TIMER" }) : prev));
    }, 1000);
    return () => clearInterval(interval);
  }, [state?.phase, state?.paused, state?.dynamic, state?.openBoxBoard?.activeBoxNumber]); // eslint-disable-line react-hooks/exhaustive-deps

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
      } else if (action.type === "OPEN_BOX_SELECT") {
        playWildcardSound(muted);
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
      if (!state) return;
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
            Partida não encontrada
          </h1>
          <Link
            href="/"
            className="touch-target mt-4 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Voltar ao início
          </Link>
        </div>
      </main>
    );
  }

  if (!state || !currentQuestion) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
        <progress aria-label="Carregando arena" className="loading-spinner" />
      </main>
    );
  }

  const activeQuestions = getActiveQuestions(state.questions);
  const isCollective = state.dynamic === "collective_challenge";
  const isTugOfWar = state.dynamic === "tug_of_war";
  const isMemoryGame = state.dynamic === "memory_game";
  const isGameshow = state.dynamic === "gameshow_quiz";
  const isOpenTheBox = state.dynamic === "open_the_box";
  const memoryBoard = isMemoryGame ? getMemoryBoard(state) : null;
  const openBoxBoard = isOpenTheBox ? getOpenBoxBoard(state) : null;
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
              ? `Abrir a Caixa · ${openBoxBoard.boxes.filter((box) => box.opened).length}/${openBoxBoard.boxes.length} abertas`
              : isMemoryGame && memoryBoard
                ? `Memória · ${memoryBoard.matchedPairIds.length}/${memoryBoard.cards.length / 2} pares`
                : `Questão ${state.currentQuestionIndex + 1}/${activeQuestions.length}`}
          </span>
          {isGameshow && (
            <span
              className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black uppercase tracking-wide ${
                theme === "dark"
                  ? "border-amber-400/70 bg-amber-950/70 text-amber-200"
                  : "border-amber-500 bg-amber-100 text-amber-950"
              }`}
            >
              ★ Gameshow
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
              Meta 80% · Turma: {collectivePercent}%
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
                ? "Rodada Bônus após esta questão!"
                : `Bônus em ${gameshowQuestionsUntilBonus} questões`}
            </span>
          )}

          {!isMemoryGame && !isOpenBoxGrid && state.phase === "QUESTION_ACTIVE" && (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span
                aria-label="Tempo restante"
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
                title="Adicionar 15 segundos ao cronômetro"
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
                    <span className="sm:hidden">Retomar</span>
                    <span className="hidden sm:inline">Retomar (Espaço)</span>
                  </>
                ) : (
                  "Pausar"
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
            Ajustes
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
            <button
              type="button"
              onClick={() =>
                setTheme((t) => (t === "light" ? "dark" : "light"))
              }
              title="Alternar contraste claro/escuro"
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                borderColor: "var(--arena-border)",
                color: "var(--arena-muted)",
              }}
            >
              {theme === "light" ? "Tema Escuro" : "Tema Claro"}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title="Silenciar ou ativar sons (M)"
              aria-pressed={muted}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                borderColor: "var(--arena-border)",
                color: "var(--arena-muted)",
              }}
            >
              {muted ? "Som: Mudo (M)" : "Som: Ligado (M)"}
            </button>

            {canFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Tela cheia (F)"
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: "var(--arena-border)",
                  color: "var(--arena-muted)",
                }}
              >
                Tela Cheia (F)
              </button>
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
                Progresso Coletivo da Turma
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
                  {collectiveCorrectTotal} de {collectiveTotal} questões
                  respondidas corretamente · Meta cooperativa: 80%
                </p>
                <progress
                  className="collective-progress mt-4"
                  max={100}
                  value={collectivePercent}
                  aria-label="Progresso coletivo de acertos da turma"
                />
              </div>
            </>
          ) : (
            <>
              <h2 className="text-center text-2xl sm:text-3xl font-extrabold lg:text-4xl">
                {isGameshow ? "★ Placar do Auditório ★" : "Placar Parcial"}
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
                        {team.score} pts
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => dispatchAction({ type: "ADVANCE_STEP" })}
            className="w-full sm:w-auto rounded-xl bg-indigo-600 px-8 py-3.5 text-base sm:text-lg font-bold text-white shadow hover:bg-indigo-500"
          >
            Próxima Questão (→)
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

          {/* Team Selector & Wildcards Bar */}
          {!isCollective && !isTugOfWar && !isMemoryGame && !isOpenTheBox && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div
                role="region"
                aria-label="Equipes"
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
                        {team.score}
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
                      Sortear equipe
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
                      Limpar seleção ({activeTeam.name})
                    </button>
                  )}

                  {(state.dynamic === "team_battle" || isGameshow) && (
                    <>
                      {isGameshow && gameshowActiveMultiplier > 1 && (
                        <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                          Multiplicador {gameshowActiveMultiplier}x ativo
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
                        Curinga 50/50 ({activeTeam.name})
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
                        Curinga 2x Pontos ({activeTeam.name})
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
                          +15s Tempo Extra ({activeTeam.name})
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Prompt + Optional Slide Image */}
          {!isMemoryGame && !isOpenBoxGrid && (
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
                  🎁 Caixa {activeOpenBox.boxNumber} · Bônus +200 pontos
                </p>
              )}
              {isOpenTheBox && activeOpenBox?.bonusType === "double" && (
                <p className="mb-2 inline-block rounded-lg bg-purple-500/20 px-3 py-1 text-xs font-extrabold text-purple-800 dark:bg-purple-400/20 dark:text-purple-200">
                  🎁 Caixa {activeOpenBox.boxNumber} · Bônus 2x pontos
                </p>
              )}
              <p
                className={`font-extrabold leading-snug ${
                  isTugOfWar
                    ? "text-base sm:text-xl lg:text-2xl xl:text-[26px]"
                    : "text-lg sm:text-2xl lg:text-[30px] xl:text-[34px]"
                }`}
              >
                {currentQuestion.prompt}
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
                    Por que esta é a resposta? (Correta:{" "}
                    {currentQuestion.correctOptionId})
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium">
                    {currentQuestion.explanation ??
                      "Resposta correta destacada conforme o conteúdo da aula."}
                  </p>
                </div>
              )}
            </div>

            {showImage && (
              <button
                type="button"
                onClick={() => setImageZoomOpen(true)}
                aria-label="Ampliar ilustração da questão"
                className="group relative flex h-44 md:h-full max-h-44 md:max-h-56 w-full md:w-72 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentQuestion.imageUrl}
                  alt="Ilustração da questão"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-contain transition group-hover:scale-[1.02]"
                />
                <span className="absolute right-2 bottom-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
                  Ampliar
                </span>
              </button>
            )}
          </section>
          )} {/* end !isMemoryGame prompt section */}

          {/* Options Grid: Side-by-side dual panels for Tug of War, or shared 2x2 grid */}
          {!isMemoryGame && !isOpenBoxGrid && (isTugOfWar && state.teams.length >= 2 ? (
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
                      Resposta da Turma
                    </span>
                  )}

                  {teamsPickingThis.length > 0 && (
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      {teamsPickingThis.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/20 bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-950 shadow-sm"
                        >
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: t.color }}
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                          />
                          {t.name.replace(/^Equipe\s+/i, "")}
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
              {isMemoryGame ? (
                <>
                  Clique ou toque em dois cards para formar pares ·{" "}
                  <code>M</code> mudo · <code>F</code> tela cheia
                </>
              ) : isOpenBoxGrid ? (
                <>
                  Toque ou clique em uma caixa numerada para revelar a pergunta
                  (também <code>1–9</code>) · <code>M</code> mudo ·{" "}
                  <code>F</code> tela cheia
                </>
              ) : isTugOfWar ? (
                <>
                  Atalhos: <code>1–4</code> ({state.teams[0]?.name}) ·{" "}
                  <code>7–0</code> ou <code>Q/W/E/R</code> ({state.teams[1]?.name}) ·{" "}
                  <code>Espaço</code> pausar · <code>→</code> avançar ·{" "}
                  <code>M</code> mudo · <code>F</code> tela cheia
                </>
              ) : (
                <>
                  Atalhos: <code>1–4</code>{" "}
                  {isCollective
                    ? "marcar resposta da turma"
                    : `marcar para ${activeTeam.name}`}{" "}
                  · <code>Espaço</code> pausar/revelar · <code>→</code> avançar ·{" "}
                  <code>M</code> mudo · <code>F</code> tela cheia
                </>
              )}
            </p>

            {isMemoryGame || isOpenBoxGrid ? (
              <span
                style={{ color: "var(--arena-muted)" }}
                className="text-xs font-semibold"
              >
                {isOpenBoxGrid
                  ? "Escolha o número da caixa que a turma vai abrir 🎁"
                  : memoryBoard?.hidePending
                    ? "Aguarde os cards virarem de volta…"
                    : "Encontre todos os pares pergunta ↔ resposta"}
              </span>
            ) : state.phase === "QUESTION_ACTIVE" ? (
              <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
                {isCollective && collectiveSelectedOption && (
                  <button
                    type="button"
                    onClick={() => dispatchAction({ type: "CLEAR_SELECTION" })}
                    className={`rounded-xl border px-4 py-2.5 text-sm font-bold ${
                      theme === "dark"
                        ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                        : "border-slate-400 bg-white text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    Limpar seleção
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dispatchAction({ type: "REVEAL_ANSWER" })}
                  className="flex-1 sm:flex-initial rounded-xl bg-slate-900 px-6 py-2.5 text-center text-sm font-bold text-white shadow hover:bg-slate-800"
                >
                  {isTugOfWar ? "Revelar Gabarito" : "Revelar Gabarito (Espaço)"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => dispatchAction({ type: "ADVANCE_STEP" })}
                className="w-full sm:w-auto rounded-xl bg-indigo-600 px-6 py-2.5 text-center text-sm font-bold text-white shadow hover:bg-indigo-500"
              >
                {tugKnockoutReached ||
                (isOpenTheBox && openBoxRemainingClosed <= 1) ||
                state.currentQuestionIndex >= activeQuestions.length - 1
                  ? isCollective
                    ? "Ver Resultado da Turma (→)"
                    : isTugOfWar
                      ? "Ver Campeão e Resultados (→)"
                      : "Ver Pódio e Resultados (→)"
                  : isCollective || isTugOfWar
                    ? "Próxima Questão (→)"
                    : isOpenTheBox
                      ? "Voltar às Caixas (→)"
                      : isGameshow &&
                        gameshowState &&
                        gameshowState.bonusInterval > 0 &&
                        (state.currentQuestionIndex + 1) %
                          gameshowState.bonusInterval ===
                          0
                      ? "Abrir Rodada Bônus (→)"
                      : "Ver Placar (→)"}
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
              Visualização ampliada da ilustração
            </h2>
            <button
              type="button"
              onClick={() => zoomDialogRef.current?.close()}
              className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-slate-200"
            >
              Fechar (Esc)
            </button>
          </div>
          <div className="flex max-h-[78dvh] items-center justify-center overflow-hidden rounded-xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentQuestion.imageUrl}
              alt="Ilustração da questão ampliada"
              className="max-h-[74dvh] w-auto max-w-full object-contain"
            />
          </div>
        </dialog>
      )}
    </div>
  );
}
