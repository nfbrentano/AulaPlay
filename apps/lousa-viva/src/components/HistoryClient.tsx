"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { UserMenu } from "@/components/UserMenu";
import {
  buildApiUrl,
  ingestDeckClient,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import {
  aggregateBnccHistorySummary,
  analyzeThermometer,
  filterHistorySessions,
} from "@/lib/pedagogical-report";
import {
  listTeacherSessions,
  saveTeacherSession,
  type SavedTeacherSessionEntry,
} from "@/lib/teacher-firestore";

function formatDatePtBr(isoString: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function HistoryClient() {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const [sessions, setSessions] = useState<SavedTeacherSessionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [replayingId, setReplayingId] = useState<string | null>(null);

  useEffect(() => {
    if (isConfigured && authLoading) {
      return;
    }
    if (!user?.uid) {
      setSessions([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    void listTeacherSessions(user.uid, 20)
      .then((items) => {
        if (!cancelled) {
          setSessions(items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage(
            "Não foi possível carregar o histórico de partidas do Firestore.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, isConfigured, user?.uid]);

  const finishedSessions = useMemo(
    () =>
      sessions.filter(
        (entry) => entry.status === "finished" || entry.summary !== null,
      ),
    [sessions],
  );

  const filteredSessions = useMemo(
    () => filterHistorySessions(sessions, searchQuery),
    [searchQuery, sessions],
  );

  const bnccSummary = useMemo(
    () =>
      aggregateBnccHistorySummary(
        finishedSessions
          .map((item) => item.summary)
          .filter((item): item is NonNullable<typeof item> => item !== null),
      ),
    [finishedSessions],
  );

  async function handleReplaySession(entry: SavedTeacherSessionEntry) {
    setErrorMessage(null);
    setReplayingId(entry.sessionId);
    try {
      if (shouldUseClientSideIngest()) {
        const result = ingestDeckClient(entry.session.gameDeck, {
          source: entry.session.source,
          returnUrl: entry.session.returnUrl,
        });
        if (user?.uid) {
          void saveTeacherSession(user.uid, result.publicSession, {
            status: "lobby",
          }).catch(() => {});
        }
        router.push(`/lobby/${result.sessionId}`);
        return;
      }

      const res = await fetch(buildApiUrl("/api/sessions/from-deck"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameDeck: entry.session.gameDeck }),
      });
      const data = (await res.json()) as {
        sessionId?: string;
        gameDeck?: typeof entry.session.gameDeck;
        message?: string;
      };
      if (!res.ok || !data.sessionId) {
        setErrorMessage(
          data.message ?? "Não foi possível reaplicar esta aula agora.",
        );
        return;
      }
      if (data.gameDeck) {
        hydrateMatchFromIngest({
          sessionId: data.sessionId,
          gameDeck: data.gameDeck,
          source: entry.session.source,
        });
      }
      router.push(`/lobby/${data.sessionId}`);
    } catch {
      setErrorMessage("Erro ao preparar nova partida para esta aula.");
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <main className="mobile-safe-shell min-h-dvh bg-slate-50">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800">
              Histórico Pedagógico
            </span>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              Partidas Finalizadas e Evolução BNCC
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Consulte as últimas 20 aulas aplicadas, reabra relatórios completos
              ou reaplique o jogo em outra turma.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="touch-target justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              ← Nova Aula
            </Link>
            <UserMenu />
          </div>
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900"
          >
            {errorMessage}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 shadow-sm">
            <progress
              aria-label="Carregando histórico de partidas"
              className="loading-spinner"
            />
            <p className="mt-3 text-sm text-slate-600">
              Buscando partidas salvas na sua conta...
            </p>
          </div>
        ) : finishedSessions.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 text-center shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Nenhuma partida finalizada ainda
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Assim que você concluir uma partida com a turma na lousa, o
              Termômetro Pedagógico e as habilidades BNCC ficarão salvos aqui.
            </p>
            <Link
              href="/"
              className="touch-target mt-6 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Iniciar uma Nova Aula →
            </Link>
          </section>
        ) : (
          <>
            {bnccSummary.length > 0 && (
              <section
                aria-labelledby="bncc-history-heading"
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm"
              >
                <h2
                  id="bncc-history-heading"
                  className="text-lg font-bold text-slate-900"
                >
                  Desempenho Consolidado por Habilidade BNCC
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Ordenado das habilidades que mais precisam de reforço para as
                  mais consolidadas (sem identificação individual de alunos).
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {bnccSummary.slice(0, 8).map((item) => {
                    const needsAttention = item.avgAccuracyPercent < 70;
                    return (
                      <div
                        key={item.bnccCode}
                        className={`rounded-xl border p-3.5 ${
                          needsAttention
                            ? "border-amber-300 bg-amber-50/70"
                            : "border-emerald-200 bg-emerald-50/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-900 shadow-xs">
                            {item.bnccCode}
                          </span>
                          <span
                            className={`text-sm font-extrabold ${
                              needsAttention
                                ? "text-amber-900"
                                : "text-emerald-900"
                            }`}
                          >
                            {item.avgAccuracyPercent}%
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-700">
                          {item.questionCount} questão(ões) em{" "}
                          {item.sessionCount} partida(s)
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section
              aria-labelledby="sessions-list-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="sessions-list-heading"
                    className="text-lg font-bold text-slate-900"
                  >
                    Aulas Aplicadas ({filteredSessions.length}/
                    {finishedSessions.length})
                  </h2>
                </div>
                <div className="w-full sm:w-72">
                  <label htmlFor="history-filter" className="visually-hidden">
                    Filtrar por título, disciplina ou código BNCC
                  </label>
                  <input
                    id="history-filter"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar por título, disciplina ou BNCC..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
                  />
                </div>
              </div>

              {filteredSessions.length === 0 ? (
                <p className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  Nenhuma partida corresponde ao filtro &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <ul role="list" className="mt-5 space-y-3">
                  {filteredSessions.map((entry) => {
                    const summary = entry.summary;
                    const analysis = summary ? analyzeThermometer(summary) : null;
                    const accuracy = analysis?.overallAccuracy ?? 0;
                    const attentionCount =
                      analysis?.allAttentionQuestions.length ?? 0;
                    const meta = entry.session.gameDeck.metadata;
                    const dynamicLabel =
                      summary?.dynamic === "collective_challenge"
                        ? "Desafio Coletivo"
                        : summary?.dynamic === "classic"
                          ? "Clássico"
                          : "Batalha de Equipes";

                    return (
                      <li
                        key={entry.sessionId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                              {dynamicLabel}
                            </span>
                            <span className="text-xs text-slate-500">
                              {formatDatePtBr(
                                summary?.completedAt ?? entry.updatedAtIso,
                              )}
                            </span>
                            {meta.subject && (
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                                {meta.subject}
                              </span>
                            )}
                            {meta.bnccCodes.slice(0, 3).map((code) => (
                              <span
                                key={code}
                                className="rounded-full bg-indigo-100/70 px-2 py-0.5 text-[11px] font-semibold text-indigo-900"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                          <h3 className="mt-1.5 line-clamp-2 text-base font-bold text-slate-900">
                            {entry.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-600">
                            Taxa geral:{" "}
                            <strong
                              className={
                                accuracy >= 70
                                  ? "text-emerald-800"
                                  : "text-amber-900"
                              }
                            >
                              {accuracy}%
                            </strong>{" "}
                            · {summary?.questionStats.length ?? entry.session.gameDeck.questions.length}{" "}
                            questões
                            {attentionCount > 0
                              ? ` · ${attentionCount} ponto(s) de atenção (<70%)`
                              : " · Todos os conceitos consolidados"}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/results/${entry.sessionId}`}
                            className="touch-target inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                          >
                            Ver Relatório
                          </Link>
                          <button
                            type="button"
                            disabled={replayingId === entry.sessionId}
                            onClick={() => void handleReplaySession(entry)}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                          >
                            {replayingId === entry.sessionId
                              ? "Preparando..."
                              : "Aplicar Novamente"}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
