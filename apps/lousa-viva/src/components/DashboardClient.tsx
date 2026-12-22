"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { BnccEvolutionChart } from "@/components/BnccEvolutionChart";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserMenu } from "@/components/UserMenu";
import { formatMessage } from "@/lib/i18n";
import {
  ATTENTION_THRESHOLD_PERCENT,
  aggregateBnccHistorySummary,
  buildBnccEvolutionSeries,
  filterSessionsByPeriod,
  type BnccDashboardPeriod,
} from "@/lib/pedagogical-report";
import {
  listTeacherSessions,
  type SavedTeacherSessionEntry,
} from "@/lib/teacher-firestore";

interface DashboardClientProps {
  initialSessions?: SavedTeacherSessionEntry[];
}

export function DashboardClient({ initialSessions }: DashboardClientProps) {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const { t, formatNumber } = useLocale();
  const [sessions, setSessions] = useState<SavedTeacherSessionEntry[]>(
    initialSessions ?? [],
  );
  const [loading, setLoading] = useState(initialSessions === undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [period, setPeriod] = useState<BnccDashboardPeriod>("all");
  const [hiddenCodes, setHiddenCodes] = useState<string[]>([]);

  const periodOptions: ReadonlyArray<{
    value: BnccDashboardPeriod;
    label: string;
  }> = [
    { value: "7d", label: t.dashboard.period7d },
    { value: "30d", label: t.dashboard.period30d },
    { value: "90d", label: t.dashboard.period90d },
    { value: "all", label: t.dashboard.periodAll },
  ];

  useEffect(() => {
    if (isConfigured && !authLoading && !user) {
      router.replace("/login?next=%2Fdashboard");
    }
  }, [authLoading, isConfigured, router, user]);

  useEffect(() => {
    if (isConfigured && authLoading) {
      return;
    }
    if (!user?.uid) {
      if (initialSessions === undefined) {
        setSessions([]);
      }
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    void listTeacherSessions(user.uid, 50)
      .then((items) => {
        if (!cancelled) {
          setSessions(items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage(t.dashboard.loadError);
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
  }, [authLoading, initialSessions, isConfigured, t.dashboard.loadError, user?.uid]);

  const periodSessions = useMemo(
    () => filterSessionsByPeriod(sessions, period),
    [period, sessions],
  );

  const evolution = useMemo(
    () => buildBnccEvolutionSeries(periodSessions),
    [periodSessions],
  );

  const bnccSummary = useMemo(
    () =>
      aggregateBnccHistorySummary(
        periodSessions
          .map((item) => item.summary)
          .filter((item): item is NonNullable<typeof item> => item !== null),
      ),
    [periodSessions],
  );

  const hiddenSet = useMemo(() => new Set(hiddenCodes), [hiddenCodes]);

  const visibleSeries = useMemo(
    () => evolution.series.filter((item) => !hiddenSet.has(item.bnccCode)),
    [evolution.series, hiddenSet],
  );

  const overallBnccAverage = useMemo(() => {
    if (bnccSummary.length === 0) return 0;
    const sum = bnccSummary.reduce(
      (acc, item) => acc + item.avgAccuracyPercent,
      0,
    );
    return Math.round(sum / bnccSummary.length);
  }, [bnccSummary]);

  if (isConfigured && !authLoading && !user) {
    return null;
  }

  function handleToggleCode(bnccCode: string) {
    setHiddenCodes((prev) =>
      prev.includes(bnccCode)
        ? prev.filter((code) => code !== bnccCode)
        : [...prev, bnccCode],
    );
  }

  return (
    <main className="mobile-safe-shell min-h-dvh bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
              {t.dashboard.badge}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">
              {t.dashboard.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.dashboard.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="touch-target justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t.common.backHome}
            </Link>
            <Link
              href="/history"
              className="touch-target justify-center rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              {t.dashboard.historyBtn}
            </Link>
            <LanguageToggle />
            <ThemeToggle />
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

        {loading || (isConfigured && authLoading) ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <progress
              aria-label={t.dashboard.loadingAria}
              className="loading-spinner"
            />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              {t.dashboard.loadingText}
            </p>
          </div>
        ) : (
          <>
            {/* Filters */}
            <section
              aria-label={t.dashboard.filtersAria}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div className="w-full md:w-64">
                  <label
                    htmlFor="dashboard-period"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                  >
                    {t.dashboard.periodLabel}
                  </label>
                  <select
                    id="dashboard-period"
                    value={period}
                    onChange={(e) =>
                      setPeriod(e.target.value as BnccDashboardPeriod)
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm font-medium text-slate-900 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {periodOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3 sm:gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t.dashboard.metricSessions}
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      {formatNumber(periodSessions.length)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t.dashboard.metricBnccs}
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-indigo-700 dark:text-indigo-300">
                      {formatNumber(evolution.series.length)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t.dashboard.metricAverage}
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                      {overallBnccAverage}%
                    </p>
                  </div>
                </div>
              </div>

              {evolution.series.length > 0 && (
                <fieldset className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      {formatMessage(t.dashboard.bnccLegendTitle, {
                        visible: visibleSeries.length,
                        total: evolution.series.length,
                      })}
                    </legend>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHiddenCodes([])}
                        className="rounded-md px-2 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                      >
                        {t.common.selectAll}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setHiddenCodes(
                            evolution.series.map((s) => s.bnccCode),
                          )
                        }
                        className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        {t.common.clear}
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {evolution.series.map((item) => {
                      const checked = !hiddenSet.has(item.bnccCode);
                      return (
                        <label
                          key={item.bnccCode}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            checked
                              ? "border-indigo-300 bg-indigo-50/70 text-slate-900 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-slate-100"
                              : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleCode(item.bnccCode)}
                            className="accent-indigo-600"
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span>{item.bnccCode}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </section>

            {/* Chart section */}
            {evolution.series.length === 0 ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {t.dashboard.emptyTitle}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  {period !== "all" && sessions.length > 0
                    ? t.dashboard.emptyPeriodHint
                    : t.dashboard.emptyAllHint}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {period !== "all" && sessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPeriod("all")}
                      className="touch-target inline-flex items-center justify-center rounded-xl border border-indigo-300 bg-indigo-50 px-5 py-2.5 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                    >
                      {t.dashboard.showAllHistory}
                    </button>
                  )}
                  <Link
                    href="/"
                    className="touch-target inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    {t.dashboard.startNewLesson}
                  </Link>
                </div>
              </section>
            ) : (
              <>
                <section
                  aria-labelledby="bncc-chart-heading"
                  className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2
                        id="bncc-chart-heading"
                        className="text-lg font-bold text-slate-900 dark:text-slate-100"
                      >
                        {t.dashboard.chartHeading}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {formatMessage(t.dashboard.chartSubtitle, {
                          target: ATTENTION_THRESHOLD_PERCENT,
                        })}
                      </p>
                    </div>
                  </div>

                  {visibleSeries.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
                      {t.dashboard.selectAtLeastOne}
                    </p>
                  ) : (
                    <BnccEvolutionChart
                      sessions={evolution.sessions}
                      series={visibleSeries}
                    />
                  )}
                </section>

                {/* Summary cards from aggregateBnccHistorySummary */}
                {bnccSummary.length > 0 && (
                  <section
                    aria-labelledby="bncc-consolidated-heading"
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <h2
                      id="bncc-consolidated-heading"
                      className="text-lg font-bold text-slate-900 dark:text-slate-100"
                    >
                      {t.dashboard.consolidatedHeading}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {t.dashboard.consolidatedSubtitle}
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {bnccSummary.map((item) => {
                        const needsAttention =
                          item.avgAccuracyPercent <
                          ATTENTION_THRESHOLD_PERCENT;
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
                              {formatMessage(t.dashboard.questionsInSessions, {
                                questions: item.questionCount,
                                sessions: item.sessionCount,
                              })}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
