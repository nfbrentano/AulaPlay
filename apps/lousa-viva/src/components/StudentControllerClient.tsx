"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  generateSafeNickname,
  validateCustomNickname,
  type LiveRoomPublicQuestion,
  type OptionId,
} from "@lousa-viva/contracts";
import {
  getOrCreateStudentPlayerId,
  joinLiveRoomAsStudent,
  submitLiveRoomAnswer,
  subscribeToLiveRoom,
  subscribeToSinglePlayer,
  type LiveRoomDoc,
  type LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";
import { OPTION_PALETTE } from "@/lib/option-palette";
import { validatePin } from "@/lib/pin";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import { OptionShapeIcon } from "./OptionShapeIcon";

interface StudentControllerClientProps {
  pin: string;
}

type UiStatus =
  | "CONNECTING"
  | "NEEDS_NICKNAME"
  | "WAITING"
  | "QUESTION_ACTIVE"
  | "REVEAL"
  | "SCOREBOARD"
  | "SELF_PACED_DONE"
  | "FINISHED"
  | "NOT_FOUND"
  | "KICKED";

const SUBMITTED_CACHE_PREFIX = "lousa:student-submitted:";

function loadSubmittedMap(pin: string): Record<string, OptionId> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${SUBMITTED_CACHE_PREFIX}${pin}`);
    return raw ? (JSON.parse(raw) as Record<string, OptionId>) : {};
  } catch {
    return {};
  }
}

function saveSubmittedMap(pin: string, map: Record<string, OptionId>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${SUBMITTED_CACHE_PREFIX}${pin}`,
      JSON.stringify(map),
    );
  } catch {
    // Ignore storage errors
  }
}

