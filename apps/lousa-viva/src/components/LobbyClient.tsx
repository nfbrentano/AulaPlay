"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  GameDeck,
  PublicGameSession,
  RealtimeHostStateSync,
  RealtimeServerToHostMessage,
} from "@lousa-viva/contracts/schemas";
import QRCode from "qrcode";
import { useAuth } from "@/components/AuthProvider";
import {
  buildApiUrl,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import { getRealtimeWsUrl } from "@/lib/env";
import {
  createInitialMatchState,
  gameReducer,
  getActiveQuestions,
  type AnswerTurnMode,
  type GameDynamic,
  type GameMode,
  type MatchState,
} from "@/lib/game-engine";
import { loadMatchState, saveMatchState } from "@/lib/match-storage";
import {
  buildPartyWebSocketUrl,
  saveQrRoomCredentials,
  type QrRoomCredentials,
} from "@/lib/realtime-client";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherSession,
  publishPublicRoom,
} from "@/lib/teacher-firestore";
import { QuestionReviewDrawer } from "./QuestionReviewDrawer";

interface LobbyClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
  safeReturnUrl?: string;
}

const DYNAMIC_CARDS: ReadonlyArray<{
  id: GameDynamic;
  title: string;
  subtitle: string;
}> = [
  {
    id: "team_battle",
    title: "Batalha de Equipes",
    subtitle: "Padrão · Curingas 50/50 e 2x Pontos de uso único por equipe.",
  },
  {
    id: "classic",
    title: "Clássico / Relâmpago",
    subtitle: "Bônus de velocidade e sequência (streak) por acertos seguidos.",
  },
  {
    id: "collective_challenge",
    title: "Desafio Coletivo",
    subtitle: "Modo cooperativo: toda a turma junta rumo à meta de 80% de acertos.",
  },
];

function initState(
  sessionId: string,
  initialSession: PublicGameSession | null,
): MatchState | null {
  if (initialSession) {
    return createInitialMatchState(initialSession);
  }
  return loadMatchState(sessionId);
}

