"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicGameSession } from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  buildApiUrl,
  consumeClientIngestWarning,
  regenerateSingleQuestionWithKeyClient,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
} from "@/lib/client-ingest";
import { buildGameDeckFromMatchState } from "@/lib/deck-portability";
import {
  loadDeckFactBankSummary,
  type FactBankSummary,
} from "@/lib/fact-store-idb";
import {
  createInitialMatchState,
  gameReducer,
  GAMESHOW_BONUS_INTERVAL_OPTIONS,
  getActiveQuestions,
  getGameshowState,
  getTugOfWarState,
  MEMORY_GAME_PAIR_OPTIONS,
  TUG_OF_WAR_TARGET_OPTIONS,
  type AnswerTurnMode,
  type EditableDeckQuestion,
  type GameDynamic,
  type MatchState,
} from "@/lib/game-engine";
import { loadMatchState, saveMatchState } from "@/lib/match-storage";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherSession,
  saveTeacherDeck,
} from "@/lib/teacher-firestore";
import { LobbyShareDevicesPanel } from "./LobbyShareDevicesPanel";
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
  {
    id: "tug_of_war",
    title: "Cabo de Guerra",
    subtitle: "Duelo lado a lado: quem acertar primeiro puxa a corda para o seu campo.",
  },
  {
    id: "memory_game",
    title: "Jogo da Memória",
    subtitle: "Vire dois cards por rodada: associe perguntas às respostas corretas.",
  },
  {
    id: "gameshow_quiz",
    title: "Gameshow Quiz",
    subtitle:
      "Programa de auditório com ajudas (50/50, 2x, +15s) e Rodadas Bônus.",
  },
  {
    id: "open_the_box",
    title: "Abrir a Caixa",
    subtitle:
      "A turma escolhe o número da caixa e responde à pergunta revelada.",
  },
];