export function StudentControllerClient({
  pin: propPin,
}: StudentControllerClientProps) {
  const rawPin = resolveDynamicRouteParam(propPin, "000000", /^\/j\/([^/]+)/);
  const pin = validatePin(rawPin) ?? rawPin;

  const [room, setRoom] = useState<LiveRoomDoc | null>(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [player, setPlayer] = useState<LiveRoomPlayerDoc | null>(null);
  const [playerLoaded, setPlayerLoaded] = useState(false);

  const [playerId] = useState<string>(() => getOrCreateStudentPlayerId(pin));
  const [suggestedNick, setSuggestedNick] = useState<string>(() =>
    generateSafeNickname(),
  );
  const [customNickInput, setCustomNickInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submittedByQuestion, setSubmittedByQuestion] = useState<
    Record<string, OptionId>
  >(() => loadSubmittedMap(pin));
  const [selfPacedIndex, setSelfPacedIndex] = useState(0);

  const questionStartMsRef = useRef<number>(Date.now());

  useEffect(() => {
    setSubmittedByQuestion(loadSubmittedMap(pin));
  }, [pin]);

  useEffect(() => {
    if (!validatePin(pin)) {
      setRoom(null);
      setRoomLoaded(true);
      setErrorText("Código de sala inválido. Digite 6 números.");
      return;
    }

    const unsubRoom = subscribeToLiveRoom(
      pin,
      (nextRoom) => {
        setRoom(nextRoom);
        setRoomLoaded(true);
      },
      () => {
        setRoom(null);
        setRoomLoaded(true);
        setErrorText("Não foi possível conectar à sala agora.");
      },
    );

    const unsubPlayer = subscribeToSinglePlayer(
      pin,
      playerId,
      (nextPlayer) => {
        setPlayer(nextPlayer);
        setPlayerLoaded(true);
      },
      () => {
        setPlayerLoaded(true);
      },
    );

    return () => {
      unsubRoom();
      unsubPlayer();
    };
  }, [pin, playerId]);

  // Keep selfPacedIndex aligned with unanswered questions on reconnect
  useEffect(() => {
    if (!room || room.pacingMode !== "self_paced") return;
    const firstUnanswered = room.questionsPublic.findIndex(
      (q) => !(q.id in submittedByQuestion),
    );
    if (firstUnanswered >= 0 && selfPacedIndex < firstUnanswered) {
      setSelfPacedIndex(firstUnanswered);
    }
  }, [room, selfPacedIndex, submittedByQuestion]);

  const activeQuestion: LiveRoomPublicQuestion | null = useMemo(() => {
    if (!room) return null;
    if (room.pacingMode === "self_paced") {
      return room.questionsPublic[selfPacedIndex] ?? null;
    }
    return room.currentQuestion;
  }, [room, selfPacedIndex]);

  useEffect(() => {
    questionStartMsRef.current =
      activeQuestion?.startedAtMs ?? Date.now();
  }, [activeQuestion?.id, activeQuestion?.startedAtMs]);

  const myRankingEntry = useMemo(() => {
    if (!room || !player) return null;
    return room.rankings.find((r) => r.playerId === player.playerId) ?? null;
  }, [player, room]);

  const status: UiStatus = useMemo(() => {
    if (!roomLoaded || !playerLoaded) return "CONNECTING";
    if (!room) return "NOT_FOUND";
    if (player?.kicked) return "KICKED";
    if (!player) {
      return room.phase === "FINISHED" ? "FINISHED" : "NEEDS_NICKNAME";
    }
    if (room.phase === "FINISHED") return "FINISHED";
    if (room.phase === "LOBBY") return "WAITING";

    if (room.pacingMode === "self_paced") {
      if (selfPacedIndex >= room.questionsPublic.length) {
        return "SELF_PACED_DONE";
      }
      return "QUESTION_ACTIVE";
    }

    if (room.phase === "QUESTION_ACTIVE") return "QUESTION_ACTIVE";
    if (room.phase === "REVEAL_ANSWER") return "REVEAL";
    if (room.phase === "SCOREBOARD") return "SCOREBOARD";
    return "WAITING";
  }, [player, playerLoaded, room, roomLoaded, selfPacedIndex]);

  async function handleJoinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || joining) return;

    let finalNickname = suggestedNick;
    if (room.allowCustomName && customNickInput.trim()) {
      const check = validateCustomNickname(customNickInput);
      if (!check.ok) {
        setErrorText(check.reason);
        return;
      }
      finalNickname = check.nickname;
    }

    setErrorText(null);
    setJoining(true);
    try {
      await joinLiveRoomAsStudent({
        pin,
        playerId,
        nickname: finalNickname,
      });
    } catch {
      setErrorText(
        "Não foi possível entrar na sala. Verifique se o jogo ainda está aberto.",
      );
    } finally {
      setJoining(false);
    }
  }

  async function handleOptionClick(optionId: OptionId) {
    if (
      !room ||
      !player ||
      !activeQuestion ||
      submitting ||
      submittedByQuestion[activeQuestion.id]
    ) {
      return;
    }

    setSubmitting(true);
    setErrorText(null);
    const responseMs = Math.max(0, Date.now() - questionStartMsRef.current);

    try {
      await submitLiveRoomAnswer({
        pin,
        playerId: player.playerId,
        questionId: activeQuestion.id,
        optionId,
        responseMs,
      });
      const updated = {
        ...submittedByQuestion,
        [activeQuestion.id]: optionId,
      };
      setSubmittedByQuestion(updated);
      saveSubmittedMap(pin, updated);
    } catch {
      setErrorText("Falha ao enviar resposta. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "NOT_FOUND" || status === "KICKED") {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-[#F3F6FC] text-center dark:bg-[#0B1224]">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {status === "KICKED"
              ? "Participação encerrada"
              : "Sala não encontrada ou expirada"}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {status === "KICKED"
              ? "O professor removeu sua participação desta sala."
              : (errorText ??
                "Verifique o código de 6 dígitos falado pelo professor e tente novamente.")}
          </p>
          <Link
            href="/j"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
          >
            Digitar outro código
          </Link>
        </div>
      </main>
    );
  }

  const chosenOption = activeQuestion
    ? submittedByQuestion[activeQuestion.id]
    : undefined;
  const feedbackForActive =
    player?.lastFeedback &&
    activeQuestion &&
    player.lastFeedback.questionId === activeQuestion.id
      ? player.lastFeedback
      : null;

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F3F6FC] text-slate-900 dark:bg-[#0B1224] dark:text-slate-100">
      <header className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Sala {pin} {room ? `· ${room.title}` : ""}
          </p>
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
            {player?.nickname ?? "Entrando..."}
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-indigo-100 px-3 py-1 font-mono text-sm font-extrabold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
          {player?.score ?? 0} pts
        </span>
      </header>

      {status === "CONNECTING" && (
        <section className="my-auto flex flex-col items-center gap-3 text-center">
          <progress aria-label="Entrando na sala" className="loading-spinner" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Conectando à sala {pin}...
          </p>
        </section>
      )}

      {status === "NEEDS_NICKNAME" && room && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            {room.pacingMode === "self_paced"
              ? "Ritmo Próprio"
              : "Ao Vivo na Lousa"}
          </span>
          <h1 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
            {room.title}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {room.totalQuestions} questão(ões) ·{" "}
            {room.allowCustomName
              ? "Digite seu nome curto ou use o apelido sugerido."
              : "Apelido seguro gerado automaticamente (sem cadastro)."}
          </p>

          {errorText && (
            <p
              role="alert"
              className="mt-3 text-sm font-semibold text-red-700 dark:text-red-400"
            >
              {errorText}
            </p>
          )}

          <form onSubmit={(e) => void handleJoinSubmit(e)} className="mt-4 space-y-3">
            {room.allowCustomName ? (
              <div>
                <label
                  htmlFor="student-nickname"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Seu nome ou apelido (2–24 caracteres)
                </label>
                <input
                  id="student-nickname"
                  type="text"
                  enterKeyHint="send"
                  value={customNickInput}
                  onChange={(e) => setCustomNickInput(e.target.value)}
                  maxLength={24}
                  placeholder={`Ex.: Ana S. (ou deixe vazio: ${suggestedNick})`}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Seu apelido na sala
                  </p>
                  <p className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {suggestedNick}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSuggestedNick(generateSafeNickname())}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  Trocar
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {joining ? "Entrando..." : "Entrar na Sala"}
            </button>
          </form>
        </section>
      )}

      {status === "WAITING" && player && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            Você está na sala!
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {player.nickname}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Olhe para a tela do professor e aguarde o início do jogo.
          </p>
        </section>
      )}

      {status === "QUESTION_ACTIVE" && activeQuestion && (
        <section className="my-auto space-y-4 py-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">
                Questão {activeQuestion.questionNumber} de{" "}
                {activeQuestion.totalQuestions}
              </p>
              {activeQuestion.gameTitle && (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {activeQuestion.gameTitle}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
              {activeQuestion.prompt}
            </h1>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {activeQuestion.options.map((opt) => {
              const spec = OPTION_PALETTE[opt.id];
              const usesDarkOptionText = spec.text === "#0F172A";
              const isChosen = chosenOption === opt.id;
              const isCorrectRevealed =
                feedbackForActive?.correctOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(chosenOption) || submitting}
                  onClick={() => void handleOptionClick(opt.id)}
                  style={{
                    backgroundColor: spec.bg,
                    borderColor: spec.border,
                    color: spec.text,
                  }}
                  className={`arena-option-btn select-none flex min-h-[72px] min-w-[64px] items-center gap-4 rounded-2xl border-2 px-5 py-3 text-left shadow-sm transition ${
                    chosenOption && !isChosen && !isCorrectRevealed
                      ? "opacity-45"
                      : ""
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
                  <span className="text-sm font-bold leading-tight">
                    {opt.text}
                  </span>
                </button>
              );
            })}
          </div>

          {errorText && (
            <p
              role="alert"
              className="text-center text-xs font-semibold text-red-700 dark:text-red-400"
            >
              {errorText}
            </p>
          )}

          {chosenOption && room?.pacingMode === "live_sync" && (
            <p className="text-center text-sm font-bold text-indigo-800 dark:text-indigo-300">
              Resposta {chosenOption} enviada! Aguardando o gabarito na lousa...
            </p>
          )}

          {chosenOption && room?.pacingMode === "self_paced" && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
              {feedbackForActive ? (
                <>
                  <p
                    className={`text-base font-extrabold ${
                      feedbackForActive.isCorrect
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {feedbackForActive.isCorrect
                      ? `Você acertou! +${feedbackForActive.pointsEarned} pts`
                      : `Gabarito correto: ${feedbackForActive.correctOptionId}`}
                  </p>
                  {feedbackForActive.explanation && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {feedbackForActive.explanation}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Resposta {chosenOption} registrada!
                </p>
              )}

              <button
                type="button"
                onClick={() => setSelfPacedIndex((idx) => idx + 1)}
                className="min-h-[44px] w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
              >
                {selfPacedIndex + 1 >= room.questionsPublic.length
                  ? "Concluir Jogo →"
                  : "Próxima Questão →"}
              </button>
            </div>
          )}
        </section>
      )}

      {status === "REVEAL" && room && (
        <section
          className={`my-auto rounded-2xl border-2 p-6 text-center shadow-sm ${
            feedbackForActive?.isCorrect
              ? "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100"
              : "border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-100"
          }`}
        >
          <h1 className="text-2xl font-extrabold">
            {feedbackForActive?.isCorrect
              ? "Você acertou!"
              : chosenOption
                ? "Quase lá!"
                : "Tempo encerrado"}
          </h1>
          <p className="mt-2 text-sm font-semibold">
            {feedbackForActive?.isCorrect
              ? `+${feedbackForActive.pointsEarned} pontos`
              : `Gabarito correto: ${
                  room.currentQuestion?.correctOptionId ??
                  feedbackForActive?.correctOptionId ??
                  "—"
                }`}
          </p>
          {(room.currentQuestion?.explanation ||
            feedbackForActive?.explanation) && (
            <p className="mt-2 text-xs opacity-90">
              {room.currentQuestion?.explanation ??
                feedbackForActive?.explanation}
            </p>
          )}
        </section>
      )}

      {status === "SCOREBOARD" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            Sua posição atual
          </p>
          <h1 className="mt-2 text-4xl font-black text-indigo-700 dark:text-indigo-300">
            #{myRankingEntry?.rank ?? "-"}
          </h1>
          <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-200">
            {player?.score ?? 0} pontos
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            Prepare-se para a próxima questão na tela do professor!
          </p>
        </section>
      )}

      {status === "SELF_PACED_DONE" && (
        <section className="my-auto rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            Respostas Concluídas!
          </span>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900 dark:text-slate-100">
            Você completou todas as questões
          </h1>
          <p className="mt-2 text-base font-bold text-indigo-700 dark:text-indigo-300">
            Pontuação atual: {player?.score ?? 0} pts
            {myRankingEntry ? ` · #${myRankingEntry.rank} na sala` : ""}
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            Aguarde o professor encerrar a sala para conferir o ranking final
            na tela.
          </p>
        </section>
      )}

      {status === "FINISHED" && (
        <section className="my-auto space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-[#162036]">
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            Jogo Encerrado
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {player ? `Parabéns, ${player.nickname}!` : "Sala encerrada"}
          </h1>
          {player && (
            <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">
              Posição final: #{myRankingEntry?.rank ?? "-"} de{" "}
              {room?.rankings.length || room?.playerCount || "-"} ·{" "}
              {myRankingEntry?.score ?? player.score} pts
            </p>
          )}
          {room && room.rankings.length > 0 && (
            <div className="space-y-1.5 text-left">
              <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                Classificação da Sala
              </p>
              {room.rankings.slice(0, 5).map((entry) => (
                <div
                  key={entry.playerId}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-bold ${
                    entry.playerId === player?.playerId
                      ? "bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100"
                      : "bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <span>
                    #{entry.rank} · {entry.nickname}
                  </span>
                  <span className="font-mono">{entry.score} pts</span>
                </div>
              ))}
            </div>
          )}
          <Link
            href="/j"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Entrar em outra sala
          </Link>
        </section>
      )}

      <footer className="py-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
        AulaPlay · Dispositivos Conectados
      </footer>
    </main>
  );
}