export function LobbyClient({
  sessionId: propSessionId,
  initialSession,
  safeReturnUrl,
}: LobbyClientProps) {
  const sessionId = resolveDynamicRouteParam(
    propSessionId,
    "session",
    /^\/lobby\/([^/]+)/,
  );
  const router = useRouter();
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const [selectedMode, setSelectedMode] = useState<GameMode>("teams_board");
  const [qrRoom, setQrRoom] = useState<QrRoomCredentials | null>(null);
  const [qrProvisioning, setQrProvisioning] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [safeNicknamesOnly, setSafeNicknamesOnly] = useState(true);
  const [mirrorOptionText, setMirrorOptionText] = useState(true);
  const [realtimeSync, setRealtimeSync] =
    useState<RealtimeHostStateSync | null>(null);
  const qrWsRef = useRef<WebSocket | null>(null);

  const [state, dispatch] = useReducer(
    (prev: MatchState | null, action: Parameters<typeof gameReducer>[1]) =>
      prev ? gameReducer(prev, action) : prev,
    null,
    () => initState(sessionId, initialSession),
  );

  const [hydratedState, setHydratedState] = useState<MatchState | null>(state);

  useEffect(() => {
    if (state) {
      setHydratedState(state);
      saveMatchState(state);
      return;
    }

    const stored = loadMatchState(sessionId);
    if (stored) {
      setHydratedState(stored);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        if (shouldUseClientSideIngest()) {
          if (user?.uid) {
            const saved = await loadTeacherSession(user.uid, sessionId);
            if (!cancelled && saved?.session) {
              const created = createInitialMatchState(saved.session);
              setHydratedState(created);
              saveMatchState(created);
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
          const created = createInitialMatchState(sessionData);
          setHydratedState(created);
          saveMatchState(created);
        }
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [sessionId, state, user?.uid]);

  const current = state ?? hydratedState;

  function safeDispatch(action: Parameters<typeof gameReducer>[1]) {
    if (state) {
      dispatch(action);
    } else if (hydratedState) {
      const next = gameReducer(hydratedState, action);
      setHydratedState(next);
      saveMatchState(next);
    }
  }

  useEffect(() => {
    if (selectedMode !== "qr_live" || !qrRoom || !current) {
      return;
    }

    const active = getActiveQuestions(current.questions);
    const deckPayload: GameDeck = {
      deckId: current.deckId,
      lessonId: current.lessonId,
      contentHash: current.deckId,
      title: current.lessonTitle,
      metadata: {
        ...(current.subject ? { subject: current.subject } : {}),
        ...(current.grade ? { grade: current.grade } : {}),
        bnccCodes: current.bnccCodes,
        extractionMode: "deterministic",
      },
      questions: active,
      createdAt: new Date().toISOString(),
    };

    const ws = new WebSocket(
      buildPartyWebSocketUrl(qrRoom.realtimeWsUrl, qrRoom.pin),
    );
    qrWsRef.current = ws;

    ws.addEventListener("open", () => {
      ws.send(
        JSON.stringify({
          type: "HOST_INIT_ROOM",
          hostToken: qrRoom.hostToken,
          sessionId,
          gameDeck: deckPayload,
          settings: {
            safeNicknamesOnly,
            mirrorOptionText,
            maxPlayers: 60,
          },
        }),
      );
    });

    ws.addEventListener("message", (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as RealtimeServerToHostMessage;
        if (msg.type === "HOST_STATE_SYNC") {
          setRealtimeSync(msg);
        }
      } catch {
        // Ignore non-JSON frames
      }
    });

    return () => {
      ws.close();
      qrWsRef.current = null;
    };
  }, [qrRoom, selectedMode]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSelectMode(mode: GameMode) {
    setSelectedMode(mode);
    if (mode !== "qr_live" || qrRoom) {
      return;
    }
    setQrError(null);
    setQrProvisioning(true);
    try {
      if (shouldUseClientSideIngest()) {
        if (!user?.uid) {
          setQrError("Faça login como professor para criar uma sala QR Code.");
          return;
        }
        const pin = String(Math.floor(100_000 + Math.random() * 900_000));
        const hostToken =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        const realtimeWsUrl = getRealtimeWsUrl();
        const joinUrl = `${window.location.origin}/j/${pin}`;
        const qrSvg = await QRCode.toString(joinUrl, {
          type: "svg",
          width: 280,
          margin: 2,
        });
        await publishPublicRoom(user.uid, {
          pin,
          realtimeWsUrl,
          deckTitle: current?.lessonTitle ?? hydratedState?.lessonTitle ?? "AulaPlay",
        });
        const roomData: QrRoomCredentials = {
          pin,
          joinUrl,
          qrSvg,
          hostToken,
          realtimeWsUrl,
        };
        setQrRoom(roomData);
        saveQrRoomCredentials(sessionId, roomData);
        return;
      }

      const res = await fetch(buildApiUrl("/api/rooms"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = (await res.json()) as QrRoomCredentials & { message?: string };
      if (!res.ok || !data.pin) {
        setQrError(data.message ?? "Não foi possível criar a sala QR Code.");
      } else {
        setQrRoom(data);
        saveQrRoomCredentials(sessionId, data);
      }
    } catch {
      setQrError("Falha de rede ao criar sala QR Code.");
    } finally {
      setQrProvisioning(false);
    }
  }

  function updateQrSettings(nextSafe: boolean, nextMirror: boolean) {
    setSafeNicknamesOnly(nextSafe);
    setMirrorOptionText(nextMirror);
    if (
      qrRoom &&
      qrWsRef.current &&
      qrWsRef.current.readyState === WebSocket.OPEN
    ) {
      qrWsRef.current.send(
        JSON.stringify({
          type: "HOST_UPDATE_SETTINGS",
          hostToken: qrRoom.hostToken,
          settings: {
            safeNicknamesOnly: nextSafe,
            mirrorOptionText: nextMirror,
          },
        }),
      );
    }
  }

  function handleKickPlayer(playerId: string) {
    if (
      !qrRoom ||
      !qrWsRef.current ||
      qrWsRef.current.readyState !== WebSocket.OPEN
    ) {
      return;
    }
    qrWsRef.current.send(
      JSON.stringify({
        type: "HOST_KICK_PLAYER",
        hostToken: qrRoom.hostToken,
        playerId,
      }),
    );
  }

  function handleStartGame() {
    if (!current) return;
    if (selectedMode === "qr_live" && qrRoom) {
      saveQrRoomCredentials(sessionId, qrRoom);
      saveMatchState(current);
      router.push(`/play/${sessionId}?mode=qr_live&pin=${qrRoom.pin}`);
      return;
    }
    const started = gameReducer(current, {
      type: "START_GAME",
      nowMs: Date.now(),
    });
    saveMatchState(started);
    router.push(`/play/${sessionId}`);
  }

  if (loadFailed) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Sessão não encontrada ou expirada
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Volte para a tela inicial para escolher uma aula demo ou importar um
            novo material.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Voltar ao início
          </Link>
        </div>
      </main>
    );
  }

  if (!current) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <progress aria-label="Carregando lobby" className="loading-spinner" />
      </main>
    );
  }

  const activeQuestions = getActiveQuestions(current.questions);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-6xl">
        {/* Cabeçalho da Aula */}
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={selectedMode === "teams_board"}
                onClick={() => void handleSelectMode("teams_board")}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                  selectedMode === "teams_board"
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                {current.dynamic === "collective_challenge"
                  ? "Turma na Lousa (Zero-Celular)"
                  : "Equipes na Lousa (Zero-Celular)"}
              </button>
              <button
                type="button"
                aria-pressed={selectedMode === "qr_live"}
                onClick={() => void handleSelectMode("qr_live")}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                  selectedMode === "qr_live"
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                QR Code Ao Vivo (Celulares)
              </button>
              {current.subject && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  {current.subject}
                </span>
              )}
              {current.grade && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  {current.grade}
                </span>
              )}
              {current.bnccCodes.map((code) => (
                <span
                  key={code}
                  className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800"
                >
                  {code}
                </span>
              ))}
            </div>
            <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
              {current.lessonTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {activeQuestions.length} questões prontas · 1 clique para projetar
              na lousa (100% offline-first após carregar).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {safeReturnUrl && (
              <a
                href={safeReturnUrl}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Voltar para a Aula
              </a>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-900 hover:bg-indigo-100"
            >
              Revisar Perguntas ({activeQuestions.length})
            </button>
            <button
              type="button"
              onClick={handleStartGame}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-indigo-500"
            >
              Iniciar Jogo →
            </button>
          </div>
        </header>

        {selectedMode === "qr_live" && (
          <section className="mb-6 rounded-2xl border-2 border-indigo-200 bg-white p-6 shadow-sm">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
                {qrProvisioning && (
                  <progress
                    aria-label="Gerando sala QR Code"
                    className="loading-spinner"
                  />
                )}
                {qrError && (
                  <p className="text-sm font-semibold text-red-700">
                    {qrError}
                  </p>
                )}
                {qrRoom && (
                  <>
                    <div
                      aria-label={`QR Code para entrar na sala ${qrRoom.pin}`}
                      className="rounded-xl bg-white p-3 shadow-sm"
                      dangerouslySetInnerHTML={{ __html: qrRoom.qrSvg }}
                    />
                    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      PIN da Sala
                    </p>
                    <p className="font-mono text-4xl font-black tracking-widest text-indigo-700">
                      {qrRoom.pin}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 break-all">
                      {qrRoom.joinUrl}
                    </p>
                  </>
                )}
              </div>

              <div className="space-y-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Participantes Conectados ({realtimeSync?.players.length ?? 0})
                    </h2>
                    <p className="text-xs text-slate-600">
                      Sem cadastro e sem coleta de dados pessoais (LGPD).
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={safeNicknamesOnly}
                      onChange={(e) =>
                        updateQrSettings(e.target.checked, mirrorOptionText)
                      }
                      className="h-4 w-4 accent-indigo-600"
                    />
                    Apelidos Seguros Automáticos (LGPD)
                  </label>

                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={mirrorOptionText}
                      onChange={(e) =>
                        updateQrSettings(safeNicknamesOnly, e.target.checked)
                      }
                      className="h-4 w-4 accent-indigo-600"
                    />
                    Espelhar texto das alternativas no celular
                  </label>
                </div>

                <div className="min-h-24 rounded-xl border border-slate-200 p-4">
                  {!realtimeSync || realtimeSync.players.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Aguardando alunos escanearem o QR Code ou acessarem{" "}
                      <code>/j</code>...
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {realtimeSync.players.map((player) => (
                        <li
                          key={player.playerId}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-semibold text-slate-800"
                        >
                          <span>{player.nickname}</span>
                          <button
                            type="button"
                            onClick={() => handleKickPlayer(player.playerId)}
                            aria-label={`Remover ${player.nickname}`}
                            className="rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-800 hover:bg-red-200"
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Dinâmicas de Jogo */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-lg font-bold text-slate-900">
              Dinâmica do Jogo
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Reaproveita o mesmo baralho de {activeQuestions.length} perguntas
              em diferentes formatos de sala.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {DYNAMIC_CARDS.map((card) => {
                const selected = current.dynamic === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() =>
                      safeDispatch({ type: "SET_DYNAMIC", dynamic: card.id })
                    }
                    aria-pressed={selected}
                    className={`flex flex-col items-start rounded-xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-indigo-600 bg-indigo-50/70"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                    }`}
                  >
                    <span className="text-sm font-bold text-slate-900">
                      {card.title}
                    </span>
                    <span className="mt-1.5 text-xs text-slate-600">
                      {card.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {current.dynamic === "team_battle" && (
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4">
                <span className="text-sm font-semibold text-slate-800">
                  Registro de respostas na lousa:
                </span>
                {(
                  [
                    { id: "simultaneous", label: "Simultâneo (todas as equipes)" },
                    { id: "turn_based", label: "Por turnos (uma equipe por vez)" },
                  ] as Array<{ id: AnswerTurnMode; label: string }>
                ).map((modeOpt) => (
                  <button
                    key={modeOpt.id}
                    type="button"
                    aria-pressed={current.turnMode === modeOpt.id}
                    onClick={() =>
                      safeDispatch({
                        type: "SET_TURN_MODE",
                        turnMode: modeOpt.id,
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      current.turnMode === modeOpt.id
                        ? "bg-slate-900 text-white"
                        : "border border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {modeOpt.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Equipes (2 a 6) ou Modo Turma Toda */}
          {current.dynamic === "collective_challenge" ? (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Modo Turma Toda
                </h2>
                <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                  Sem Equipes · Meta 80%
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700">
                Toda a sala joga unida, sem divisão por times nem placar
                competitivo entre equipes.
              </p>
              <ul className="mt-4 space-y-2 text-xs font-medium text-slate-700">
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                  <strong>1 resposta por questão:</strong> a turma debate e
                  escolhe em consenso a alternativa na lousa.
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                  <strong>Avanço direto:</strong> após revelar o gabarito, o
                  jogo segue direto para a próxima questão sem placar de times.
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                  <strong>Objetivo coletivo:</strong> alcançar pelo menos{" "}
                  <strong>80% de acertos</strong> no Termômetro Pedagógico.
                </li>
              </ul>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">
                  Equipes ({current.teams.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  {[2, 3, 4, 5, 6].map((count) => (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={current.teams.length === count}
                      onClick={() =>
                        safeDispatch({ type: "SET_TEAM_COUNT", count })
                      }
                      className={`h-8 w-8 rounded-lg text-xs font-bold ${
                        current.teams.length === count
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {current.teams.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <input
                      type="color"
                      aria-label={`Cor da ${team.name}`}
                      value={team.color}
                      onChange={(e) =>
                        safeDispatch({
                          type: "UPDATE_TEAM",
                          teamId: team.id,
                          name: team.name,
                          color: e.target.value,
                        })
                      }
                      className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <input
                      type="text"
                      aria-label={`Nome da ${team.name}`}
                      value={team.name}
                      onChange={(e) =>
                        safeDispatch({
                          type: "UPDATE_TEAM",
                          teamId: team.id,
                          name: e.target.value,
                          color: team.color,
                        })
                      }
                      className="flex-1 bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Prévia compacta das questões */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Prévia do Baralho ({activeQuestions.length} questões ativas)
            </h2>
            <Link
              href="/"
              className="text-xs font-semibold text-slate-600 underline hover:text-slate-900"
            >
              Trocar aula
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeQuestions.map((question, idx) => (
              <div
                key={question.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-bold text-slate-800">Q{idx + 1}</span>
                  <div className="flex items-center gap-1.5">
                    {question.confidence === "needs_review" && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">
                        IA
                      </span>
                    )}
                    <span>{question.timeLimitSeconds}s</span>
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-slate-900">
                  {question.prompt}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <QuestionReviewDrawer
        open={drawerOpen}
        questions={current.questions}
        dispatch={safeDispatch}
        onClose={() => setDrawerOpen(false)}
      />
    </main>
  );
}
