"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  GameDeck,
  PublicGameSession,
  RealtimeHostStateSync,
  RealtimeServerToHostMessage,
} from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import { shouldUseClientSideIngest } from "@/lib/client-ingest";
import { loadMatchState, saveMatchSummary } from "@/lib/match-storage";
import { OPTION_PALETTE } from "@/lib/option-palette";
import {
  buildPartyWebSocketUrl,
  getQrLiveDisplayedOptions,
  loadQrRoomCredentials,
  resolveQrLiveDeck,
} from "@/lib/realtime-client";
import { playFinishSound, playRevealSound } from "@/lib/sound-effects";
import { loadTeacherSession } from "@/lib/teacher-firestore";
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
  const wsRef = useRef<WebSocket | null>(null);
  const hostTokenRef = useRef<string>("");
  const localQuestionsRef = useRef<GameDeck["questions"]>([]);

  const [sync, setSync] = useState<RealtimeHostStateSync | null>(null);
  const [deckTitle, setDeckTitle] = useState(
    initialSession?.gameDeck.title ?? "AulaPlay · QR Code Ao Vivo",
  );
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    const creds = loadQrRoomCredentials(sessionId);
    if (!creds || creds.pin !== pin) {
      setConnectionError(
        "Credenciais da sala realtime não encontradas nesta aba.",
      );
      return;
    }

    hostTokenRef.current = creds.hostToken;
    let cancelled = false;

    void (async () => {
      const match = loadMatchState(sessionId);
      let deck = resolveQrLiveDeck({ initialSession, matchState: match });

      if (!deck && shouldUseClientSideIngest() && user?.uid) {
        const saved = await loadTeacherSession(user.uid, sessionId).catch(
          () => null,
        );
        if (!cancelled && saved?.session) {
          deck = saved.session.gameDeck;
        }
      }

      if (cancelled) return;
      if (deck) {
        setDeckTitle(deck.title);
        localQuestionsRef.current = deck.questions;
      }

      const ws = new WebSocket(buildPartyWebSocketUrl(creds.realtimeWsUrl, pin));
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        if (deck) {
          ws.send(
            JSON.stringify({
              type: "HOST_INIT_ROOM",
              hostToken: creds.hostToken,
              sessionId,
              gameDeck: deck,
              settings: {
                safeNicknamesOnly: creds.safeNicknamesOnly ?? true,
                mirrorOptionText: creds.mirrorOptionText ?? true,
                maxPlayers: 60,
              },
            }),
          );
        }
        ws.send(
          JSON.stringify({
            type: "HOST_START_GAME",
            hostToken: creds.hostToken,
          }),
        );
      });

      ws.addEventListener("message", (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as RealtimeServerToHostMessage;
          if (msg.type === "HOST_STATE_SYNC") {
            setSync(msg);
            if (msg.phase === "REVEAL_ANSWER") {
              playRevealSound(false, true);
            }
            if (msg.phase === "FINISHED" && msg.summary) {
              saveMatchSummary(msg.summary);
              playFinishSound(false);
              router.replace(`/results/${sessionId}`);
            }
          } else if (msg.type === "ERROR") {
            setConnectionError(msg.message);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      ws.addEventListener("error", () => {
        setConnectionError(
          "Não foi possível conectar ao servidor realtime PartyKit.",
        );
      });
    })();

    return () => {
      cancelled = true;
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [initialSession, pin, router, sessionId, user?.uid]);

  useEffect(() => {
    if (!sync || sync.phase !== "QUESTION_ACTIVE" || !sync.currentQuestion) {
      return;
    }
    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((sync.currentQuestion!.deadlineMs - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [sync]);

  function sendHostCommand(
    type: "HOST_REVEAL_ANSWER" | "HOST_NEXT_STEP" | "HOST_START_GAME",
  ) {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type,
        hostToken: hostTokenRef.current,
      }),
    );
  }

  if (connectionError) {
    return (
      <main className="mx-auto flex h-dvh max-w-lg flex-col items-center justify-center bg-[#F3F6FC] px-6 text-center dark:bg-[#0B1224]">
        <div className="w-full rounded-2xl border border-red-200 bg-white p-8 shadow-sm dark:border-red-900/70 dark:bg-[#162036]">
          <h1 className="text-xl font-bold text-red-900 dark:text-red-300">
            Conexão Realtime Indisponível
          </h1>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
            {connectionError}
          </p>
          <Link
            href={`/lobby/${sessionId}`}
            className="mt-5 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Voltar ao Lobby
          </Link>
        </div>
      </main>
    );
  }

  if (!sync || !sync.currentQuestion) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-3 bg-[#F3F6FC] dark:bg-[#0B1224]">
        <progress aria-label="Sincronizando sala ao vivo" className="loading-spinner" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Iniciando sala {pin} para dispositivos móveis...
        </p>
      </main>
    );
  }

  const question = sync.currentQuestion;
  const isRevealed = sync.phase === "REVEAL_ANSWER";
  const isScoreboard = sync.phase === "SCOREBOARD";
  const localMatchQuestion = localQuestionsRef.current.find(
    (q) => q.id === question.id,
  );
  const displayedOptions = getQrLiveDisplayedOptions(
    question,
    localMatchQuestion,
  );

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#F3F6FC] text-slate-900 dark:bg-[#0B1224] dark:text-slate-100">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-700 dark:bg-[#162036]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="rounded-lg bg-indigo-600 px-3 py-1 text-sm font-bold text-white">
            Questão {sync.currentQuestionIndex + 1}/{sync.totalQuestions}
          </span>
          <h1 className="truncate text-lg font-bold">{deckTitle}</h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="rounded-lg bg-slate-100 px-3 py-1 font-mono text-sm font-bold dark:bg-slate-800 dark:text-slate-200">
            PIN {pin}
          </span>
          <span className="rounded-lg bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
            Respostas: {sync.answeredCount}/{sync.connectedCount}
          </span>
          {sync.phase === "QUESTION_ACTIVE" && (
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

      {isScoreboard ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-8 py-6">
          <h2 className="text-3xl font-extrabold">Top 5 da Turma</h2>
          <div className="w-full max-w-2xl space-y-2.5">
            {sync.top5.map((entry) => (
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
            onClick={() => sendHostCommand("HOST_NEXT_STEP")}
            className="rounded-xl bg-indigo-600 px-8 py-3.5 text-lg font-bold text-white hover:bg-indigo-500"
          >
            Próxima Questão →
          </button>
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-4 px-6 py-5 min-h-0">
          <section className="flex flex-1 flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <p className="text-2xl font-extrabold leading-snug lg:text-[32px]">
              {question.prompt}
            </p>
            {isRevealed && (
              <div className="mt-4 rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100">
                <p className="text-sm font-extrabold">
                  Gabarito Oficial: Alternativa {question.correctOptionId}
                </p>
                <p className="mt-0.5 text-sm">
                  {question.explanation ??
                    "Gabarito revelado para todos os dispositivos conectados."}
                </p>
              </div>
            )}
          </section>

          <section
            className={`grid shrink-0 gap-3 ${
              displayedOptions.length <= 2
                ? "grid-cols-2"
                : "grid-cols-2 sm:grid-cols-4"
            }`}
          >
            {displayedOptions.map((opt) => {
              const optId = opt.id;
              const spec = OPTION_PALETTE[optId];
              const usesDarkOptionText = spec.text === "#0F172A";
              const count = sync.distribution[optId] ?? 0;
              const isCorrect = optId === question.correctOptionId;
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
                    <OptionShapeIcon shape={spec.shape} className="h-6 w-6 shrink-0" />
                    <span className="text-xl font-black shrink-0">{optId}</span>
                    {opt.text && opt.text !== optId && (
                      <span className="truncate text-sm font-bold opacity-95">
                        {opt.text}
                      </span>
                    )}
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
            {sync.phase === "QUESTION_ACTIVE" ? (
              <button
                type="button"
                onClick={() => sendHostCommand("HOST_REVEAL_ANSWER")}
                className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Revelar Gabarito
              </button>
            ) : (
              <button
                type="button"
                onClick={() => sendHostCommand("HOST_NEXT_STEP")}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
              >
                {sync.currentQuestionIndex >= sync.totalQuestions - 1
                  ? "Ver Pódio e Termômetro →"
                  : "Ver Top 5 →"}
              </button>
            )}
          </footer>
        </main>
      )}
    </div>
  );
}
