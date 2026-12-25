"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { UserMenu } from "@/components/UserMenu";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BarChartIcon,
  type DynamicBadgeIconId,
  DynamicIcon,
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  RotateCcwIcon,
} from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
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
import { toUserMessage } from "@/lib/user-message";

export function HistoryClient() {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const { locale, t, formatDate } = useLocale();
  const [sessions, setSessions] = useState<SavedTeacherSessionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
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
    setLoadFailed(false);

    void listTeacherSessions(user.uid, 20)
      .then((items) => {
        if (!cancelled) {
          setSessions(items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true);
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
  }, [authLoading, isConfigured, reloadCount, user?.uid]);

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
        setErrorMessage(toUserMessage(data.message, t.history.replayErrorApi, locale));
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
      setErrorMessage(t.history.replayErrorGeneric);
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <main id="main" className="mobile-safe-shell min-h-dvh bg-page">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
              {t.history.badge}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-content sm:text-3xl">
              {t.history.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.history.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <GameButton
              variant="secondary"
              accent="indigo"
              href="/dashboard"
              leftIcon={<BarChartIcon />}
            >
              {t.history.dashboardBtn}
            </GameButton>
            <GameButton
              variant="secondary"
              href="/"
              leftIcon={<ArrowLeftIcon />}
            >
              {t.common.backHome}
            </GameButton>
            <UserMenu />
          </div>
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            {errorMessage}
          </div>
        )}

        {loading ? (
          <LoadingState label={t.history.loadingText} />
        ) : loadFailed ? (
          <ErrorState
            title={t.history.loadError}
            description={t.errors.checkConnection}
            actions={
              <GameButton
                variant="primary"
                leftIcon={<RotateCcwIcon />}
                onClick={() => setReloadCount((count) => count + 1)}
              >
                {t.common.retry}
              </GameButton>
            }
          />
        ) : finishedSessions.length === 0 ? (
          <EmptyState
            title={t.history.emptyTitle}
            description={t.history.emptyHint}
            icon={<BarChartIcon className="h-6 w-6" />}
            actions={
              <GameButton
                variant="primary"
                href="/"
                rightIcon={<ArrowRightIcon />}
              >
                {t.history.startNewLesson}
              </GameButton>
            }
          />
        ) : (
          <>
            {bnccSummary.length > 0 && (
              <section
                aria-labelledby="bncc-history-heading"
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <h2
                  id="bncc-history-heading"
                  className="text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  {t.history.bnccHeading}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {t.history.bnccSubtitle}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {bnccSummary.slice(0, 8).map((item) => {
                    const needsAttention = item.avgAccuracyPercent < 70;
                    return (
                      <div
                        key={item.bnccCode}
                        className={`rounded-xl border p-3.5 ${
                          needsAttention
                            ? "border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/40"
                            : "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-900 shadow-xs dark:bg-slate-900 dark:text-indigo-200">
                            {item.bnccCode}
                          </span>
                          <span
                            className={`text-sm font-extrabold ${
                              needsAttention
                                ? "text-amber-900 dark:text-amber-200"
                                : "text-emerald-900 dark:text-emerald-200"
                            }`}
                          >
                            {item.avgAccuracyPercent}%
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                          {formatMessage(t.history.questionsInMatches, {
                            questions: item.questionCount,
                            matches: item.sessionCount,
                          })}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section
              aria-labelledby="sessions-list-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="sessions-list-heading"
                    className="text-lg font-bold text-slate-900 dark:text-slate-100"
                  >
                    {formatMessage(t.history.listHeading, {
                      filtered: filteredSessions.length,
                      total: finishedSessions.length,
                    })}
                  </h2>
                </div>
                <div className="w-full sm:w-72">
                  <Field
                    label={t.history.filterLabel}
                    labelHidden
                    id="history-filter"
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t.history.filterPlaceholder}
                      />
                    )}
                  </Field>
                </div>
              </div>

              {filteredSessions.length === 0 ? (
                <EmptyState
                  layout="inline"
                  heading="h3"
                  title={formatMessage(t.history.noFilterMatch, {
                    query: searchQuery,
                  })}
                  description={t.history.noFilterMatchHint}
                  actions={
                    <GameButton
                      variant="secondary"
                      onClick={() => setSearchQuery("")}
                    >
                      {t.history.clearFilter}
                    </GameButton>
                  }
                />
              ) : (
                <ul role="list" className="mt-5 space-y-3">
                  {filteredSessions.map((entry) => {
                    const summary = entry.summary;
                    const analysis = summary ? analyzeThermometer(summary) : null;
                    const accuracy = analysis?.overallAccuracy ?? 0;
                    const hasAnswers = analysis?.hasAnswers ?? false;
                    const attentionCount =
                      analysis?.allAttentionQuestions.length ?? 0;
                    const meta = entry.session.gameDeck.metadata;
                    const dynamicLabel =
                      summary?.mode === "qr_live"
                        ? summary.dynamic === "speed_quiz"
                          ? t.history.dynamicQrSpeed
                          : summary.dynamic === "crypto_hack"
                            ? t.history.dynamicQrCrypto
                            : t.history.dynamicQrClassic
                        : summary?.dynamic === "collective_challenge"
                          ? t.history.dynamicCollective
                          : summary?.dynamic === "classic"
                            ? t.history.dynamicClassic
                            : summary?.dynamic === "tug_of_war"
                              ? t.history.dynamicTugOfWar
                              : summary?.dynamic === "memory_game"
                                ? t.history.dynamicMemory
                                : summary?.dynamic === "gameshow_quiz"
                                  ? t.history.dynamicGameshow
                                  : summary?.dynamic === "open_the_box"
                                    ? t.history.dynamicOpenBox
                                    : summary?.dynamic === "anagram"
                                      ? t.history.dynamicAnagram
                                      : summary?.dynamic === "speaking_cards"
                                        ? t.history.dynamicSpeaking
                                        : summary?.dynamic === "unjumble"
                                          ? t.history.dynamicUnjumble
                                          : summary?.dynamic === "flash_cards"
                                            ? t.history.dynamicFlashCards
                                            : summary?.dynamic === "spin_the_wheel"
                                              ? t.history.dynamicSpinWheel
                                              : t.history.dynamicTeamBattle;

                    const dynamicIconId: DynamicBadgeIconId =
                      summary?.mode === "qr_live"
                        ? summary.dynamic === "speed_quiz"
                          ? "speed_quiz"
                          : summary.dynamic === "crypto_hack"
                            ? "crypto_hack"
                            : "qr_classic"
                        : summary?.dynamic === "speed_quiz"
                          ? "classic"
                          : (summary?.dynamic ?? "team_battle");

                    return (
                      <li
                        key={entry.sessionId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                              <DynamicIcon
                                dynamic={dynamicIconId}
                                className="h-3.5 w-3.5 shrink-0"
                              />
                              <span>{dynamicLabel}</span>
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {formatDate(
                                summary?.completedAt ?? entry.updatedAtIso,
                                {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                },
                              )}
                            </span>
                            {meta.subject && (
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                                {meta.subject}
                              </span>
                            )}
                            {meta.bnccCodes.slice(0, 3).map((code) => (
                              <span
                                key={code}
                                className="rounded-full bg-indigo-100/70 px-2 py-0.5 text-xs font-semibold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                          <h3 className="mt-1.5 line-clamp-2 text-base font-bold text-slate-900 dark:text-slate-100">
                            {entry.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                            {t.history.overallRate}{" "}
                            <strong
                              className={
                                !hasAnswers
                                  ? "text-slate-700 dark:text-slate-300"
                                  : accuracy >= 70
                                    ? "text-emerald-800 dark:text-emerald-300"
                                    : "text-amber-900 dark:text-amber-300"
                              }
                            >
                              {hasAnswers ? `${accuracy}%` : t.history.noAnswers}
                            </strong>{" "}
                            ·{" "}
                            {formatMessage(t.history.questionsCount, {
                              count:
                                summary?.questionStats.length ??
                                entry.session.gameDeck.questions.length,
                            })}
                            {!hasAnswers
                              ? ""
                              : attentionCount > 0
                                ? ` · ${formatMessage(t.history.attentionPointsCount, { count: attentionCount })}`
                                : ` · ${t.history.allConsolidated}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <GameButton
                            variant="primary"
                            size="sm"
                            href={`/results/${entry.sessionId}`}
                          >
                            {t.history.viewReport}
                          </GameButton>
                          <GameButton
                            variant="secondary"
                            size="sm"
                            disabled={replayingId === entry.sessionId}
                            loading={replayingId === entry.sessionId}
                            onClick={() => void handleReplaySession(entry)}
                          >
                            {replayingId === entry.sessionId
                                ? t.history.preparing
                                : t.history.replay}
                          </GameButton>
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
