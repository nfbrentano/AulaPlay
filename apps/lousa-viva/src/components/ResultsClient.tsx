"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  GameDeck,
  GameQuestion,
  GameSessionSummary,
  PublicGameSession,
} from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  buildApiUrl,
  generateReinforcementQuestionsWithKeyClient,
  getOptionalApiBaseUrl,
  ingestDeckClient,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import { buildReinforcementDeckFromSummary } from "@/lib/deck-portability";
import {
  createInitialMatchState,
  gameReducer,
  resetMatchStateToLobby,
} from "@/lib/game-engine";
import {
  hydrateMatchFromIngest,
  loadMatchState,
  loadMatchSummary,
  saveMatchState,
} from "@/lib/match-storage";
import {
  analyzeThermometer,
  buildSummaryCsv,
} from "@/lib/pedagogical-report";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherSession,
  saveTeacherDeck,
  saveTeacherSession,
} from "@/lib/teacher-firestore";
import { ReviewMissedModal } from "./ReviewMissedModal";

interface ResultsClientProps {
  sessionId: string;
  initialSummary: GameSessionSummary | null;
  initialSession: PublicGameSession | null;
  safeReturnUrl?: string;
}

const RANK_STYLES: Record<number, string> = {
  1: "border-amber-400 bg-amber-50 dark:border-amber-600 dark:bg-amber-950/40",
  2: "border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60",
  3: "border-orange-300 bg-orange-50/70 dark:border-orange-700 dark:bg-orange-950/40",
};

