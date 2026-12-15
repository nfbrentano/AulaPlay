"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { isStaticExportMode } from "@/lib/client-ingest";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import { OPTION_PALETTE } from "@/lib/option-palette";
import { lookupPublicRoom } from "@/lib/teacher-firestore";
import { OptionShapeIcon } from "./OptionShapeIcon";

type OptionId = "A" | "B" | "C" | "D";

interface StudentOption {
  id: OptionId;
  text: string;
}

interface StudentQuestion {
  id: string;
  questionNumber: number;
  totalQuestions: number;
  prompt: string;
  options: StudentOption[];
  mirrorOptionText: boolean;
}

type WelcomeMsg = {
  type: "STUDENT_WELCOME";
  playerToken: string;
  nickname: string;
  score: number;
  streak: number;
  phase: "LOBBY" | "QUESTION_ACTIVE" | "REVEAL_ANSWER" | "SCOREBOARD" | "FINISHED";
  safeNicknamesOnly: boolean;
  submittedOptionId?: OptionId;
  currentQuestion?: StudentQuestion;
};

type ServerMsg =
  | WelcomeMsg
  | { type: "QUESTION_STARTED"; question: StudentQuestion }
  | { type: "ANSWER_ACCEPTED"; questionId: string; optionId: OptionId }
  | {
      type: "ANSWER_REVEALED";
      questionId: string;
      correctOptionId: OptionId;
      isCorrect: boolean;
      pointsEarned: number;
      totalScore: number;
      streak: number;
      explanation?: string;
    }
  | { type: "SCOREBOARD_UPDATED"; rank: number; totalScore: number }
  | {
      type: "GAME_FINISHED";
      rank: number;
      totalScore: number;
      totalPlayers: number;
    }
  | { type: "KICKED"; reason: string }
  | { type: "ROOM_CLOSED"; reason: string }
  | { type: "ERROR"; code: string; message: string };

interface StudentControllerClientProps {
  pin: string;
  roomExists: boolean;
  realtimeWsUrl: string;
}

