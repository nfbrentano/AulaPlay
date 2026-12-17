"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  GameSessionPlayerRanking,
  OptionId,
  PublicGameSession,
} from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import {
  buildLiveRoomSummary,
  computeLiveAnswerScore,
  createEmptyDistribution,
  generateLiveRoomQrSvg,
  kickLiveRoomPlayer,
  loadLiveRoomHostPayload,
  saveLiveRoomHostPayload,
  subscribeToLiveRoom,
  subscribeToLiveRoomAnswers,
  subscribeToLiveRoomPlayers,
  toLiveRoomCurrentQuestion,
  updateLiveRoomHostState,
  updateLiveRoomPlayerScore,
  type LiveRoomAnswerDoc,
  type LiveRoomDoc,
  type LiveRoomHostPayload,
  type LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";
import { loadMatchState, saveMatchSummary } from "@/lib/match-storage";
import { OPTION_PALETTE } from "@/lib/option-palette";
import { buildPlayerRankings } from "@/lib/pedagogical-report";
import { resolveQrLiveDeck } from "@/lib/realtime-client";
import { playFinishSound, playRevealSound } from "@/lib/sound-effects";
import { loadTeacherSession, saveTeacherSession } from "@/lib/teacher-firestore";
import { OptionShapeIcon } from "./OptionShapeIcon";

interface QrLiveArenaClientProps {
  sessionId: string;
  pin: string;
  initialSession: PublicGameSession | null;
}

export function QrLiveArenaClient({
  sessionId,
  pin,
  initialSession,
}: QrLiveArenaClientProps) {
  const router = useRouter();
  const { user } = useAuth();

  const [hostPayload, setHostPayload] = useState<LiveRoomHostPayload | null>(
    null,
  );
  const [room, setRoom] = useState<LiveRoomDoc | null>(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [players, setPlayers] = useState<LiveRoomPlayerDoc[]>([]);
  const [answers, setAnswers] = useState<LiveRoomAnswerDoc[]>([]);
  const [qrSvg, setQrSvg] = useState<string>("");
  const [joinUrl, setJoinUrl] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [busyAction, setBusyAction] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const gradedSelfPacedIdsRef = useRef<Set<string>>(new Set());
  const autoRevealedQuestionRef = useRef<string | null>(null);
  const finishingRef = useRef(false);

  // Build QR code locally for display in Lobby / modal
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/j/${pin}`;
    setJoinUrl(url);
    void generateLiveRoomQrSvg(url)
      .then((svg) => setQrSvg(svg))
      .catch(() => {});
  }, [pin]);

  // Hydrate host payload (contains correctOptionId & explanations on teacher side only)
  useEffect(() => {
    const localHost = loadLiveRoomHostPayload(pin);
    if (localHost && localHost.questions.length > 0) {
      setHostPayload(localHost);
      return;
    }

    let cancelled = false;
    void (async () => {
      const match = loadMatchState(sessionId);
      let deck = resolveQrLiveDeck({ initialSession, matchState: match });
      if (!deck && user?.uid) {
        const saved = await loadTeacherSession(user.uid, sessionId).catch(
          () => null,
        );
        if (!cancelled && saved?.session) {
          deck = saved.session.gameDeck;
        }
      }

      if (cancelled) return;
      if (deck && deck.questions.length > 0) {
        const rebuilt: LiveRoomHostPayload = {
          pin,
          sessionId,
          deckId: deck.deckId,
          lessonId: deck.lessonId,
          title: deck.title,
          ...(deck.metadata.subject ? { subject: deck.metadata.subject } : {}),
          ...(deck.metadata.grade ? { grade: deck.metadata.grade } : {}),
          bnccCodes: deck.metadata.bnccCodes,
          pacingMode: room?.pacingMode ?? "live_sync",
          allowCustomName: room?.allowCustomName ?? false,
          totalGames: room?.totalGames ?? 1,
          questions: deck.questions,
          startedAtMs: Date.now(),
        };
        saveLiveRoomHostPayload(rebuilt);
        setHostPayload(rebuilt);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialSession, pin, room?.allowCustomName, room?.pacingMode, room?.totalGames, sessionId, user?.uid]);

  // Subscribe to Firestore live room, players, and answers
  useEffect(() => {
    const unsubRoom = subscribeToLiveRoom(
      pin,
      (nextRoom) => {
        setRoom(nextRoom);
        setRoomLoaded(true);
      },
      () => {
        setLoadError("Não foi possível sincronizar a sala no Firestore.");
        setRoomLoaded(true);
      },
    );

    const unsubPlayers = subscribeToLiveRoomPlayers(pin, (nextPlayers) => {
      setPlayers(nextPlayers);
    });

    const unsubAnswers = subscribeToLiveRoomAnswers(pin, (nextAnswers) => {
      setAnswers(nextAnswers);
    });

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubAnswers();
    };
  }, [pin]);

  const activePlayers = useMemo(
    () => players.filter((p) => !p.kicked),
    [players],
  );

  const liveRankings: GameSessionPlayerRanking[] = useMemo(
    () =>
      buildPlayerRankings(
        activePlayers.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          answeredCount: p.answeredCount,
          totalResponseMs: p.totalResponseMs,
        })),
      ),
    [activePlayers],
  );

  // Sync playerCount in room document when players join/leave in LOBBY
  useEffect(() => {
    if (!room || room.phase === "FINISHED") return;
    if (room.playerCount === activePlayers.length) return;
    void updateLiveRoomHostState(pin, {
      playerCount: activePlayers.length,
    }).catch(() => {});
  }, [activePlayers.length, pin, room]);

  // Live distribution sync for live_sync QUESTION_ACTIVE
  useEffect(() => {
    if (
      !room ||
      room.phase !== "QUESTION_ACTIVE" ||
      room.pacingMode !== "live_sync" ||
      !room.currentQuestion
    ) {
      return;
    }

    const qId = room.currentQuestion.id;
    const dist = createEmptyDistribution();
    const activeIds = new Set(activePlayers.map((p) => p.playerId));
    const answeredPlayers = new Set<string>();

    for (const ans of answers) {
      if (ans.questionId === qId && activeIds.has(ans.playerId)) {
        if (!answeredPlayers.has(ans.playerId)) {
          answeredPlayers.add(ans.playerId);
          dist[ans.optionId] = (dist[ans.optionId] ?? 0) + 1;
        }
      }
    }

    const changed =
      answeredPlayers.size !== room.answeredCount ||
      dist.A !== room.distribution.A ||
      dist.B !== room.distribution.B ||
      dist.C !== room.distribution.C ||
      dist.D !== room.distribution.D;

    if (changed) {
      void updateLiveRoomHostState(pin, {
        distribution: dist,
        answeredCount: answeredPlayers.size,
      }).catch(() => {});
    }
  }, [activePlayers, answers, pin, room]);

  // Self-paced instant host grading whenever new student answers arrive
  useEffect(() => {
    if (
      !room ||
      !hostPayload ||
      room.pacingMode !== "self_paced" ||
      room.phase === "LOBBY" ||
      room.phase === "FINISHED"
    ) {
      return;
    }

    const questionById = new Map(
      hostPayload.questions.map((q) => [q.id, q]),
    );
    const playerById = new Map(activePlayers.map((p) => [p.playerId, p]));

    const ungradedByPlayer = new Map<string, LiveRoomAnswerDoc[]>();
    for (const ans of answers) {
      if (gradedSelfPacedIdsRef.current.has(ans.answerId)) continue;
      if (!playerById.has(ans.playerId)) continue;
      if (!questionById.has(ans.questionId)) continue;
      const list = ungradedByPlayer.get(ans.playerId) ?? [];
      list.push(ans);
      ungradedByPlayer.set(ans.playerId, list);
    }

    if (ungradedByPlayer.size === 0) return;

    void (async () => {
      for (const [playerId, pendingAnswers] of ungradedByPlayer.entries()) {
        const player = playerById.get(playerId);
        if (!player) continue;

        let score = player.score;
        let correctCount = player.correctCount;
        let answeredCount = player.answeredCount;
        let streak = player.streak;
        let totalResponseMs = player.totalResponseMs;
        let lastFeedback = player.lastFeedback;

        pendingAnswers.sort((a, b) => a.submittedAtMs - b.submittedAtMs);
        for (const ans of pendingAnswers) {
          gradedSelfPacedIdsRef.current.add(ans.answerId);
          const q = questionById.get(ans.questionId);
          if (!q) continue;

          const isCorrect = ans.optionId === q.correctOptionId;
          const nextStreak = isCorrect ? streak + 1 : 0;
          const pointsEarned = computeLiveAnswerScore({
            isCorrect,
            basePoints: q.points,
            responseMs: ans.responseMs,
            timeLimitSeconds: q.timeLimitSeconds,
            nextStreak,
          });

          score += pointsEarned;
          if (isCorrect) correctCount += 1;
          answeredCount += 1;
          streak = nextStreak;
          totalResponseMs += ans.responseMs;
          lastFeedback = {
            questionId: q.id,
            isCorrect,
            pointsEarned,
            correctOptionId: q.correctOptionId,
            ...(q.explanation ? { explanation: q.explanation } : {}),
          };
        }

        await updateLiveRoomPlayerScore({
          pin,
          playerId,
          score,
          correctCount,
          answeredCount,
          streak,
          totalResponseMs,
          lastFeedback,
        }).catch(() => {});
      }
    })();
  }, [activePlayers, answers, hostPayload, pin, room]);

  // Keep live rankings synced in self_paced mode
  useEffect(() => {
    if (!room || room.pacingMode !== "self_paced" || room.phase === "FINISHED") {
      return;
    }
    const currentStr = JSON.stringify(room.rankings);
    const nextStr = JSON.stringify(liveRankings);
    if (currentStr !== nextStr) {
      void updateLiveRoomHostState(pin, {
        rankings: liveRankings,
      }).catch(() => {});
    }
  }, [liveRankings, pin, room]);

  const handleRevealCurrent = useCallback(async () => {
    if (!room || !hostPayload || busyAction) return;
    const hostQ = hostPayload.questions[room.currentQuestionIndex];
    if (!hostQ) return;

    setBusyAction(true);
    try {
      const startedAtMs = room.currentQuestion?.startedAtMs ?? Date.now();
      const answersByPlayer = new Map<string, LiveRoomAnswerDoc>();
      for (const ans of answers) {
        if (ans.questionId === hostQ.id) {
          answersByPlayer.set(ans.playerId, ans);
        }
      }

      const dist = createEmptyDistribution();
      const updatedPlayersForRanking: LiveRoomPlayerDoc[] = [];

      for (const player of activePlayers) {
        const ans = answersByPlayer.get(player.playerId);
        if (!ans) {
          updatedPlayersForRanking.push({ ...player, streak: 0 });
          await updateLiveRoomPlayerScore({
            pin,
            playerId: player.playerId,
            score: player.score,
            correctCount: player.correctCount,
            answeredCount: player.answeredCount,
            streak: 0,
            totalResponseMs: player.totalResponseMs,
            lastFeedback: {
              questionId: hostQ.id,
              isCorrect: false,
              pointsEarned: 0,
              correctOptionId: hostQ.correctOptionId,
              ...(hostQ.explanation ? { explanation: hostQ.explanation } : {}),
            },
          }).catch(() => {});
          continue;
        }

        dist[ans.optionId] = (dist[ans.optionId] ?? 0) + 1;
        const isCorrect = ans.optionId === hostQ.correctOptionId;
        const nextStreak = isCorrect ? player.streak + 1 : 0;
        const pointsEarned = computeLiveAnswerScore({
          isCorrect,
          basePoints: hostQ.points,
          responseMs: ans.responseMs,
          timeLimitSeconds: hostQ.timeLimitSeconds,
          nextStreak,
        });

        const nextScore = player.score + pointsEarned;
        const nextCorrect = player.correctCount + (isCorrect ? 1 : 0);
        const nextAnswered = player.answeredCount + 1;
        const nextResponseMs = player.totalResponseMs + ans.responseMs;

        updatedPlayersForRanking.push({
          ...player,
          score: nextScore,
          correctCount: nextCorrect,
          answeredCount: nextAnswered,
          streak: nextStreak,
          totalResponseMs: nextResponseMs,
        });

        await updateLiveRoomPlayerScore({
          pin,
          playerId: player.playerId,
          score: nextScore,
          correctCount: nextCorrect,
          answeredCount: nextAnswered,
          streak: nextStreak,
          totalResponseMs: nextResponseMs,
          lastFeedback: {
            questionId: hostQ.id,
            isCorrect,
            pointsEarned,
            correctOptionId: hostQ.correctOptionId,
            ...(hostQ.explanation ? { explanation: hostQ.explanation } : {}),
          },
        }).catch(() => {});
      }

      const rankings = buildPlayerRankings(
        updatedPlayersForRanking.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          answeredCount: p.answeredCount,
          totalResponseMs: p.totalResponseMs,
        })),
      );

      const revealedQuestion = toLiveRoomCurrentQuestion(
        hostQ,
        room.currentQuestionIndex + 1,
        hostPayload.questions.length,
        startedAtMs,
        true,
      );

      await updateLiveRoomHostState(pin, {
        phase: "REVEAL_ANSWER",
        currentQuestion: revealedQuestion,
        distribution: dist,
        answeredCount: answersByPlayer.size,
        rankings,
      });

      const hadCorrect = updatedPlayersForRanking.some(
        (p, idx) => p.correctCount > (activePlayers[idx]?.correctCount ?? 0),
      );
      playRevealSound(false, hadCorrect);
    } finally {
      setBusyAction(false);
    }
  }, [activePlayers, answers, busyAction, hostPayload, pin, room]);

  // Live countdown timer in QUESTION_ACTIVE (live_sync)
  useEffect(() => {
    if (
      !room ||
      room.phase !== "QUESTION_ACTIVE" ||
      room.pacingMode !== "live_sync" ||
      !room.currentQuestion?.deadlineMs
    ) {
      return;
    }

    const deadlineMs = room.currentQuestion.deadlineMs;
    const questionId = room.currentQuestion.id;

    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadlineMs - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (
        remaining <= 0 &&
        autoRevealedQuestionRef.current !== questionId &&
        !busyAction
      ) {
        autoRevealedQuestionRef.current = questionId;
        void handleRevealCurrent();
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [busyAction, handleRevealCurrent, room]);

  async function handleStartGame() {
    if (!hostPayload || hostPayload.questions.length === 0 || busyAction) {
      return;
    }
    setBusyAction(true);
    try {
      const firstQ = hostPayload.questions[0]!;
      const nowMs = Date.now();
      autoRevealedQuestionRef.current = null;
      await updateLiveRoomHostState(pin, {
        phase: "QUESTION_ACTIVE",
        currentQuestionIndex: 0,
        activeGameTitle: firstQ.gameTitle ?? hostPayload.title,
        currentQuestion: toLiveRoomCurrentQuestion(
          firstQ,
          1,
          hostPayload.questions.length,
          nowMs,
          false,
        ),
        distribution: createEmptyDistribution(),
        answeredCount: 0,
        playerCount: activePlayers.length,
        rankings: liveRankings,
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleFinishRoom() {
    if (!hostPayload || finishingRef.current) return;
    finishingRef.current = true;
    setBusyAction(true);
    try {
      const finalRankings = buildPlayerRankings(
        activePlayers.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          answeredCount: p.answeredCount,
          totalResponseMs: p.totalResponseMs,
        })),
      );

      await updateLiveRoomHostState(pin, {
        phase: "FINISHED",
        playerCount: activePlayers.length,
        rankings: finalRankings,
      });

      const summary = buildLiveRoomSummary({
        host: hostPayload,
        players: activePlayers,
        answers,
        startedAtMs: hostPayload.startedAtMs ?? Date.now(),
      });
      saveMatchSummary(summary);

      if (user?.uid) {
        const nowIso = new Date().toISOString();
        await saveTeacherSession(
          user.uid,
          {
            sessionId: hostPayload.sessionId,
            source: "manual_import",
            createdAt: nowIso,
            expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
            gameDeck: {
              deckId: hostPayload.deckId,
              lessonId: hostPayload.lessonId,
              contentHash: hostPayload.deckId,
              title: hostPayload.title,
              metadata: {
                ...(hostPayload.subject ? { subject: hostPayload.subject } : {}),
                ...(hostPayload.grade ? { grade: hostPayload.grade } : {}),
                bnccCodes: hostPayload.bnccCodes,
                extractionMode: "deterministic",
              },
              questions: hostPayload.questions,
              createdAt: nowIso,
            },
          },
          { status: "finished", summary },
        ).catch(() => {});
      }

      playFinishSound(false);
      router.replace(`/results/${hostPayload.sessionId}`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleNextStep() {
    if (!room || !hostPayload || busyAction) return;
    setBusyAction(true);
    try {
      if (room.phase === "REVEAL_ANSWER") {
        const isLast =
          room.currentQuestionIndex >= hostPayload.questions.length - 1;
        if (isLast) {
          setBusyAction(false);
          await handleFinishRoom();
          return;
        }
        await updateLiveRoomHostState(pin, {
          phase: "SCOREBOARD",
          rankings: liveRankings,
        });
        return;
      }

      if (room.phase === "SCOREBOARD") {
        const nextIndex = room.currentQuestionIndex + 1;
        const nextQ = hostPayload.questions[nextIndex];
        if (!nextQ) {
          setBusyAction(false);
          await handleFinishRoom();
          return;
        }
        autoRevealedQuestionRef.current = null;
        await updateLiveRoomHostState(pin, {
          phase: "QUESTION_ACTIVE",
          currentQuestionIndex: nextIndex,
          activeGameTitle: nextQ.gameTitle ?? hostPayload.title,
          currentQuestion: toLiveRoomCurrentQuestion(
            nextQ,
            nextIndex + 1,
            hostPayload.questions.length,
            Date.now(),
            false,
          ),
          distribution: createEmptyDistribution(),
          answeredCount: 0,
        });
      }
    } finally {
      setBusyAction(false);
    }
  }

  function handleCopyLink() {
    if (!joinUrl || typeof navigator === "undefined") return;
    void navigator.clipboard?.writeText(joinUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  if (loadError || (roomLoaded && !room)) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center bg-[#F3F6FC] text-center dark:bg-[#0B1224]">
        <div className="w-full rounded-2xl border border-red-200 bg-white p-8 shadow-sm dark:border-red-900/70 dark:bg-[#162036]">
          <h1 className="text-xl font-bold text-red-900 dark:text-red-300">
            Sala {pin} não encontrada ou expirada
          </h1>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
            {loadError ??
              "Crie uma nova sala compartilhada a partir do Lobby de uma aula."}
          </p>
          <Link
            href={`/lobby/${sessionId}`}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Voltar ao Lobby
          </Link>
        </div>
      </main>
    );
  }

  if (!roomLoaded || !room || !hostPayload) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F3F6FC] dark:bg-[#0B1224]">
        <progress aria-label="Sincronizando sala ao vivo" className="loading-spinner" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Carregando sala {pin}...
        </p>
      </main>
    );
  }

  const hostQuestion = hostPayload.questions[room.currentQuestionIndex];
  const isRevealed = room.phase === "REVEAL_ANSWER";
  const isScoreboard = room.phase === "SCOREBOARD";
  const isLobby = room.phase === "LOBBY";
  const isSelfPaced = room.pacingMode === "self_paced";

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#F3F6FC] text-slate-900 lg:h-dvh lg:overflow-hidden dark:bg-[#0B1224] dark:text-slate-100">
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-700 dark:bg-[#162036]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <span className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1 text-xs sm:text-sm font-bold text-white">
            {isLobby
              ? `Sala Aberta (${hostPayload.questions.length} questões)`
              : isSelfPaced
                ? "Ritmo Próprio"
                : `Questão ${room.currentQuestionIndex + 1}/${hostPayload.questions.length}`}
          </span>
          <h1 className="truncate text-base sm:text-lg font-bold">
            {room.activeGameTitle || room.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setQrModalOpen((v) => !v)}
            className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1 font-mono text-sm font-extrabold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"
          >
            PIN {pin} · QR
          </button>
          <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs sm:text-sm font-bold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
            {isLobby
              ? `Alunos: ${activePlayers.length}`
              : isSelfPaced
                ? `Alunos: ${activePlayers.length}`
                : `Respostas: ${room.answeredCount}/${activePlayers.length}`}
          </span>
          {room.phase === "QUESTION_ACTIVE" && !isSelfPaced && (
            <span
              className={`rounded-lg px-3.5 py-1 font-mono text-lg font-extrabold ${
                secondsLeft <= 5
                  ? "bg-red-600 text-white"
                  : secondsLeft <= 10
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-900 text-white dark:bg-slate-800"
              }`}
            >
              {secondsLeft}s
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      {isLobby ? (
        <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 p-4 sm:p-6 lg:grid-cols-5 overflow-auto">
          {/* QR Code + Code Projection Card */}
          <section className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm lg:col-span-2 dark:border-slate-700 dark:bg-[#162036]">
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
              Escaneie o QR Code ou digite em /j
            </span>
            <p className="mt-3 font-mono text-5xl font-black tracking-widest text-indigo-700 dark:text-indigo-300">
              {pin}
            </p>
            {qrSvg ? (
              <div
                aria-label={`QR Code da sala ${pin}`}
                className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="mt-4 flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
                Gerando QR Code...
              </div>
            )}
            <p className="mt-3 break-all text-xs font-medium text-slate-600 dark:text-slate-300">
              {joinUrl}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                {copiedLink ? "Link Copiado!" : "Copiar Link de Entrada"}
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleStartGame()}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-extrabold text-white shadow hover:bg-indigo-500 disabled:opacity-60"
              >
                {busyAction
                  ? "Iniciando..."
                  : isSelfPaced
                    ? "Liberar para Alunos →"
                    : "Iniciar Jogo na Lousa →"}
              </button>
            </div>
          </section>

          {/* Joined Students List */}
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3 dark:border-slate-700 dark:bg-[#162036]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">
                  Participantes na Sala ({activePlayers.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isSelfPaced
                    ? "Modo Ritmo Próprio: cada aluno responde no seu aparelho e entra no ranking em tempo real."
                    : "Modo Ao Vivo: você controla o avanço das perguntas aqui na lousa."}
                </p>
              </div>
              <Link
                href={`/lobby/${sessionId}`}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Voltar ao Lobby
              </Link>
            </div>

            {activePlayers.length === 0 ? (
              <div className="my-auto py-12 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Aguardando alunos entrarem pelo QR Code ou código {pin}...
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {activePlayers.map((player) => (
                  <li
                    key={player.playerId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <span className="truncate text-sm font-bold">
                      {player.nickname}
                    </span>
                    <button
                      type="button"
                      onClick={() => void kickLiveRoomPlayer(pin, player.playerId)}
                      title={`Remover ${player.nickname}`}
                      className="shrink-0 rounded px-2 py-0.5 text-xs font-bold text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-950"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : isSelfPaced ? (
        /* Self-paced live leaderboard monitor for teacher */
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 overflow-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <div>
              <h2 className="text-xl font-extrabold">
                Ranking Ao Vivo · {room.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Os alunos estão respondendo {hostPayload.questions.length}{" "}
                questões nos próprios dispositivos. Quando todos terminarem,
                encerre para exibir o ranking final.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleFinishRoom()}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-extrabold text-white shadow hover:bg-indigo-500 disabled:opacity-60"
            >
              {busyAction
                ? "Finalizando..."
                : "Encerrar Jogos e Mostrar Ranking Final →"}
            </button>
          </div>

          <section className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <h3 className="text-base font-bold">
              Classificação em Tempo Real ({liveRankings.length} participante(s))
            </h3>
            {liveRankings.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
                Nenhum aluno entrou ainda. Compartilhe o PIN {pin} ou o QR Code.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {liveRankings.map((entry) => (
                  <li
                    key={entry.playerId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 font-mono text-sm font-black text-white">
                        #{entry.rank}
                      </span>
                      <span className="truncate text-base font-bold">
                        {entry.nickname}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
                      <span className="text-slate-600 dark:text-slate-300">
                        {entry.answeredCount}/{hostPayload.questions.length}{" "}
                        resp. · {entry.correctCount} acertos
                      </span>
                      <span className="font-mono text-lg font-black text-indigo-700 dark:text-indigo-300">
                        {entry.score} pts
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : isScoreboard ? (
        /* Live sync intermediate Top 5 scoreboard */
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-6">
          <h2 className="text-3xl font-extrabold">Top 5 da Turma</h2>
          <div className="w-full max-w-2xl space-y-2.5">
            {liveRankings.slice(0, 5).map((entry) => (
              <div
                key={entry.playerId}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-6 py-3.5 shadow-sm dark:border-slate-700 dark:bg-[#162036]"
              >
                <span className="text-xl font-bold">
                  #{entry.rank} · {entry.nickname}
                </span>
                <span className="font-mono text-xl font-black text-indigo-700 dark:text-indigo-300">
                  {entry.score} pts
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleNextStep()}
            className="rounded-xl bg-indigo-600 px-8 py-3.5 text-lg font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
          >
            Próxima Questão →
          </button>
        </main>
      ) : hostQuestion ? (
        /* Live sync active / reveal stage */
        <main className="flex flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5 min-h-0">
          <section className="flex flex-1 flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <p className="text-xl sm:text-2xl font-extrabold leading-snug lg:text-[32px]">
              {hostQuestion.prompt}
            </p>
            {isRevealed && (
              <div className="mt-4 rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100">
                <p className="text-sm font-extrabold">
                  Gabarito Oficial: Alternativa {hostQuestion.correctOptionId}
                </p>
                <p className="mt-0.5 text-sm">
                  {hostQuestion.explanation ??
                    "Gabarito revelado para todos os dispositivos conectados."}
                </p>
              </div>
            )}
          </section>

          <section
            className={`grid shrink-0 gap-3 ${
              hostQuestion.options.length <= 2
                ? "grid-cols-2"
                : "grid-cols-2 sm:grid-cols-4"
            }`}
          >
            {hostQuestion.options.map((opt) => {
              const optId = opt.id as OptionId;
              const spec = OPTION_PALETTE[optId];
              const usesDarkOptionText = spec.text === "#0F172A";
              const count = room.distribution[optId] ?? 0;
              const isCorrect = optId === hostQuestion.correctOptionId;
              return (
                <div
                  key={optId}
                  style={{
                    backgroundColor: spec.bg,
                    borderColor:
                      isRevealed && isCorrect && usesDarkOptionText
                        ? "#0F172A"
                        : spec.border,
                    color: spec.text,
                  }}
                  className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-4 py-4 ${
                    isRevealed && isCorrect
                      ? usesDarkOptionText
                        ? "ring-4 ring-slate-950 dark:ring-white shadow-lg"
                        : "ring-4 ring-yellow-300 shadow-lg"
                      : ""
                  } ${isRevealed && !isCorrect ? "opacity-50" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <OptionShapeIcon
                      shape={spec.shape}
                      className="h-6 w-6 shrink-0"
                    />
                    <span className="text-xl font-black shrink-0">{optId}</span>
                    <span className="truncate text-sm font-bold opacity-95">
                      {opt.text}
                    </span>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 font-mono text-lg font-bold shrink-0 ${
                      usesDarkOptionText ? "bg-slate-950/15" : "bg-black/25"
                    }`}
                  >
                    {count}
                  </span>
                </div>
              );
            })}
          </section>

          <footer className="flex shrink-0 items-center justify-end gap-3">
            {room.phase === "QUESTION_ACTIVE" ? (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleRevealCurrent()}
                className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Revelar Gabarito
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleNextStep()}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {room.currentQuestionIndex >= hostPayload.questions.length - 1
                  ? "Ver Ranking Final e Termômetro →"
                  : "Ver Top 5 →"}
              </button>
            )}
          </footer>
        </main>
      ) : null}

      {/* Quick QR / PIN Overlay */}
      {qrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR Code e PIN da Sala"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-[#162036]">
            <p className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">
              Entrar na Sala
            </p>
            <p className="mt-1 font-mono text-4xl font-black tracking-widest">
              {pin}
            </p>
            {qrSvg && (
              <div
                className="mx-auto mt-4 inline-block rounded-xl bg-white p-2"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}
            <p className="mt-3 break-all text-xs text-slate-600 dark:text-slate-300">
              {joinUrl}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-bold dark:border-slate-600"
              >
                {copiedLink ? "Copiado!" : "Copiar Link"}
              </button>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