function initState(
  initialSession: PublicGameSession | null,
): MatchState | null {
  if (initialSession) {
    return createInitialMatchState(initialSession);
  }
  return null;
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
  const [ingestWarning, setIngestWarning] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<
    "pptx" | "pdf" | null
  >(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [factBankSummary, setFactBankSummary] =
    useState<FactBankSummary | null>(null);

  const [state, dispatch] = useReducer(
    (prev: MatchState | null, action: Parameters<typeof gameReducer>[1]) =>
      prev ? gameReducer(prev, action) : prev,
    null,
    () => initState(initialSession),
  );

  const [hydratedState, setHydratedState] = useState<MatchState | null>(state);

  useEffect(() => {
    const warning = consumeClientIngestWarning(sessionId);
    if (warning) {
      setIngestWarning(warning);
    }
  }, [sessionId]);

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

  useEffect(() => {
    const deckId = current?.deckId;
    if (!deckId) {
      setFactBankSummary(null);
      return;
    }
    let cancelled = false;
    void loadDeckFactBankSummary(deckId)
      .then((info) => {
        if (!cancelled) {
          setFactBankSummary(info);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFactBankSummary(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [current?.deckId]);

  function safeDispatch(action: Parameters<typeof gameReducer>[1]) {
    if (state) {
      dispatch(action);
    } else if (hydratedState) {
      const next = gameReducer(hydratedState, action);
      setHydratedState(next);
      saveMatchState(next);
    }
  }

  function handleStartGame() {
    if (!current) return;
    const started = gameReducer(current, {
      type: "START_GAME",
      nowMs: Date.now(),
    });
    saveMatchState(started);
    router.push(`/play/${sessionId}`);
  }

  async function handleSaveDeckToAccount(asCopy: boolean) {
    if (!current || !user?.uid) {
      throw new Error("Faça login como professor para salvar o baralho.");
    }
    const deck = buildGameDeckFromMatchState(current, { asCopy });
    await saveTeacherDeck(user.uid, deck, current.source);
    const updatedState: MatchState = {
      ...current,
      deckId: deck.deckId,
      lessonId: deck.lessonId,
      lessonTitle: deck.title,
      bnccCodes: deck.metadata.bnccCodes,
    };
    setHydratedState(updatedState);
    saveMatchState(updatedState);
  }

  async function handleRegenerateQuestionWithAi(
    question: EditableDeckQuestion,
  ) {
    if (!current) return;
    const aiKey = user?.uid
      ? await getActiveAiKeyForTeacher(user.uid)
      : null;
    if (!aiKey) {
      throw new Error(STATIC_VISION_GUIDANCE_MESSAGE);
    }
    const fresh = await regenerateSingleQuestionWithKeyClient(
      question,
      current.lessonTitle,
      aiKey,
      { deckId: current.deckId },
    );
    safeDispatch({
      type: "UPDATE_QUESTION",
      questionId: question.id,
      patch: {
        prompt: fresh.prompt,
        options: fresh.options,
        correctOptionId: fresh.correctOptionId,
        explanation: fresh.explanation,
        bnccCode: fresh.bnccCode,
      },
    });
  }

  async function handleExportDeck(format: "pptx" | "pdf") {
    if (!current || activeQuestions.length === 0 || exportingFormat) return;
    setExportError(null);
    setExportingFormat(format);
    try {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      const deck = buildGameDeckFromMatchState(current);
      const { exportDeckAsPdf, exportDeckAsPptx } = await import(
        "@/lib/deck-export"
      );
      if (format === "pptx") {
        await exportDeckAsPptx(deck, current.lessonTitle);
      } else {
        await exportDeckAsPdf(deck, current.lessonTitle);
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Não foi possível exportar o baralho agora.",
      );
    } finally {
      setExportingFormat(null);
    }
  }

  if (loadFailed) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Sessão não encontrada ou expirada
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Volte para a tela inicial para escolher uma aula demo ou importar um
            novo material.
          </p>
          <Link
            href="/"
            className="touch-target mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Voltar ao início
          </Link>
        </div>
      </main>
    );
  }

  if (!current) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg items-center justify-center">
        <progress aria-label="Carregando lobby" className="loading-spinner" />
      </main>
    );
  }

  const activeQuestions = getActiveQuestions(current.questions);

  return (
    <main className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <div className="mobile-safe-shell mx-auto w-full max-w-6xl flex-1">
        {/* Cabeçalho da Aula */}
        <header className="mb-6 sm:mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-700 px-3.5 py-1 text-xs font-semibold text-white">
                {current.dynamic === "collective_challenge"
                  ? "Turma na Lousa (Zero-Celular)"
                  : current.dynamic === "tug_of_war"
                    ? "Cabo de Guerra na Lousa (Zero-Celular)"
                    : current.dynamic === "memory_game"
                      ? "Jogo da Memória na Lousa (Zero-Celular)"
                      : current.dynamic === "gameshow_quiz"
                        ? "Gameshow Quiz na Lousa (Zero-Celular)"
                        : current.dynamic === "open_the_box"
                          ? "Abrir a Caixa na Lousa (Zero-Celular)"
                          : "Equipes na Lousa (Zero-Celular)"}
              </span>
              {current.subject && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {current.subject}
                </span>
              )}
              {current.grade && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {current.grade}
                </span>
              )}
              {current.bnccCodes.map((code) => (
                <span
                  key={code}
                  className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                >
                  {code}
                </span>
              ))}
              {factBankSummary && (
                <span
                  title={`Banco vetorial de fatos ativo (${factBankSummary.embeddingModel})`}
                  className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200"
                >
                  Banco Vetorial: {factBankSummary.totalFacts} fatos
                </span>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">
              {current.lessonTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {activeQuestions.length} questões prontas · 1 clique para projetar
              na lousa (100% offline-first após carregar).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {safeReturnUrl && (
              <a
                href={safeReturnUrl}
                className="touch-target justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Voltar para a Aula
              </a>
            )}
            <ThemeToggle />
            <button
              type="button"
              disabled={activeQuestions.length === 0 || exportingFormat !== null}
              aria-busy={exportingFormat === "pptx"}
              onClick={() => void handleExportDeck("pptx")}
              className="touch-target rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {exportingFormat === "pptx" ? "Gerando PPTX…" : "⬇ Exportar PPTX"}
            </button>
            <button
              type="button"
              disabled={activeQuestions.length === 0 || exportingFormat !== null}
              aria-busy={exportingFormat === "pdf"}
              onClick={() => void handleExportDeck("pdf")}
              className="touch-target rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {exportingFormat === "pdf" ? "Gerando PDF…" : "⬇ Exportar PDF"}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              Revisar Perguntas ({activeQuestions.length})
            </button>
            <button
              type="button"
              onClick={handleStartGame}
              className="hidden lg:inline-flex items-center justify-center rounded-xl bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-indigo-500"
            >
              Iniciar Jogo →
            </button>
          </div>
        </header>

        {exportError && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-medium">{exportError}</p>
            <button
              type="button"
              onClick={() => setExportError(null)}
              aria-label="Fechar erro de exportação"
              className="rounded-lg px-2 py-1 text-xs font-semibold text-red-900 hover:bg-red-100 dark:text-red-200 dark:hover:bg-red-900/60"
            >
              Fechar
            </button>
          </div>
        )}

        {ingestWarning && (
          <div
            role="status"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <div>
              <p className="font-bold">Aviso sobre a geração das perguntas</p>
              <p className="mt-0.5 text-amber-900 dark:text-amber-200">{ingestWarning}</p>
            </div>
            <button
              type="button"
              onClick={() => setIngestWarning(null)}
              aria-label="Dispensar aviso"
              className="rounded-lg px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/60"
            >
              Fechar
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Dinâmicas de Jogo */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Dinâmica do Jogo
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Reaproveita o mesmo baralho de {activeQuestions.length} perguntas
              em diferentes formatos de sala.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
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
                        ? "border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/60"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700"
                    }`}
                  >
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {card.title}
                    </span>
                    <span className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {card.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {current.dynamic === "tug_of_war" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Meta de puxadas para vencer:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {TUG_OF_WAR_TARGET_OPTIONS.map((target) => {
                      const active =
                        getTugOfWarState(current).targetPulls === target;
                      return (
                        <button
                          key={target}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_TUG_OF_WAR_TARGET",
                              targetPulls: target,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                            active
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {target} puxadas
                        </button>
                      );
                    })}
                    {!TUG_OF_WAR_TARGET_OPTIONS.includes(
                      getTugOfWarState(current).targetPulls as 3 | 5 | 8,
                    ) && (
                      <span className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white">
                        {getTugOfWarState(current).targetPulls}{" "}
                        {getTugOfWarState(current).targetPulls === 1
                          ? "puxada"
                          : "puxadas"}{" "}
                        (automático)
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {activeQuestions.length <
                  getTugOfWarState(current).targetPulls
                    ? `Baralho com ${activeQuestions.length} questão(ões): se terminar antes da meta, vence quem tiver puxado a corda para o seu lado.`
                    : "A primeira equipe a acertar a pergunta puxa a corda 1 passo. Quem atingir a meta primeiro vence imediatamente!"}
                </p>
              </div>
            )}

            {current.dynamic === "memory_game" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Número de pares:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {MEMORY_GAME_PAIR_OPTIONS.map((pairOpt) => {
                      const isActive = current.memoryPairs === pairOpt;
                      const tooMany = pairOpt > activeQuestions.length;
                      return (
                        <button
                          key={pairOpt}
                          type="button"
                          disabled={tooMany}
                          aria-pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_MEMORY_PAIRS",
                              pairs: pairOpt,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-40 ${
                            isActive
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {pairOpt} pares
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {activeQuestions.length < current.memoryPairs
                    ? `Baralho com ${activeQuestions.length} questão(ões): serão usados ${activeQuestions.length} par(es).`
                    : "Vire dois cards por rodada. Pares corretos ficam descobertos; pares errados voltam à face inicial."}
                </p>
              </div>
            )}

            {current.dynamic === "gameshow_quiz" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Rodada Bônus (&ldquo;Cartas da Sorte&rdquo;):
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {GAMESHOW_BONUS_INTERVAL_OPTIONS.map((intervalOpt) => {
                      const isActive =
                        getGameshowState(current).bonusInterval === intervalOpt;
                      return (
                        <button
                          key={intervalOpt}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_GAMESHOW_BONUS_INTERVAL",
                              bonusInterval: intervalOpt,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                            isActive
                              ? "bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          A cada {intervalOpt} questões
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {activeQuestions.length <=
                  getGameshowState(current).bonusInterval
                    ? `Baralho com ${activeQuestions.length} questão(ões): a partida segue direto até o pódio final (rodada bônus dispara quando há questões restantes após o bloco).`
                    : "Ao completar o bloco de questões, uma equipe escolhe 1 de 3 Cartas da Sorte (+300, +500 ou 2x na próxima) antes de prosseguir!"}
                </p>
              </div>
            )}

            {current.dynamic === "open_the_box" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-800/70 dark:bg-teal-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Caixas com bônus surpresa (+200 / 2x):
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { enabled: true, label: "Incluir" },
                      { enabled: false, label: "Desativar" },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={
                          (current.openBoxBonusEnabled ?? true) === opt.enabled
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_OPEN_BOX_BONUS",
                            enabled: opt.enabled,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.openBoxBonusEnabled ?? true) === opt.enabled
                            ? "bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {activeQuestions.length > 20
                    ? `Baralho com ${activeQuestions.length} questões: serão sorteadas 20 caixas numeradas para a lousa.`
                    : `A grade terá ${activeQuestions.length} caixa(s) numerada(s), embaralhadas, cada uma com uma pergunta.`}
                  {(current.openBoxBonusEnabled ?? true) &&
                    " Algumas caixas escondem +200 pontos ou 2x na resposta certa."}
                </p>
              </div>
            )}

            {(current.dynamic === "team_battle" ||
              (current.dynamic === "gameshow_quiz" &&
                current.teams.length > 1)) && (
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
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
                        ? "bg-slate-900 text-white dark:bg-indigo-600"
                        : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-6 shadow-sm dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Modo Turma Toda
                </h2>
                <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                  Sem Equipes · Meta 80%
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                Toda a sala joga unida, sem divisão por times nem placar
                competitivo entre equipes.
              </p>
              <ul className="mt-4 space-y-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  <strong>1 resposta por questão:</strong> a turma debate e
                  escolhe em consenso a alternativa na lousa.
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  <strong>Avanço direto:</strong> após revelar o gabarito, o
                  jogo segue direto para a próxima questão sem placar de times.
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  <strong>Objetivo coletivo:</strong> alcançar pelo menos{" "}
                  <strong>80% de acertos</strong> no Termômetro Pedagógico.
                </li>
              </ul>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {current.dynamic === "tug_of_war"
                    ? "Equipes Duelistas (2)"
                    : current.dynamic === "memory_game"
                      ? current.teams.length === 1
                        ? "Modo Turma Toda (1 grupo)"
                        : "Equipes no Jogo da Memória (2)"
                      : (current.dynamic === "gameshow_quiz" ||
                            current.dynamic === "open_the_box") &&
                          current.teams.length === 1
                        ? "Turma Inteira (1 grupo)"
                        : `Equipes (${current.teams.length})`}
                </h2>
                {current.dynamic === "tug_of_war" ? (
                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                    Lado Esquerdo × Lado Direito
                  </span>
                ) : current.dynamic === "memory_game" ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { count: 1, label: "Turma Toda" },
                      { count: 2, label: "2 Equipes" },
                    ].map((opt) => (
                      <button
                        key={opt.count}
                        type="button"
                        aria-pressed={current.teams.length === opt.count}
                        onClick={() =>
                          safeDispatch({
                            type: "SET_TEAM_COUNT",
                            count: opt.count,
                          })
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          current.teams.length === opt.count
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {((current.dynamic === "gameshow_quiz" ||
                      current.dynamic === "open_the_box")
                      ? [1, 2, 3, 4, 5, 6]
                      : [2, 3, 4, 5, 6]
                    ).map((count) => (
                      <button
                        key={count}
                        type="button"
                        aria-label={
                          count === 1
                            ? "1 equipe (Turma inteira)"
                            : `${count} equipes`
                        }
                        aria-pressed={current.teams.length === count}
                        onClick={() =>
                          safeDispatch({ type: "SET_TEAM_COUNT", count })
                        }
                        className={`h-8 min-w-[2rem] px-2 rounded-lg text-xs font-bold ${
                          current.teams.length === count
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2.5">
                {current.teams.map((team, idx) => (
                  <div
                    key={team.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    {current.dynamic === "tug_of_war" && (
                      <span className="shrink-0 rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        {idx === 0 ? "Esq" : "Dir"}
                      </span>
                    )}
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
                      className="h-9 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-1"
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
                      className="min-w-0 flex-1 bg-transparent text-base sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Compartilhar para dispositivos (QR Code + PIN, Multi-Salas) */}
        <LobbyShareDevicesPanel
          current={current}
          activeQuestions={activeQuestions}
          userUid={user?.uid}
        />

        {/* Prévia compacta das questões */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Prévia do Baralho ({activeQuestions.length} questões ativas)
            </h2>
            <Link
              href="/"
              className="touch-target px-2 text-xs font-semibold text-slate-600 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Trocar aula
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeQuestions.map((question, idx) => (
              <div
                key={question.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Q{idx + 1}</span>
                  <div className="flex items-center gap-1.5">
                    {question.confidence === "needs_review" && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        IA
                      </span>
                    )}
                    <span>{question.timeLimitSeconds}s</span>
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {question.prompt}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Barra inferior fixa mobile/tablet para o CTA primário */}
      <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
          >
            Revisar ({activeQuestions.length})
          </button>
          <button
            type="button"
            onClick={handleStartGame}
            className="flex-1 rounded-xl bg-indigo-600 px-5 py-3 text-center text-base font-bold text-white shadow-sm hover:bg-indigo-500"
          >
            Iniciar Jogo →
          </button>
        </div>
      </div>

      <QuestionReviewDrawer
        open={drawerOpen}
        questions={current.questions}
        dispatch={safeDispatch}
        onClose={() => setDrawerOpen(false)}
        canSaveDeck={Boolean(user?.uid)}
        onSaveDeck={handleSaveDeckToAccount}
        onRegenerateQuestion={handleRegenerateQuestionWithAi}
      />
    </main>
  );
}
