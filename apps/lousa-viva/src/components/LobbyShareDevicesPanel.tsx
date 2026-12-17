"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { LiveRoomPacingMode } from "@lousa-viva/contracts";
import type { EditableDeckQuestion, MatchState } from "@/lib/game-engine";
import {
  createLiveRoom,
  deleteLiveRoom,
  listTeacherActiveLiveRooms,
  type CreatedLiveRoomResult,
  type LiveRoomDoc,
  type LiveRoomHostQuestion,
} from "@/lib/live-room-firestore";
import {
  listRecentTeacherDecks,
  type SavedTeacherDeck,
} from "@/lib/teacher-firestore";

interface LobbyShareDevicesPanelProps {
  current: MatchState;
  activeQuestions: EditableDeckQuestion[];
  userUid: string | undefined;
}

export function LobbyShareDevicesPanel({
  current,
  activeQuestions,
  userUid,
}: LobbyShareDevicesPanelProps) {
  const [pacingMode, setPacingMode] =
    useState<LiveRoomPacingMode>("live_sync");
  const [allowCustomName, setAllowCustomName] = useState(false);
  const [savedDecks, setSavedDecks] = useState<SavedTeacherDeck[]>([]);
  const [extraDeckIds, setExtraDeckIds] = useState<string[]>([]);
  const [activeRooms, setActiveRooms] = useState<LiveRoomDoc[]>([]);
  const [createdRoom, setCreatedRoom] = useState<CreatedLiveRoomResult | null>(
    null,
  );
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState<string | null>(null);

  const refreshRoomsAndDecks = useCallback(async () => {
    if (!userUid) {
      setSavedDecks([]);
      setActiveRooms([]);
      return;
    }
    const [decks, rooms] = await Promise.all([
      listRecentTeacherDecks(userUid, 10).catch(() => []),
      listTeacherActiveLiveRooms(userUid, 20).catch(() => []),
    ]);
    setSavedDecks(decks.filter((d) => d.deckId !== current.deckId));
    setActiveRooms(rooms);
  }, [current.deckId, userUid]);

  useEffect(() => {
    void refreshRoomsAndDecks();
  }, [refreshRoomsAndDecks]);

  function toggleExtraDeck(deckId: string) {
    setExtraDeckIds((prev) =>
      prev.includes(deckId)
        ? prev.filter((id) => id !== deckId)
        : [...prev, deckId],
    );
  }

  async function handleCreateLiveRoom() {
    if (!userUid) {
      setErrorMsg(
        "Faça login como professor para criar salas compartilhadas por QR Code.",
      );
      return;
    }
    if (activeQuestions.length === 0) {
      setErrorMsg("Ative pelo menos 1 questão no baralho antes de compartilhar.");
      return;
    }

    setErrorMsg(null);
    setCreating(true);
    try {
      const mergedQuestions: LiveRoomHostQuestion[] = activeQuestions.map(
        (q) => {
          const copy = { ...q };
          delete (copy as { enabled?: unknown }).enabled;
          return {
            ...copy,
            gameTitle: current.lessonTitle,
          };
        },
      );

      let totalGames = 1;
      for (const extraId of extraDeckIds) {
        const deck = savedDecks.find((d) => d.deckId === extraId);
        if (!deck) continue;
        totalGames += 1;
        for (const q of deck.gameDeck.questions) {
          mergedQuestions.push({
            ...q,
            id: `${deck.deckId}_${q.id}`,
            gameTitle: deck.title,
          });
        }
      }

      const combinedTitle =
        totalGames > 1
          ? `${current.lessonTitle} (+${totalGames - 1} ${totalGames - 1 === 1 ? "jogo" : "jogos"})`
          : current.lessonTitle;

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://aulaplay-web.web.app";

      const result = await createLiveRoom({
        ownerUid: userUid,
        sessionId: current.sessionId,
        deckId: current.deckId,
        lessonId: current.lessonId,
        title: combinedTitle,
        ...(current.subject ? { subject: current.subject } : {}),
        ...(current.grade ? { grade: current.grade } : {}),
        bnccCodes: current.bnccCodes,
        pacingMode,
        allowCustomName,
        questions: mergedQuestions,
        totalGames,
        origin,
      });

      setCreatedRoom(result);
      await refreshRoomsAndDecks();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a sala compartilhada.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleCloseRoom(pin: string) {
    await deleteLiveRoom(pin).catch(() => {});
    if (createdRoom?.pin === pin) {
      setCreatedRoom(null);
    }
    await refreshRoomsAndDecks();
  }

  function handleCopyJoinLink(pin: string) {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return;
    }
    const url = `${window.location.origin}/j/${pin}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedPin(pin);
      setTimeout(() => setCopiedPin(null), 2000);
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-indigo-200 bg-white p-4 sm:p-6 shadow-sm dark:border-indigo-900/70 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
              Dispositivos dos Alunos · Multi-Salas
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              QR Code + Código (PIN)
            </span>
          </div>
          <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
            Compartilhar Jogos para Celulares e Tablets
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Gere um QR Code e código de 6 dígitos para os alunos responderem nos
            próprios dispositivos e ranquearem na lista ao final.
          </p>
        </div>

        <button
          type="button"
          disabled={creating || !userUid}
          onClick={() => void handleCreateLiveRoom()}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
        >
          {creating
            ? "Gerando sala..."
            : "Gerar QR Code e Código (PIN)"}
        </button>
      </div>

      {!userUid && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Faça login como professor (menu superior) para criar salas
          compartilhadas por QR Code e gerenciar múltiplas salas ativas.
        </p>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          {errorMsg}
        </p>
      )}

      {/* Room options */}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Condução dos jogos na sala:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                {
                  id: "live_sync",
                  label: "Ao Vivo na Lousa (professor avança)",
                },
                {
                  id: "self_paced",
                  label: "Ritmo Próprio (cada aluno avança)",
                },
              ] as Array<{ id: LiveRoomPacingMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={pacingMode === opt.id}
                onClick={() => setPacingMode(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  pacingMode === opt.id
                    ? "bg-slate-900 text-white dark:bg-indigo-600"
                    : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Identificação dos alunos no ranking:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={!allowCustomName}
              onClick={() => setAllowCustomName(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                !allowCustomName
                  ? "bg-slate-900 text-white dark:bg-indigo-600"
                  : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              Apelidos Seguros (LGPD)
            </button>
            <button
              type="button"
              aria-pressed={allowCustomName}
              onClick={() => setAllowCustomName(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                allowCustomName
                  ? "bg-slate-900 text-white dark:bg-indigo-600"
                  : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              Permitir Nome Curto / Iniciais
            </button>
          </div>
        </div>
      </div>

      {/* Multi-game playlist */}
      {savedDecks.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Incluir outros jogos na mesma sala (opcional · soma no mesmo ranking):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {savedDecks.slice(0, 6).map((deck) => {
              const checked = extraDeckIds.includes(deck.deckId);
              return (
                <label
                  key={deck.deckId}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    checked
                      ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/70 dark:text-indigo-200"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleExtraDeck(deck.deckId)}
                    className="mr-1.5 accent-indigo-600"
                  />
                  {deck.title} ({deck.questionCount}q)
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Newly created room QR Code + PIN projection card */}
      {createdRoom && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-5 rounded-2xl border-2 border-indigo-400 bg-indigo-50/60 p-4 sm:p-5 dark:border-indigo-600 dark:bg-indigo-950/40">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <div
              aria-label={`QR Code da sala ${createdRoom.pin}`}
              className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xs [&>svg]:h-32 [&>svg]:w-32"
              dangerouslySetInnerHTML={{ __html: createdRoom.qrSvg }}
            />
            <div>
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                Sala Criada
              </span>
              <p className="mt-1 font-mono text-3xl sm:text-4xl font-black tracking-widest text-indigo-900 dark:text-indigo-200">
                {createdRoom.pin}
              </p>
              <p className="mt-1 break-all text-xs text-slate-700 dark:text-slate-300">
                {createdRoom.joinUrl}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyJoinLink(createdRoom.pin)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copiedPin === createdRoom.pin ? "Link Copiado!" : "Copiar Link"}
            </button>
            <Link
              href={`/play/${createdRoom.sessionId}?livePin=${createdRoom.pin}`}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white shadow hover:bg-indigo-500"
            >
              Abrir Painel da Sala →
            </Link>
          </div>
        </div>
      )}

      {/* Multi-room active list */}
      {activeRooms.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Minhas Salas Ativas ({activeRooms.length})
          </h3>
          <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            {activeRooms.map((room) => (
              <li
                key={room.pin}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-xs font-black text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                      PIN {room.pin}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {room.playerCount} aluno(s) ·{" "}
                      {room.pacingMode === "self_paced"
                        ? "Ritmo Próprio"
                        : "Ao Vivo"}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {room.title}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyJoinLink(room.pin)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {copiedPin === room.pin ? "Copiado" : "Link"}
                  </button>
                  <Link
                    href={`/play/${room.sessionId || current.sessionId}?livePin=${room.pin}`}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-500"
                  >
                    Abrir
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleCloseRoom(room.pin)}
                    className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300"
                  >
                    Encerrar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