export function StudentControllerClient({
  pin: propPin,
  roomExists: propRoomExists,
  realtimeWsUrl: propRealtimeWsUrl,
}: StudentControllerClientProps) {
  const pin = resolveDynamicRouteParam(propPin, "000000", /^\/j\/([^/]+)/);
  const needsClientRoomLookup =
    isStaticExportMode() || propPin === "000000";

  const [resolvedRoom, setResolvedRoom] = useState<{
    checked: boolean;
    exists: boolean;
    wsUrl: string;
  }>(() =>
    needsClientRoomLookup
      ? { checked: false, exists: false, wsUrl: propRealtimeWsUrl }
      : { checked: true, exists: propRoomExists, wsUrl: propRealtimeWsUrl },
  );

  const roomExists = resolvedRoom.exists;
  const realtimeWsUrl = resolvedRoom.wsUrl;

  const wsRef = useRef<WebSocket | null>(null);
  const playerTokenRef = useRef<string>("");
  const reconnectAttemptRef = useRef(0);
  const closedPermanentlyRef = useRef(false);

  const [status, setStatus] = useState<
    | "CONNECTING"
    | "NEEDS_NICKNAME"
    | "WAITING"
    | "QUESTION_ACTIVE"
    | "REVEAL"
    | "SCOREBOARD"
    | "FINISHED"
    | "NOT_FOUND"
    | "KICKED"
  >(needsClientRoomLookup || propRoomExists ? "CONNECTING" : "NOT_FOUND");

  const [nickname, setNickname] = useState("");
  const [customNickInput, setCustomNickInput] = useState("");
  const [score, setScore] = useState(0);
  const [rank, setRank] = useState<number | null>(null);
  const [totalPlayers, setTotalPlayers] = useState<number>(0);
  const [question, setQuestion] = useState<StudentQuestion | null>(null);
  const [selectedOption, setSelectedOption] = useState<OptionId | null>(null);
  const [revealFeedback, setRevealFeedback] = useState<{
    correctOptionId: OptionId;
    isCorrect: boolean;
    pointsEarned: number;
  } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!needsClientRoomLookup || resolvedRoom.checked) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const room = await lookupPublicRoom(pin);
        if (cancelled) return;
        if (room) {
          setResolvedRoom({
            checked: true,
            exists: true,
            wsUrl: room.realtimeWsUrl,
          });
        } else {
          setResolvedRoom({
            checked: true,
            exists: false,
            wsUrl: propRealtimeWsUrl,
          });
          setStatus("NOT_FOUND");
        }
      } catch {
        if (!cancelled) {
          setResolvedRoom({
            checked: true,
            exists: false,
            wsUrl: propRealtimeWsUrl,
          });
          setStatus("NOT_FOUND");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [needsClientRoomLookup, pin, propRealtimeWsUrl, resolvedRoom.checked]);

  useEffect(() => {
    if (!resolvedRoom.checked || !roomExists) {
      return;
    }

    const storageKey = `lousa:player:${pin}`;
    try {
      playerTokenRef.current = window.sessionStorage.getItem(storageKey) ?? "";
    } catch {
      playerTokenRef.current = "";
    }

    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed || closedPermanentlyRef.current) return;
      const wsBase = realtimeWsUrl.trim().replace(/\/+$/, "");
      const ws = new WebSocket(`${wsBase}/party/${encodeURIComponent(pin)}`);
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        reconnectAttemptRef.current = 0;
        setErrorText(null);
        ws.send(
          JSON.stringify({
            type: "STUDENT_JOIN",
            ...(playerTokenRef.current
              ? { playerToken: playerTokenRef.current }
              : {}),
            ...(customNickInput.trim()
              ? { nickname: customNickInput.trim() }
              : {}),
          }),
        );
      });

      ws.addEventListener("message", (event) => {
        let msg: ServerMsg;
        try {
          msg = JSON.parse(String(event.data)) as ServerMsg;
        } catch {
          return;
        }

        switch (msg.type) {
          case "STUDENT_WELCOME": {
            playerTokenRef.current = msg.playerToken;
            try {
              window.sessionStorage.setItem(storageKey, msg.playerToken);
            } catch {
              // Ignore privacy storage errors
            }
            setNickname(msg.nickname);
            setScore(msg.score);
            setSelectedOption(msg.submittedOptionId ?? null);
            if (msg.phase === "QUESTION_ACTIVE" && msg.currentQuestion) {
              setQuestion(msg.currentQuestion);
              setRevealFeedback(null);
              setStatus("QUESTION_ACTIVE");
            } else if (msg.phase === "FINISHED") {
              setStatus("FINISHED");
            } else {
              setStatus("WAITING");
            }
            break;
          }
          case "QUESTION_STARTED": {
            setQuestion(msg.question);
            setSelectedOption(null);
            setRevealFeedback(null);
            setStatus("QUESTION_ACTIVE");
            break;
          }
          case "ANSWER_ACCEPTED": {
            setSelectedOption(msg.optionId);
            break;
          }
          case "ANSWER_REVEALED": {
            setScore(msg.totalScore);
            setRevealFeedback({
              correctOptionId: msg.correctOptionId,
              isCorrect: msg.isCorrect,
              pointsEarned: msg.pointsEarned,
            });
            setStatus("REVEAL");
            break;
          }
          case "SCOREBOARD_UPDATED": {
            setRank(msg.rank);
            setScore(msg.totalScore);
            setStatus("SCOREBOARD");
            break;
          }
          case "GAME_FINISHED": {
            setRank(msg.rank);
            setScore(msg.totalScore);
            setTotalPlayers(msg.totalPlayers);
            setStatus("FINISHED");
            break;
          }
          case "KICKED": {
            closedPermanentlyRef.current = true;
            setErrorText(msg.reason);
            setStatus("KICKED");
            break;
          }
          case "ROOM_CLOSED": {
            closedPermanentlyRef.current = true;
            setErrorText(msg.reason);
            setStatus("NOT_FOUND");
            break;
          }
          case "ERROR": {
            setErrorText(msg.message);
            if (msg.code === "INVALID_NICKNAME") {
              setStatus("NEEDS_NICKNAME");
            }
            break;
          }
        }
      });

      ws.addEventListener("close", () => {
        if (disposed || closedPermanentlyRef.current) return;
        const delayMs = Math.min(
          5000,
          500 * 2 ** reconnectAttemptRef.current,
        );
        reconnectAttemptRef.current += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      });
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [pin, realtimeWsUrl, roomExists]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleOptionClick(optionId: OptionId) {
    if (
      !question ||
      selectedOption !== null ||
      !wsRef.current ||
      wsRef.current.readyState !== WebSocket.OPEN
    ) {
      return;
    }
    setSelectedOption(optionId);
    wsRef.current.send(
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: playerTokenRef.current,
        questionId: question.id,
        optionId,
      }),
    );
  }

  function handleNicknameRetry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !wsRef.current ||
      wsRef.current.readyState !== WebSocket.OPEN ||
      !customNickInput.trim()
    ) {
      return;
    }
    setErrorText(null);
    wsRef.current.send(
      JSON.stringify({
        type: "STUDENT_JOIN",
        nickname: customNickInput.trim(),
      }),
    );
  }

  if (status === "NOT_FOUND" || status === "KICKED") {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-[#F3F6FC] text-center dark:bg-[#0B1224]">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {status === "KICKED"
              ? "Participação encerrada"
              : "Sala não encontrada ou encerrada"}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {errorText ?? "Verifique o PIN projetado na lousa e tente novamente."}
          </p>
          <Link
            href="/j"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
          >
            Digitar outro PIN
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F3F6FC] text-slate-900 dark:bg-[#0B1224] dark:text-slate-100">
      <header className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Sala {pin}
          </p>
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
            {nickname || "Conectando..."}
          </p>
        </div>
        <span className="rounded-lg bg-indigo-100 px-3 py-1 font-mono text-sm font-extrabold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
          {score} pts
        </span>
      </header>

      {status === "CONNECTING" && (
        <section className="my-auto flex flex-col items-center gap-3 text-center">
          <progress aria-label="Entrando na sala" className="loading-spinner" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Entrando na sala {pin}...
          </p>
        </section>
      )}

      {status === "NEEDS_NICKNAME" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <h1 className="text-lg font-bold">Escolha um apelido</h1>
          {errorText && (
            <p
              role="alert"
              className="mt-2 text-sm font-semibold text-red-700 dark:text-red-400"
            >
              {errorText}
            </p>
          )}
          <form onSubmit={handleNicknameRetry} className="mt-4 space-y-3">
            <input
              type="text"
              enterKeyHint="send"
              value={customNickInput}
              onChange={(e) => setCustomNickInput(e.target.value)}
              maxLength={24}
              placeholder="Seu apelido"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
            >
              Entrar na Sala
            </button>
          </form>
        </section>
      )}

      {status === "WAITING" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            Você está na sala!
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {nickname}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Olhe para a lousa e aguarde o professor iniciar o jogo.
          </p>
        </section>
      )}

      {status === "QUESTION_ACTIVE" && question && (
        <section className="my-auto space-y-4 py-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <p className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">
              Questão {question.questionNumber} de {question.totalQuestions}
            </p>
            <h1 className="mt-1 text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
              {question.prompt}
            </h1>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {question.options.map((opt) => {
              const spec = OPTION_PALETTE[opt.id];
              const usesDarkOptionText = spec.text === "#0F172A";
              const isChosen = selectedOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={selectedOption !== null}
                  onClick={() => handleOptionClick(opt.id)}
                  style={{
                    backgroundColor: spec.bg,
                    borderColor: spec.border,
                    color: spec.text,
                  }}
                  className={`arena-option-btn select-none flex min-h-[72px] min-w-[64px] items-center gap-4 rounded-2xl border-2 px-5 py-3 text-left shadow-sm transition ${
                    selectedOption !== null && !isChosen ? "opacity-45" : ""
                  } ${
                    isChosen
                      ? usesDarkOptionText
                        ? "ring-4 ring-slate-950 dark:ring-white"
                        : "ring-4 ring-yellow-300"
                      : ""
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      usesDarkOptionText ? "bg-slate-950/15" : "bg-black/25"
                    }`}
                  >
                    <OptionShapeIcon shape={spec.shape} className="h-6 w-6" />
                  </span>
                  <span className="text-xl font-black shrink-0">{opt.id}</span>
                  {question.mirrorOptionText && (
                    <span className="text-sm font-bold leading-tight">
                      {opt.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedOption && (
            <p className="text-center text-sm font-bold text-indigo-800 dark:text-indigo-300">
              Resposta {selectedOption} registrada! Aguardando o gabarito...
            </p>
          )}
        </section>
      )}

      {status === "REVEAL" && revealFeedback && (
        <section
          className={`my-auto rounded-2xl border-2 p-6 text-center shadow-sm ${
            revealFeedback.isCorrect
              ? "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100"
              : "border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-100"
          }`}
        >
          <h1 className="text-2xl font-extrabold">
            {revealFeedback.isCorrect ? "Você acertou!" : "Quase lá!"}
          </h1>
          <p className="mt-2 text-sm font-semibold">
            {revealFeedback.isCorrect
              ? `+${revealFeedback.pointsEarned} pontos`
              : `Gabarito correto: ${revealFeedback.correctOptionId}`}
          </p>
        </section>
      )}

      {status === "SCOREBOARD" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            Sua posição atual
          </p>
          <h1 className="mt-2 text-4xl font-black text-indigo-700 dark:text-indigo-300">
            #{rank ?? "-"}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Prepare-se para a próxima questão na lousa!
          </p>
        </section>
      )}

      {status === "FINISHED" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            Jogo Encerrado
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            Parabéns, {nickname}!
          </h1>
          <p className="mt-2 text-base font-bold text-indigo-700 dark:text-indigo-300">
            Posição final: #{rank ?? "-"} de {totalPlayers || "-"} · {score} pts
          </p>
          <Link
            href="/j"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Entrar em outra sala
          </Link>
        </section>
      )}

      <footer className="py-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
        AulaPlay · Modo Anônimo (LGPD)
      </footer>
    </main>
  );
}
