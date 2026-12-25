"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { UserMenu } from "@/components/UserMenu";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BarChartIcon,
  ConfirmDialog,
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
import { gameTypeLabels } from "@/components/match-labels";
import { useFinishedMatches } from "@/components/useFinishedMatches";
import { deleteMatch, matchReportPath } from "@/lib/finish-match";
import {
  EMPTY_MATCH_FILTERS,
  MAX_CLASS_GROUP_CHARS,
  buildMatchesCsv,
  filterMatches,
  hasActiveFilters,
  matchCompletedAt,
  matchGameType,
  type MatchFilters,
  type MatchPeriod,
} from "@/lib/match-filters";
import {
  aggregateBnccHistorySummary,
  analyzeThermometer,
} from "@/lib/pedagogical-report";
import {
  listFinishedMatches,
  saveTeacherSession,
  updateMatchClassGroup,
  type SavedTeacherSessionEntry,
} from "@/lib/teacher-firestore";
import { toUserMessage } from "@/lib/user-message";

const PAGE_SIZE = 20;
const SEARCH_PAGE_SIZE = 49;

export function HistoryClient() {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const { locale, t, formatDate } = useLocale();
  const [filters, setFilters] = useState<MatchFilters>(EMPTY_MATCH_FILTERS);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [stopped, setStopped] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const [toDelete, setToDelete] = useState<SavedTeacherSessionEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtering = hasActiveFilters(filters);
  const history = useFinishedMatches(user?.uid, (state) => {
    const found = filterMatches(state.items, filters).length;
    if (found >= visible && state.started) return 0;
    if (filtering) return stopped ? 0 : SEARCH_PAGE_SIZE;
    return Math.min(PAGE_SIZE, visible - found);
  });

  const matches = useMemo(
    () => filterMatches(history.items, filters),
    [filters, history.items],
  );
  const shown = matches.slice(0, visible);
  const hasMore = matches.length > visible || history.cursor !== null;
  const searching = filtering && !stopped && history.loading;
  const loading = (isConfigured && authLoading) || (Boolean(user?.uid) && !history.started && !history.failed);
  const oldest = history.items[history.items.length - 1];
  const searchedUntil = oldest
    ? formatDate(matchCompletedAt(oldest), { dateStyle: "short" })
    : "";

  const bnccSummary = useMemo(
    () =>
      aggregateBnccHistorySummary(
        matches
          .map((item) => item.summary)
          .filter((item): item is NonNullable<typeof item> => item !== null),
      ),
    [matches],
  );

  const typeLabels = gameTypeLabels(t.history);
  const optionsOf = (values: (string | undefined)[]) =>
    [...new Set(values.filter((value): value is string => Boolean(value)))].sort();
  const classOptions = optionsOf(history.items.map((item) => item.classGroup));
  const subjectOptions = optionsOf(
    history.items.map((item) => item.session.gameDeck.metadata.subject),
  );

  function changeFilters(patch: Partial<MatchFilters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setVisible(PAGE_SIZE);
    setStopped(false);
  }

  function handleLoadMore() {
    setStopped(false);
    setVisible((count) => count + PAGE_SIZE);
  }

  async function handleExport() {
    if (!user?.uid) return;
    setExporting(true);
    setErrorMessage(null);
    try {
      // Every match of the filtered result, not only what is on screen.
      let all = history.items;
      let cursor = history.cursor;
      while (cursor) {
        const page = await listFinishedMatches(user.uid, SEARCH_PAGE_SIZE, cursor);
        all = [...all, ...page.items];
        cursor = page.cursor;
      }
      const result = filterMatches(all, filters);
      const csv = buildMatchesCsv(result, {
        headers: [
          t.history.csvDate,
          t.history.csvTitle,
          t.history.csvClass,
          t.history.csvSubject,
          t.history.csvGrade,
          t.history.csvType,
          t.history.csvParticipants,
          t.history.csvQuestions,
          t.history.csvAccuracy,
        ],
        gameType: (entry) => typeLabels[matchGameType(entry.summary)] ?? "",
        date: (iso) => formatDate(iso, { dateStyle: "short", timeStyle: "short" }),
      });
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "aulaplay-historico.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setAnnouncement(formatMessage(t.history.exported, { count: result.length }));
    } catch {
      setErrorMessage(t.history.exportError);
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveClass() {
    if (!user?.uid || !editing) return;
    const { id, value } = editing;
    setErrorMessage(null);
    try {
      const classGroup = await updateMatchClassGroup(user.uid, id, value);
      history.change((items) =>
        items.map((item) =>
          item.sessionId === id ? { ...item, classGroup: classGroup || undefined } : item,
        ),
      );
      setEditing(null);
      setAnnouncement(t.history.classSaved);
    } catch {
      setErrorMessage(t.history.classError);
    }
  }

  async function handleDelete() {
    if (!user?.uid || !toDelete) return;
    const id = toDelete.sessionId;
    setDeleting(true);
    setErrorMessage(null);
    try {
      await deleteMatch(user.uid, toDelete);
      history.change((items) => items.filter((item) => item.sessionId !== id));
      setAnnouncement(t.history.deleted);
    } catch {
      setErrorMessage(t.history.deleteError);
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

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

        <p role="status" className="sr-only">
          {[
            announcement,
            history.started && !history.loading
              ? formatMessage(t.history.matchCount, { count: shown.length })
              : "",
          ].join(" ")}
        </p>

        {loading ? (
          <LoadingState label={t.history.loadingText} />
        ) : history.failed && !history.started ? (
          <ErrorState
            title={t.history.loadError}
            description={t.errors.checkConnection}
            actions={
              <GameButton
                variant="primary"
                leftIcon={<RotateCcwIcon />}
                onClick={history.reload}
              >
                {t.common.retry}
              </GameButton>
            }
          />
        ) : history.items.length === 0 && !history.cursor ? (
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
                  {t.history.bnccSubtitle}{" "}
                  {formatMessage(t.history.consideredCount, { count: matches.length })}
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
                    {formatMessage(t.history.matchCount, {
                      count: history.cursor ? `${matches.length}+` : matches.length,
                    })}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {filtering && (
                    <GameButton variant="ghost" size="sm" onClick={() => changeFilters(EMPTY_MATCH_FILTERS)}>
                      {t.history.clearFilters}
                    </GameButton>
                  )}
                  <GameButton
                    variant="secondary"
                    size="sm"
                    loading={exporting}
                    disabled={exporting || matches.length === 0}
                    onClick={() => void handleExport()}
                  >
                    {exporting ? t.history.exporting : t.history.exportCsv}
                  </GameButton>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Field label={t.history.filterLabel} id="history-filter" className="sm:col-span-2 lg:col-span-5">
                  {(control) => (
                    <input
                      {...control}
                      type="search"
                      value={filters.text}
                      onChange={(e) => changeFilters({ text: e.target.value })}
                      placeholder={t.history.filterPlaceholder}
                    />
                  )}
                </Field>
                <Field label={t.history.periodLabel} id="history-period">
                  {(control) => (
                    <select
                      {...control}
                      value={filters.period}
                      onChange={(e) => changeFilters({ period: e.target.value as MatchPeriod })}
                    >
                      <option value="all">{t.history.periodAll}</option>
                      <option value="7d">{t.history.period7d}</option>
                      <option value="30d">{t.history.period30d}</option>
                      <option value="90d">{t.history.period90d}</option>
                    </select>
                  )}
                </Field>
                <Field label={t.history.classLabel} id="history-class">
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      list="history-class-options"
                      value={filters.classGroup}
                      onChange={(e) => changeFilters({ classGroup: e.target.value })}
                    />
                  )}
                </Field>
                <Field label={t.history.gameTypeLabel} id="history-type">
                  {(control) => (
                    <select
                      {...control}
                      value={filters.gameType}
                      onChange={(e) => changeFilters({ gameType: e.target.value })}
                    >
                      <option value="">{t.history.anyType}</option>
                      {Object.entries(typeLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={t.history.subjectLabel} id="history-subject">
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      list="history-subject-options"
                      value={filters.subject}
                      onChange={(e) => changeFilters({ subject: e.target.value })}
                    />
                  )}
                </Field>
                <datalist id="history-class-options">
                  {classOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <datalist id="history-subject-options">
                  {subjectOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {filtering && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
                  <p role="status">
                    {!history.cursor
                      ? t.history.searchedAll
                      : formatMessage(
                          stopped
                            ? t.history.searchStopped
                            : searching
                              ? t.history.searching
                              : t.history.checkedUntil,
                          { date: searchedUntil },
                        )}
                  </p>
                  {searching && (
                    <GameButton variant="secondary" size="sm" onClick={() => setStopped(true)}>
                      {t.history.stopSearch}
                    </GameButton>
                  )}
                  {stopped && history.cursor && (
                    <GameButton variant="secondary" size="sm" onClick={() => setStopped(false)}>
                      {t.history.continueSearch}
                    </GameButton>
                  )}
                </div>
              )}

              {shown.length === 0 && !history.cursor ? (
                <EmptyState
                  layout="inline"
                  heading="h3"
                  title={t.history.noMatches}
                  description={t.history.noFilterMatchHint}
                  actions={
                    <GameButton variant="secondary" onClick={() => changeFilters(EMPTY_MATCH_FILTERS)}>
                      {t.history.clearFilters}
                    </GameButton>
                  }
                />
              ) : (
                <ul role="list" className="mt-5 space-y-3">
                  {shown.map((entry) => {
                    const summary = entry.summary;
                    const analysis = summary ? analyzeThermometer(summary) : null;
                    const accuracy = analysis?.overallAccuracy ?? 0;
                    const hasAnswers = analysis?.hasAnswers ?? false;
                    const attentionCount =
                      analysis?.allAttentionQuestions.length ?? 0;
                    const meta = entry.session.gameDeck.metadata;
                    const dynamicLabel = typeLabels[matchGameType(summary)];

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
                        className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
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
                            {entry.classGroup && (
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                {formatMessage(t.history.classTag, { name: entry.classGroup })}
                              </span>
                            )}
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
                            href={matchReportPath(entry.session.sessionId, entry.sessionId)}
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
                          <GameButton
                            variant="ghost"
                            size="sm"
                            aria-label={`${t.history.editClass}: ${entry.title}`}
                            onClick={() =>
                              setEditing({ id: entry.sessionId, value: entry.classGroup ?? "" })
                            }
                          >
                            {t.history.editClass}
                          </GameButton>
                          <GameButton
                            variant="ghost"
                            size="sm"
                            aria-label={`${t.history.deleteMatch}: ${entry.title}`}
                            onClick={() => setToDelete(entry)}
                          >
                            {t.history.deleteMatch}
                          </GameButton>
                        </div>
                        {editing?.id === entry.sessionId && (
                          <form
                            className="flex w-full flex-wrap items-end gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleSaveClass();
                            }}
                          >
                            <Field label={t.history.classLabel} id={`class-${entry.sessionId}`}>
                              {(control) => (
                                <input
                                  {...control}
                                  autoFocus
                                  type="text"
                                  list="history-class-options"
                                  maxLength={MAX_CLASS_GROUP_CHARS}
                                  value={editing.value}
                                  onChange={(e) =>
                                    setEditing({ id: entry.sessionId, value: e.target.value })
                                  }
                                />
                              )}
                            </Field>
                            <GameButton type="submit" variant="primary" size="sm">
                              {t.history.saveClass}
                            </GameButton>
                            <GameButton variant="ghost" size="sm" onClick={() => setEditing(null)}>
                              {t.common.cancel}
                            </GameButton>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {history.failed && (
                <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-sm font-medium text-red-800 dark:text-red-300">
                  <p>{t.history.loadMoreError}</p>
                  <GameButton variant="secondary" size="sm" onClick={history.retry}>
                    {t.common.retry}
                  </GameButton>
                </div>
              )}
              {!history.failed && !stopped && hasMore && shown.length > 0 && (
                <div className="mt-4 flex justify-center">
                  <GameButton
                    variant="secondary"
                    loading={history.loading}
                    disabled={history.loading}
                    onClick={handleLoadMore}
                  >
                    {t.history.loadMore}
                  </GameButton>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title={t.history.deleteTitle}
        confirmLabel={t.history.deleteConfirm}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setToDelete(null)}
      >
        {toDelete && (
          <p>
            {formatMessage(t.history.deleteBody, {
              title: toDelete.title,
              group: toDelete.classGroup ?? t.history.noClass,
              date: formatDate(matchCompletedAt(toDelete), { dateStyle: "short" }),
            })}{" "}
            {toDelete.room ? `${t.history.deleteRoomNote} ` : ""}
            {t.history.deleteIrreversible}
          </p>
        )}
      </ConfirmDialog>
    </main>
  );
}