export function ResultsClient({
  sessionId: propSessionId,
  initialSummary,
  initialSession,
  safeReturnUrl,
}: ResultsClientProps) {
  const sessionId = resolveDynamicRouteParam(
    propSessionId,
    "session",
    /^\/results\/([^/]+)/,
  );
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const [summary, setSummary] = useState<GameSessionSummary | null>(
    initialSummary,
  );
  const [hydrated, setHydrated] = useState(Boolean(initialSummary));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reinforcementBusy, setReinforcementBusy] = useState<
    "direct" | "ai" | null
  >(null);
  const [reinforcementError, setReinforcementError] = useState<string | null>(
    null,
  );
  const [rankingQuery, setRankingQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let activeSummary = loadMatchSummary(sessionId) ?? initialSummary;

      if (!activeSummary && isConfigured && authLoading) {
        return;
      }

      if (!activeSummary && user?.uid) {
        const saved = await loadTeacherSession(user.uid, sessionId).catch(
          () => null,
        );
        if (saved?.summary) {
          activeSummary = saved.summary;
        }
      }

      if (cancelled) return;
      if (activeSummary) {
        setSummary(activeSummary);
      }
      setHydrated(true);

      if (!activeSummary) {
        return;
      }

      if (user?.uid) {
        const localMatch = loadMatchState(sessionId);
        const sessionToSave: PublicGameSession | null =
          initialSession ??
          (localMatch
            ? {
                sessionId,
                source: localMatch.source,
                gameDeck: {
                  deckId: localMatch.deckId,
                  lessonId: localMatch.lessonId,
                  contentHash: "local",
                  title: localMatch.lessonTitle,
                  metadata: {
                    subject: localMatch.subject,
                    grade: localMatch.grade,
                    bnccCodes: localMatch.bnccCodes,
                    extractionMode: "deterministic",
                  },
                  questions: localMatch.questions,
                  createdAt: new Date(
                    localMatch.startedAtMs ?? Date.now(),
                  ).toISOString(),
                },
                createdAt: new Date(
                  localMatch.startedAtMs ?? Date.now(),
                ).toISOString(),
                expiresAt: new Date(
                  Date.now() + 4 * 60 * 60 * 1000,
                ).toISOString(),
                ...(localMatch.returnUrl
                  ? { returnUrl: localMatch.returnUrl }
                  : {}),
              }
            : null);
        if (sessionToSave) {
          void saveTeacherSession(user.uid, sessionToSave, {
            status: "finished",
            summary: activeSummary,
          }).catch(() => {});
        }
      }

      if (
        !shouldUseClientSideIngest() &&
        (initialSession || getOptionalApiBaseUrl())
      ) {
        // Fire-and-forget BFF finish persistence + optional webhook; ignore offline errors
        void fetch(buildApiUrl(`/api/sessions/${sessionId}/finish`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(activeSummary),
        }).catch(() => undefined);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, initialSession, initialSummary, isConfigured, sessionId, user?.uid]);

  function handleDownloadCsv() {
    if (!summary) return;
    const csvContent = buildSummaryCsv(summary);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `lousa-viva-resumo-${summary.sessionId}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }

  function handlePrintPdf() {
    window.print();
  }

  async function handlePlayAgain() {
    let sessionToReplay = initialSession;
    if (!sessionToReplay) {
      if (shouldUseClientSideIngest() && user?.uid) {
        const saved = await loadTeacherSession(user.uid, sessionId).catch(
          () => null,
        );
        if (saved?.session) {
          sessionToReplay = saved.session;
        }
      } else if (!shouldUseClientSideIngest()) {
        try {
          const res = await fetch(buildApiUrl(`/api/sessions/${sessionId}`));
          if (res.ok) {
            sessionToReplay = (await res.json()) as PublicGameSession;
          }
        } catch {
          // Offline fallback handled below
        }
      }
    }

    if (sessionToReplay) {
      let freshMatch = createInitialMatchState(sessionToReplay);
      if (summary?.dynamic && summary.dynamic !== freshMatch.dynamic) {
        freshMatch = gameReducer(freshMatch, {
          type: "SET_DYNAMIC",
          dynamic: summary.dynamic,
        });
      }
      if (summary?.dynamic === "tug_of_war" && summary.tugOfWar?.targetPulls) {
        freshMatch = gameReducer(freshMatch, {
          type: "SET_TUG_OF_WAR_TARGET",
          targetPulls: summary.tugOfWar.targetPulls,
        });
      }
      if (summary?.dynamic === "gameshow_quiz") {
        const prevInterval = loadMatchState(sessionId)?.gameshow?.bonusInterval;
        if (prevInterval === 3 || prevInterval === 5) {
          freshMatch = gameReducer(freshMatch, {
            type: "SET_GAMESHOW_BONUS_INTERVAL",
            bonusInterval: prevInterval,
          });
        }
      }
      saveMatchState(freshMatch);
    } else {
      const localMatch = loadMatchState(sessionId);
      if (localMatch) {
        saveMatchState(resetMatchStateToLobby(localMatch));
      }
    }
    router.push(`/lobby/${sessionId}`);
  }

  async function handleCreateReinforcementQuiz(useAi: boolean) {
    if (!summary) return;
    const currentAnalysis = analyzeThermometer(summary);
    if (currentAnalysis.allAttentionQuestions.length === 0) {
      return;
    }

    setReinforcementError(null);
    setReinforcementBusy(useAi ? "ai" : "direct");

    try {
      let aiQuestions: GameQuestion[] | undefined;
      if (useAi) {
        const aiKey = user?.uid
          ? await getActiveAiKeyForTeacher(user.uid)
          : null;
        if (!aiKey) {
          setReinforcementError(
            "Nenhuma chave de IA ativa encontrada para sua conta. Peça ao admin em /admin ou use 'Criar Quiz de Reforço'.",
          );
          return;
        }
        aiQuestions = await generateReinforcementQuestionsWithKeyClient(
          currentAnalysis.allAttentionQuestions,
          summary.lessonTitle,
          aiKey,
          { deckId: summary.deckId },
        );
      }

      let originalDeck: GameDeck | null = initialSession?.gameDeck ?? null;
      if (!originalDeck) {
        const localMatch = loadMatchState(sessionId);
        if (localMatch) {
          originalDeck = {
            deckId: localMatch.deckId,
            lessonId: localMatch.lessonId,
            contentHash: localMatch.deckId,
            title: localMatch.lessonTitle,
            metadata: {
              ...(localMatch.subject ? { subject: localMatch.subject } : {}),
              ...(localMatch.grade ? { grade: localMatch.grade } : {}),
              bnccCodes: localMatch.bnccCodes,
              extractionMode: "deterministic",
            },
            questions: localMatch.questions,
            createdAt: new Date(
              localMatch.startedAtMs ?? Date.now(),
            ).toISOString(),
          };
        } else if (user?.uid) {
          const saved = await loadTeacherSession(user.uid, sessionId).catch(
            () => null,
          );
          if (saved?.session?.gameDeck) {
            originalDeck = saved.session.gameDeck;
          }
        }
      }

      const reinforcementDeck = buildReinforcementDeckFromSummary({
        summary,
        attentionStats: currentAnalysis.allAttentionQuestions,
        originalDeck,
        aiQuestions,
      });

      if (shouldUseClientSideIngest()) {
        const result = ingestDeckClient(reinforcementDeck, {
          source: "manual_import",
          ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
        });
        if (user?.uid) {
          void saveTeacherDeck(
            user.uid,
            result.gameDeck,
            useAi ? "reinforcement_ai" : "reinforcement_direct",
          ).catch(() => {});
          void saveTeacherSession(user.uid, result.publicSession, {
            status: "lobby",
          }).catch(() => {});
        }
        setReviewOpen(false);
        router.push(`/lobby/${result.sessionId}`);
        return;
      }

      const res = await fetch(buildApiUrl("/api/sessions/from-deck"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameDeck: reinforcementDeck }),
      });
      const data = (await res.json()) as {
        sessionId?: string;
        gameDeck?: GameDeck;
        message?: string;
      };
      if (!res.ok || !data.sessionId) {
        setReinforcementError(
          data.message ?? "Não foi possível criar o quiz de reforço.",
        );
        return;
      }
      if (data.gameDeck) {
        hydrateMatchFromIngest({
          sessionId: data.sessionId,
          gameDeck: data.gameDeck,
          source: "manual_import",
          ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
        });
      }
      setReviewOpen(false);
      router.push(`/lobby/${data.sessionId}`);
    } catch (err) {
      setReinforcementError(
        err instanceof Error
          ? err.message
          : "Falha ao gerar o quiz de reforço.",
      );
    } finally {
      setReinforcementBusy(null);
    }
  }

  if (!hydrated) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
        <progress aria-label="Carregando resultados" className="loading-spinner" />
      </main>
    );
  }

  if (!summary) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Resumo da partida não encontrado
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Inicie uma nova aula pela página inicial para gerar um relatório.
          </p>
          <Link
            href="/"
            className="touch-target mt-5 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Abrir Nova Aula
          </Link>
        </div>
      </main>
    );
  }

  const analysis = analyzeThermometer(summary);
  const isCollective = summary.dynamic === "collective_challenge";
  const isTugOfWar = summary.dynamic === "tug_of_war";
  const isMemoryGame = summary.dynamic === "memory_game";
  const isGameshow = summary.dynamic === "gameshow_quiz";
  const isOpenTheBox = summary.dynamic === "open_the_box";
  const isQrLive = summary.mode === "qr_live";
  const playerRankings = summary.playerRankings ?? [];
  const filteredPlayerRankings = rankingQuery.trim()
    ? playerRankings.filter((p) =>
        p.nickname.toLowerCase().includes(rankingQuery.trim().toLowerCase()),
      )
    : playerRankings;
  const tugSummary = summary.tugOfWar;
  const collectiveQuestionsCorrect = summary.questionStats.reduce(
    (sum, stat) => sum + (stat.correctAnswers > 0 ? 1 : 0),
    0,
  );
  const collectiveGoalReached = analysis.overallAccuracy >= 80;

  return (
    <main className="mobile-safe-shell min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Cabeçalho e Ações Finais */}
        <header className="print-card flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                {isCollective
                  ? "Resultado Coletivo & Termômetro Pedagógico"
                  : isQrLive
                    ? "Ranking dos Alunos & Termômetro Pedagógico"
                    : isTugOfWar
                      ? "Resultado Cabo de Guerra & Termômetro Pedagógico"
                      : isMemoryGame
                        ? "Resultado Jogo da Memória & Termômetro Pedagógico"
                        : isGameshow
                          ? "Resultado Gameshow Quiz & Termômetro Pedagógico"
                          : isOpenTheBox
                            ? "Resultado Abrir a Caixa & Termômetro Pedagógico"
                            : "Pódio & Termômetro Pedagógico"}
              </span>
              {summary.subject && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {summary.subject}
                </span>
              )}
              {summary.grade && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {summary.grade}
                </span>
              )}
              {summary.bnccCodes.map((code) => (
                <span
                  key={code}
                  className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                >
                  {code}
                </span>
              ))}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-slate-100">
              {summary.lessonTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Taxa geral de acerto:{" "}
              <strong className="text-slate-900 dark:text-slate-100">
                {analysis.overallAccuracy}%
              </strong>{" "}
              · {summary.questionStats.length} questões analisadas
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
            <ThemeToggle />
            {analysis.allAttentionQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Revisar Questões com Mais Erro (
                {analysis.allAttentionQuestions.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => void handlePlayAgain()}
              className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              Jogar Novamente
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Baixar CSV
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Imprimir / Salvar PDF
            </button>
            {safeReturnUrl && (
              <a
                href={safeReturnUrl}
                className="touch-target justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Voltar para a Aula
              </a>
            )}
            <Link
              href="/"
              className="touch-target justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Abrir Nova Aula
            </Link>
          </div>
        </header>

        {/* Pódio Animado ou Desempenho Coletivo da Turma */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="print-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            {isCollective ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Desempenho Coletivo da Turma
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      collectiveGoalReached
                        ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200"
                        : "bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-200"
                    }`}
                  >
                    {collectiveGoalReached
                      ? "Meta Cooperativa de 80% Atingida!"
                      : "Meta Cooperativa: 80%"}
                  </span>
                </div>

                <div
                  className={`mt-4 rounded-2xl border-2 p-5 ${
                    collectiveGoalReached
                      ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40"
                      : "border-indigo-200 bg-slate-50 dark:border-indigo-800 dark:bg-slate-800/50"
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <p className="font-mono text-4xl font-black text-slate-900 dark:text-slate-100">
                        {analysis.overallAccuracy}%
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                        {collectiveQuestionsCorrect} de{" "}
                        {summary.questionStats.length} questões acertadas em
                        consenso pela turma
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Modo Turma Toda (sem divisão em equipes)
                    </p>
                  </div>

                  <progress
                    className="collective-progress mt-4"
                    max={100}
                    value={analysis.overallAccuracy}
                    aria-label="Taxa geral de acertos da turma em relação à meta cooperativa de 80%"
                    style={
                      {
                        "--progress-bar-fill": collectiveGoalReached
                          ? "#059669"
                          : "#4f46e5",
                      } as CSSProperties
                    }
                  />
                </div>
              </>
            ) : isQrLive ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Ranking Final dos Dispositivos ({playerRankings.length})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Classificação ordenada por pontuação, acertos e menor tempo
                      médio de resposta.
                    </p>
                  </div>
                  {playerRankings.length > 5 && (
                    <input
                      type="search"
                      value={rankingQuery}
                      onChange={(e) => setRankingQuery(e.target.value)}
                      placeholder="Buscar apelido..."
                      aria-label="Buscar participante no ranking"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  )}
                </div>

                {playerRankings.length > 0 ? (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {playerRankings.slice(0, 3).map((player) => (
                        <div
                          key={player.playerId}
                          className={`arena-motion rounded-2xl border-2 p-4 transition ${
                            RANK_STYLES[player.rank] ??
                            "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                          }`}
                        >
                          <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                            {player.rank}º Lugar
                          </span>
                          <p className="mt-2 truncate text-lg font-extrabold text-slate-900 dark:text-slate-100">
                            {player.nickname}
                          </p>
                          <p className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-300">
                            {player.score} pts
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {player.correctCount}/{player.answeredCount} acertos
                            {player.avgResponseMs !== undefined &&
                            player.answeredCount > 0
                              ? ` · ${(player.avgResponseMs / 1000).toFixed(1)}s`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="sticky top-0 bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">Pos.</th>
                            <th className="px-3.5 py-2.5">Participante</th>
                            <th className="px-3.5 py-2.5">Acertos</th>
                            <th className="px-3.5 py-2.5">Tempo Médio</th>
                            <th className="px-3.5 py-2.5 text-right">Pontos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredPlayerRankings.map((player) => (
                            <tr
                              key={player.playerId}
                              className="bg-white dark:bg-slate-900"
                            >
                              <td className="px-3.5 py-2.5 font-mono font-black">
                                #{player.rank}
                              </td>
                              <td className="px-3.5 py-2.5 font-bold">
                                {player.nickname}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                {player.correctCount}/{player.answeredCount}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                                {player.answeredCount > 0 &&
                                player.avgResponseMs !== undefined
                                  ? `${(player.avgResponseMs / 1000).toFixed(1)}s`
                                  : "—"}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300">
                                {player.score}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
                    Nenhum participante enviou respostas nesta sala.
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isTugOfWar
                    ? "Campeão do Cabo de Guerra"
                    : isMemoryGame
                      ? "Placar do Jogo da Memória"
                      : isGameshow
                        ? "Pódio do Gameshow Quiz"
                        : isOpenTheBox
                          ? "Placar do Abrir a Caixa"
                          : "Pódio da Turma"}
                </h2>
                {isGameshow && summary.gameshow && (
                  <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    ★ Rodadas Bônus: {summary.gameshow.bonusRoundsCompleted}{" "}
                    disputada(s) · +{summary.gameshow.bonusPointsAwarded} pts
                    extras distribuídos nas Cartas da Sorte!
                  </div>
                )}
                {isTugOfWar && tugSummary && (
                  <div
                    className={`mt-3 rounded-xl border px-4 py-3 text-sm font-bold ${
                      tugSummary.position === 0
                        ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                        : "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    }`}
                  >
                    {tugSummary.position === 0
                      ? `Empate na Linha Central! As duas equipes terminaram equilibradas (meta: ${tugSummary.targetPulls} puxadas).`
                      : Math.abs(tugSummary.position) >= tugSummary.targetPulls
                        ? `Vitória por Nocaute! ${analysis.podium[0]?.teamName ?? "Equipe vencedora"} puxou a corda até cruzar a meta (${Math.abs(tugSummary.position)}/${tugSummary.targetPulls} puxadas).`
                        : `Vitória por Vantagem na Corda! ${analysis.podium[0]?.teamName ?? "Equipe vencedora"} terminou com +${Math.abs(tugSummary.position)} de vantagem (meta: ${tugSummary.targetPulls}).`}
                  </div>
                )}
                {analysis.podium.length > 0 ? (
                  <div
                    className={`mt-4 grid gap-3 ${
                      isTugOfWar || analysis.podium.length === 2
                        ? "sm:grid-cols-2"
                        : "sm:grid-cols-3"
                    }`}
                  >
                    {analysis.podium.map((team) => (
                      <div
                        key={`${team.rank}-${team.teamName}`}
                        className={`arena-motion rounded-2xl border-2 p-4 transition ${
                          RANK_STYLES[team.rank] ??
                          "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                        }`}
                      >
                        <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                          {isTugOfWar && tugSummary?.position === 0
                            ? "Empate"
                            : `${team.rank}º Lugar`}
                        </span>
                        <p className="mt-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                          {team.teamName}
                        </p>
                        <p className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-300">
                          {team.score} pts
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {team.correctCount}{" "}
                          {isMemoryGame
                            ? team.correctCount === 1
                              ? "par encontrado"
                              : "pares encontrados"
                            : team.correctCount === 1
                              ? "acerto"
                              : "acertos"}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : isQrLive ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Ranking Final dos Dispositivos ({playerRankings.length})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Classificação ordenada por pontuação, acertos e menor tempo
                      médio de resposta.
                    </p>
                  </div>
                  {playerRankings.length > 5 && (
                    <input
                      type="search"
                      value={rankingQuery}
                      onChange={(e) => setRankingQuery(e.target.value)}
                      placeholder="Buscar apelido..."
                      aria-label="Buscar participante no ranking"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  )}
                </div>

                {playerRankings.length > 0 ? (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {playerRankings.slice(0, 3).map((player) => (
                        <div
                          key={player.playerId}
                          className={`arena-motion rounded-2xl border-2 p-4 transition ${
                            RANK_STYLES[player.rank] ??
                            "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                          }`}
                        >
                          <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                            {player.rank}º Lugar
                          </span>
                          <p className="mt-2 truncate text-lg font-extrabold text-slate-900 dark:text-slate-100">
                            {player.nickname}
                          </p>
                          <p className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-300">
                            {player.score} pts
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {player.correctCount}/{player.answeredCount} acertos
                            {player.avgResponseMs !== undefined &&
                            player.answeredCount > 0
                              ? ` · ${(player.avgResponseMs / 1000).toFixed(1)}s`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="sticky top-0 bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">Pos.</th>
                            <th className="px-3.5 py-2.5">Participante</th>
                            <th className="px-3.5 py-2.5">Acertos</th>
                            <th className="px-3.5 py-2.5">Tempo Médio</th>
                            <th className="px-3.5 py-2.5 text-right">Pontos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredPlayerRankings.map((player) => (
                            <tr
                              key={player.playerId}
                              className="bg-white dark:bg-slate-900"
                            >
                              <td className="px-3.5 py-2.5 font-mono font-black">
                                #{player.rank}
                              </td>
                              <td className="px-3.5 py-2.5 font-bold">
                                {player.nickname}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                {player.correctCount}/{player.answeredCount}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                                {player.answeredCount > 0 &&
                                player.avgResponseMs !== undefined
                                  ? `${(player.avgResponseMs / 1000).toFixed(1)}s`
                                  : "—"}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300">
                                {player.score}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
                    Nenhum participante enviou respostas nesta sala.
                  </p>
                )}
              </>
            ) : (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                    Participação concluída!
                  </p>
                )}
              </>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {analysis.achievements.map((badge) => (
                <span
                  key={badge.id}
                  title={badge.description}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                >
                  ★ {badge.label}
                </span>
              ))}
            </div>
          </div>

          {/* Card Pontos de Atenção */}
          <div className="print-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Pontos de Atenção
            </h2>

            {analysis.isAllMastered ? (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <p className="text-sm font-extrabold">
                  {analysis.statusMessage}
                </p>
                <p className="mt-1 text-xs">
                  Todas as questões alcançaram pelo menos 70% de acerto nesta
                  aula.
                </p>
              </div>
            ) : isQrLive ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Ranking Final dos Dispositivos ({playerRankings.length})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Classificação ordenada por pontuação, acertos e menor tempo
                      médio de resposta.
                    </p>
                  </div>
                  {playerRankings.length > 5 && (
                    <input
                      type="search"
                      value={rankingQuery}
                      onChange={(e) => setRankingQuery(e.target.value)}
                      placeholder="Buscar apelido..."
                      aria-label="Buscar participante no ranking"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  )}
                </div>

                {playerRankings.length > 0 ? (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {playerRankings.slice(0, 3).map((player) => (
                        <div
                          key={player.playerId}
                          className={`arena-motion rounded-2xl border-2 p-4 transition ${
                            RANK_STYLES[player.rank] ??
                            "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                          }`}
                        >
                          <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                            {player.rank}º Lugar
                          </span>
                          <p className="mt-2 truncate text-lg font-extrabold text-slate-900 dark:text-slate-100">
                            {player.nickname}
                          </p>
                          <p className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-300">
                            {player.score} pts
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {player.correctCount}/{player.answeredCount} acertos
                            {player.avgResponseMs !== undefined &&
                            player.answeredCount > 0
                              ? ` · ${(player.avgResponseMs / 1000).toFixed(1)}s`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="sticky top-0 bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">Pos.</th>
                            <th className="px-3.5 py-2.5">Participante</th>
                            <th className="px-3.5 py-2.5">Acertos</th>
                            <th className="px-3.5 py-2.5">Tempo Médio</th>
                            <th className="px-3.5 py-2.5 text-right">Pontos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredPlayerRankings.map((player) => (
                            <tr
                              key={player.playerId}
                              className="bg-white dark:bg-slate-900"
                            >
                              <td className="px-3.5 py-2.5 font-mono font-black">
                                #{player.rank}
                              </td>
                              <td className="px-3.5 py-2.5 font-bold">
                                {player.nickname}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                {player.correctCount}/{player.answeredCount}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                                {player.answeredCount > 0 &&
                                player.avgResponseMs !== undefined
                                  ? `${(player.avgResponseMs / 1000).toFixed(1)}s`
                                  : "—"}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300">
                                {player.score}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
                    Nenhum participante enviou respostas nesta sala.
                  </p>
                )}
              </>
            ) : (
              <div className="mt-4 space-y-3">
                {analysis.attentionPoints.map((item) => (
                  <article
                    key={item.questionId}
                    className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-amber-200 px-2 py-0.5 text-xs font-extrabold text-amber-950 dark:bg-amber-900 dark:text-amber-100">
                        {item.accuracyPercent}% de acerto
                      </span>
                      {item.bnccCode && (
                        <span className="text-xs font-bold text-indigo-800 dark:text-indigo-300">
                          {item.bnccCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.prompt}
                    </p>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      <strong>Gabarito {item.correctOptionId}:</strong>{" "}
                      {item.explanation ??
                        "Recomenda-se retomar este conceito em sala."}
                    </p>
                  </article>
                ))}

                <div className="pt-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={reinforcementBusy !== null}
                      onClick={() => void handleCreateReinforcementQuiz(false)}
                      className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      {reinforcementBusy === "direct"
                        ? "Criando reforço..."
                        : `Criar Quiz de Reforço (${analysis.allAttentionQuestions.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={reinforcementBusy !== null}
                      onClick={() => void handleCreateReinforcementQuiz(true)}
                      className="rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
                    >
                      {reinforcementBusy === "ai"
                        ? "Gerando variações com IA..."
                        : "Gerar Variações de Reforço com IA"}
                    </button>
                  </div>
                  {reinforcementError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-semibold text-red-700 dark:text-red-300"
                    >
                      {reinforcementError}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Termômetro Pedagógico — Tabela Responsiva por Questão */}
        <section className="print-card thermometer-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="thermometer-table-caption"
            className="table-wrapper"
          >
            <table className="thermometer-table">
              <caption
                id="thermometer-table-caption"
                className="mb-3 text-left text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                Termômetro Pedagógico por Questão
              </caption>
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left">
                    Questão
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    BNCC
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    Gabarito
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    Acertos
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    Taxa de Acerto
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {summary.questionStats.map((stat, idx) => (
                  <tr key={stat.questionId}>
                    <th
                      scope="row"
                      className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Q{idx + 1}. {stat.prompt}
                    </th>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {stat.bnccCode ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-slate-100">
                      {stat.correctOptionId}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {stat.correctAnswers}/{stat.totalAnswers}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            style={{ width: `${stat.accuracyPercent}%` }}
                            className={`h-full rounded-full ${
                              stat.accuracyPercent < 70
                                ? "bg-amber-500"
                                : "bg-emerald-600"
                            }`}
                          />
                        </div>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {stat.accuracyPercent}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ReviewMissedModal
        open={reviewOpen}
        missedQuestions={analysis.allAttentionQuestions}
        onClose={() => setReviewOpen(false)}
        onCreateReinforcement={handleCreateReinforcementQuiz}
        reinforcementBusy={reinforcementBusy}
        reinforcementError={reinforcementError}
      />
    </main>
  );
}
