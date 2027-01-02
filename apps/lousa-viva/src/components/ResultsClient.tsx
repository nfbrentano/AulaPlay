"use client";

import { TeamStandingsBoard } from "@/components/TeamViews";
import { findLiveTeam } from "@/lib/live-room-teams";
import { TeacherPageHeader } from "@/components/TeacherPageHeader";
import {
  createSingleFlight,
  ReinforcementTimeoutError,
  withTimeout,
} from "@/lib/reinforcement";
import { useEscapeKey } from "@/lib/use-escape-key";
import { useEffect, useState, type CSSProperties, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  GameDeck,
  GameQuestion,
  GameSessionSummary,
  PublicGameSession,
} from "@lousa-viva/contracts/schemas";
import {
  ActiveSchoolSelector,
  useActiveSchool,
} from "@/components/ActiveSchoolSelector";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import {
  ArrowLeftIcon,
  DownloadIcon,
  type DynamicBadgeIconId,
  DynamicIcon,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  MenuIcon,
  PrinterIcon,
  RotateCcwIcon,
  StarIcon,
  PageShell,
} from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import { resolveActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  buildApiUrl,
  generateReinforcementQuestionsWithKeyClient,
  getOptionalApiBaseUrl,
  ingestDeckClient,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import {
  buildReinforcementDeckFromSummary,
  deckFromMatchState,
  OriginalQuestionUnavailableError,
} from "@/lib/deck-portability";
import {
  createInitialMatchState,
  gameReducer,
  resetMatchStateToLobby,
} from "@/lib/game-engine";
import {
  hydrateMatchFromIngest,
  loadMatchState,
  loadMatchSummary,
  loadDeviceRecord,
  type DeviceMatchRecord,
  saveMatchState,
} from "@/lib/match-storage";
import {
  pendingMatchSave,
  saveMatchToAccount,
} from "@/lib/finish-match";
import {
  analyzeThermometer,
  buildSummaryCsv,
} from "@/lib/pedagogical-report";
import { useDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherMatch,
  loadTeacherSession,
  saveTeacherDeck,
  saveTeacherSession,
} from "@/lib/teacher-firestore";
import { ReviewMissedModal } from "./ReviewMissedModal";
import { toUserMessage } from "@/lib/user-message";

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

export function ResultsClient(props: ResultsClientProps) {
  const sessionId = useDynamicRouteParam(
    props.sessionId,
    "session",
    /^\/results\/([^/]+)/,
  );
  return (
    <Suspense fallback={<ResultsFallback />}>
      <ResultsForMatch {...props} sessionId={sessionId} />
    </Suspense>
  );
}

function ResultsFallback() {
  const { t } = useLocale();
  return <LoadingState layout="page" label={t.results.loadingAria} />;
}

function ResultsForMatch(props: ResultsClientProps) {
  // Which match of this lobby; absent in the address of old records.
  const matchId = useSearchParams()?.get("partida") ?? "";
  return (
    <ResultsScreen
      key={`${props.sessionId}:${matchId}`}
      {...props}
      matchId={matchId}
    />
  );
}

function ResultsScreen({
  sessionId,
  initialSummary,
  initialSession,
  safeReturnUrl,
  matchId,
}: ResultsClientProps & { matchId: string }) {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const activeSchool = useActiveSchool(user?.uid);
  const { locale, t, formatNumber } = useLocale();
  // The server only keeps the lobby's latest summary.
  const serverSummary = matchId ? null : initialSummary;
  const [summary, setSummary] = useState<GameSessionSummary | null>(
    serverSummary,
  );
  const [hydrated, setHydrated] = useState(Boolean(serverSummary));
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEscapeKey(optionsOpen, () => setOptionsOpen(false));
  const [canPlayOriginalOnly, setCanPlayOriginalOnly] = useState(false);
  const [runReinforcement] = useState(createSingleFlight);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reinforcementBusy, setReinforcementBusy] = useState<
    "direct" | "ai" | null
  >(null);
  const [reinforcementError, setReinforcementError] = useState<string | null>(
    null,
  );
  const [showStudents, setShowStudents] = useState(false);
  const [rankingQuery, setRankingQuery] = useState("");

  const [classGroup, setClassGroup] = useState("");
  const [record, setRecord] = useState<DeviceMatchRecord | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    void (async () => {
      const device = matchId ? loadDeviceRecord(matchId) : null;
      let activeSummary = matchId
        ? (device?.summary ?? null)
        : (loadMatchSummary(sessionId) ?? initialSummary);

      if (!activeSummary && isConfigured && authLoading) {
        return;
      }

      // Reading only: opening a report never writes to the account.
      const account = user?.uid
        ? await loadTeacherMatch(user.uid, matchId || sessionId).catch(() => null)
        : null;
      activeSummary = activeSummary ?? account?.summary ?? null;

      if (cancelled) return;
      if (activeSummary) {
        setSummary(activeSummary);
      }
      setClassGroup((account ? account.classGroup : device?.classGroup) ?? "");
      setHydrated(true);

      if (device) {
        const running = pendingMatchSave(device.matchId);
        if (account) {
          setRecord({ ...device, save: "saved" });
        } else if (running) {
          setSaving(true);
          const done = await running;
          if (!cancelled) {
            setRecord(done);
            setSaving(false);
          }
        } else {
          setRecord(device);
        }
      }

      if (!activeSummary) {
        return;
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
  }, [authLoading, initialSession, initialSummary, isConfigured, matchId, sessionId, user?.uid]);

  async function handleRetrySave() {
    if (!record || !user?.uid) return;
    setSaving(true);
    setRecord(await saveMatchToAccount(user.uid, record));
    setSaving(false);
  }

  /** The session of the match on screen, which may not be the lobby's latest. */
  async function loadReportedSession(): Promise<PublicGameSession | null> {
    const device = matchId ? loadDeviceRecord(matchId) : null;
    if (device) return device.session;
    if (!user?.uid) return null;
    const saved = await loadTeacherMatch(user.uid, matchId || sessionId).catch(
      () => null,
    );
    return saved?.session ?? null;
  }

  function handleDownloadCsv() {
    if (!summary) return;
    const csvContent = buildSummaryCsv(summary, locale);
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
      if (matchId || (shouldUseClientSideIngest() && user?.uid)) {
        sessionToReplay = await loadReportedSession();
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
        saveMatchState({
          ...resetMatchStateToLobby(localMatch),
          classGroup: undefined,
        });
      }
    }
    router.push(`/lobby/${sessionId}`);
  }

  function handleCreateReinforcementQuiz(
    useAi: boolean,
    options: { originalOnly?: boolean } = {},
  ) {
    return runReinforcement(() => createReinforcementQuiz(useAi, options));
  }

  async function createReinforcementQuiz(
    useAi: boolean,
    { originalOnly = false }: { originalOnly?: boolean },
  ) {
    if (!summary) return;
    const currentAnalysis = analyzeThermometer(summary, locale);
    if (currentAnalysis.allAttentionQuestions.length === 0) {
      return;
    }

    const singleMiss = currentAnalysis.allAttentionQuestions.length === 1;
    const needsAi = !originalOnly && (useAi || singleMiss);

    setReinforcementError(null);
    setCanPlayOriginalOnly(false);
    setReinforcementBusy(useAi ? "ai" : "direct");

    try {
      let originalDeck: GameDeck | null = initialSession?.gameDeck ?? null;
      if (!originalDeck && matchId) {
        originalDeck = (await loadReportedSession())?.gameDeck ?? null;
      }
      if (!originalDeck) {
        const localMatch = loadMatchState(sessionId);
        if (localMatch) {
          originalDeck = deckFromMatchState(localMatch);
        } else if (user?.uid) {
          const saved = await loadTeacherSession(user.uid, matchId || sessionId).catch(
            () => null,
          );
          if (saved?.session?.gameDeck) {
            originalDeck = saved.session.gameDeck;
          }
        }
      }

      const capturedSchoolId = activeSchool.schoolId;
      let aiQuestions: GameQuestion[] | undefined;
      if (needsAi) {
        const resolution = user?.uid
          ? await resolveActiveAiKeyForTeacher(user.uid, {
              schoolId: capturedSchoolId,
            })
          : { status: "missing_key" as const };
        if (resolution.status === "missing_school_key") {
          setReinforcementError(
            formatMessage(t.errors.missingSchoolAiKey, {
              school: resolution.schoolName,
            }),
          );
          setCanPlayOriginalOnly(singleMiss);
          return;
        }
        if (resolution.status !== "ok") {
          setReinforcementError(
            singleMiss
              ? t.results.missingAiKeySingleError
              : t.results.missingAiKeyError,
          );
          setCanPlayOriginalOnly(singleMiss);
          return;
        }
        try {
          aiQuestions = await withTimeout(
            generateReinforcementQuestionsWithKeyClient(
              currentAnalysis.allAttentionQuestions,
              summary.lessonTitle,
              resolution.key,
              {
                deckId: summary.deckId,
                grade: summary.grade ?? originalDeck?.metadata.grade,
                subject: summary.subject ?? originalDeck?.metadata.subject,
                teacherUid: user?.uid,
              },
            ),
          );
        } catch (err) {
          setCanPlayOriginalOnly(singleMiss);
          if (err instanceof ReinforcementTimeoutError) {
            setReinforcementError(t.results.reinforcementTimeout);
            return;
          }
          throw err;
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
          // Opening the lobby can reload the page, which would drop a write in
          // flight. The limit keeps an offline class from getting stuck here.
          await Promise.race([
            Promise.allSettled([
              saveTeacherDeck(
                user.uid,
                result.gameDeck,
                useAi ? "reinforcement_ai" : "reinforcement_direct",
              ),
              saveTeacherSession(user.uid, result.publicSession, {
                status: "lobby",
              }),
            ]),
            new Promise((resolve) => setTimeout(resolve, 5000)),
          ]);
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
          toUserMessage(data.message, t.results.reinforcementApiError, locale),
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
      if (err instanceof OriginalQuestionUnavailableError) {
        setCanPlayOriginalOnly(false);
        setReinforcementError(t.results.originalUnavailableError);
        return;
      }
      setReinforcementError(
        toUserMessage(err, t.results.reinforcementGenericError, locale),
      );
    } finally {
      setReinforcementBusy(null);
    }
  }

  if (!hydrated) {
    return (
      <LoadingState layout="page" label={t.results.loadingAria} />
    );
  }

  if (!summary) {
    return (
      <ErrorState
        layout="page"
        title={t.results.notFoundTitle}
        description={t.results.notFoundHint}
        actions={
          <GameButton variant="primary" href="/" leftIcon={<ArrowLeftIcon />}>
            {t.results.openNewLesson}
          </GameButton>
        }
      />
    );
  }

  const analysis = analyzeThermometer(summary, locale);
  const isCollective = summary.dynamic === "collective_challenge";
  const isTugOfWar = summary.dynamic === "tug_of_war";
  const isMemoryGame = summary.dynamic === "memory_game";
  const isGameshow = summary.dynamic === "gameshow_quiz";
  const isOpenTheBox = summary.dynamic === "open_the_box";
  const isAnagram = summary.dynamic === "anagram";
  const isSpeakingCards = summary.dynamic === "speaking_cards";
  const isUnjumble = summary.dynamic === "unjumble";
  const isFlashCards = summary.dynamic === "flash_cards";
  const isWheel = summary.dynamic === "spin_the_wheel";
  const isCryptoHack = summary.dynamic === "crypto_hack";
  const isSpeakingTurmaMode =
    isSpeakingCards && !(summary.teamRankings && summary.teamRankings.length > 1);
  const isQrLive = summary.mode === "qr_live";
  const badgeIconDynamic: DynamicBadgeIconId = isQrLive
    ? summary.dynamic === "speed_quiz"
      ? "speed_quiz"
      : isCryptoHack
        ? "crypto_hack"
        : "qr_classic"
    : summary.dynamic === "speed_quiz"
      ? "classic"
      : summary.dynamic;
  const playerRankings = summary.playerRankings ?? [];
  // Team rooms open with the team podium; students only show on request.
  const teamReport = isQrLive ? summary.teamRankings : undefined;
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
  const speakingPracticedCount = summary.questionStats.filter(
    (stat) => stat.totalAnswers > 0,
  ).length;
  const flashMasteredCount = summary.questionStats.filter(
    (stat) => stat.correctAnswers > 0,
  ).length;
  const flashExtraReviewCount = summary.questionStats.filter(
    (stat) => stat.totalAnswers > stat.correctAnswers,
  ).length;
  const collectiveGoalReached = analysis.overallAccuracy >= 80;
  const hasMissed = analysis.allAttentionQuestions.length > 0;

  return (
    <PageShell className="space-y-6">
        <div role="status" className="no-print">
          {saving ? (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-medium dark:border-slate-800 dark:bg-slate-900">
              {t.results.saving}
            </p>
          ) : record?.save === "failed" || record?.save === "pending" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <p>
                {record.failure === "too_large"
                  ? t.results.saveFailedTooLarge
                  : t.results.saveFailedNetwork}
              </p>
              {user?.uid && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRetrySave()}
                >
                  {t.common.retry}
                </GameButton>
              )}
            </div>
          ) : null}
        </div>

        {/* Cabeçalho e Ações Finais */}
        <TeacherPageHeader
          className="print-card"
          showNavigation={!isConfigured || Boolean(user)}
          eyebrow={
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                <DynamicIcon
                  dynamic={badgeIconDynamic}
                  className="h-4 w-4 shrink-0"
                />
                <span>
                {isCollective
                  ? t.results.headerCollective
                  : isQrLive
                    ? summary.dynamic === "speed_quiz"
                      ? t.results.headerQrSpeed
                      : isCryptoHack
                        ? t.results.headerQrCrypto
                        : t.results.headerQrClassic
                    : isTugOfWar
                      ? t.results.headerTugOfWar
                      : isMemoryGame
                        ? t.results.headerMemory
                        : isGameshow
                          ? t.results.headerGameshow
                          : isOpenTheBox
                            ? t.results.headerOpenBox
                            : isAnagram
                              ? t.results.headerAnagram
                              : isSpeakingCards
                                ? t.results.headerSpeaking
                                : isUnjumble
                                  ? t.results.headerUnjumble
                                  : isFlashCards
                                    ? t.results.headerFlashCards
                                    : isWheel
                                      ? t.results.headerSpinWheel
                                      : t.results.headerTeams}
                </span>
              </span>
              {classGroup && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {formatMessage(t.history.classTag, { name: classGroup })}
                </span>
              )}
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
            </>
          }
          title={summary.lessonTitle}
          subtitle={
            <>
              {t.results.overallAccuracyLine}{" "}
              <strong className="text-slate-900 dark:text-slate-100">
                {analysis.hasAnswers
                  ? `${analysis.overallAccuracy}%`
                  : t.results.noAnswers}
              </strong>{" "}
              {formatMessage(t.results.questionsAnalyzed, {
                count: summary.questionStats.length,
              })}
            </>
          }
          back={
            safeReturnUrl
              ? {
                  href: safeReturnUrl,
                  label: t.results.backToLesson,
                  shortLabel: t.common.backShort,
                }
              : {
                  href: "/history",
                  label: t.nav.history,
                  shortLabel: t.common.backShort,
                }
          }
        >
          <div className="no-print relative mt-4 flex w-full flex-wrap items-center gap-2.5">
            {hasMissed ? (
              <GameButton
                variant="primary"
                accent="amber"
                className="w-full sm:w-auto"
                onClick={() => setReviewOpen(true)}
              >
                {formatMessage(t.results.reviewMissedBtn, {
                  count: analysis.allAttentionQuestions.length,
                })}
              </GameButton>
            ) : (
              <GameButton
                variant="primary"
                accent="indigo"
                className="w-full sm:w-auto"
                href="/"
              >
                {t.results.openNewLesson}
              </GameButton>
            )}
            <GameButton
              variant="secondary"
              accent="indigo"
              leftIcon={<RotateCcwIcon />}
              onClick={() => void handlePlayAgain()}
            >
              {t.results.playAgain}
            </GameButton>
            {hasMissed && (
              <GameButton variant="secondary" href="/">
                {t.results.openNewLesson}
              </GameButton>
            )}
            <div className="md:relative">
              <GameButton
                leftIcon={<MenuIcon />}
                variant="secondary"
                aria-expanded={optionsOpen}
                aria-controls="results-options"
                onClick={() => setOptionsOpen((value) => !value)}
              >
                {t.results.optionsBtn}
              </GameButton>
              {optionsOpen && (
                <div
                  aria-hidden="true"
                  className="fixed inset-0 z-30"
                  onClick={() => setOptionsOpen(false)}
                />
              )}
              <div
                id="results-options"
                className={`absolute right-0 top-full z-40 mt-2 w-64 max-w-[calc(100vw-2rem)] flex-col items-stretch gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl md:right-0 lg:left-0 lg:right-auto dark:border-slate-700 dark:bg-slate-900 ${
                  optionsOpen ? "flex" : "hidden"
                }`}
              >
                <GameButton
                  variant="secondary"
                  className="w-full"
                  leftIcon={<DownloadIcon />}
                  onClick={() => {
                    setOptionsOpen(false);
                    handleDownloadCsv();
                  }}
                >
                  {t.results.downloadCsv}
                </GameButton>
                <GameButton
                  variant="secondary"
                  className="w-full"
                  leftIcon={<PrinterIcon />}
                  onClick={() => {
                    setOptionsOpen(false);
                    handlePrintPdf();
                  }}
                >
                  {t.results.printPdf}
                </GameButton>
              </div>
            </div>
          </div>
        </TeacherPageHeader>

        {/* Pódio Animado ou Desempenho Coletivo da Turma */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="print-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            {isCollective ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t.results.collectiveHeading}
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      collectiveGoalReached
                        ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200"
                        : "bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-200"
                    }`}
                  >
                    {collectiveGoalReached
                      ? t.results.collectiveGoalReached
                      : t.results.collectiveGoalTarget}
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
                        {analysis.hasAnswers
                          ? `${analysis.overallAccuracy}%`
                          : t.results.noAnswers}
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                        {formatMessage(t.results.collectiveSummaryLine, {
                          correct: collectiveQuestionsCorrect,
                          total: summary.questionStats.length,
                        })}
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {t.results.collectiveModeNote}
                    </p>
                  </div>

                  <progress
                    className="collective-progress mt-4"
                    max={100}
                    value={analysis.overallAccuracy}
                    aria-label={t.results.collectiveProgressAria}
                    style={
                      {
                        "--progress-bar-fill": collectiveGoalReached
                          ? "var(--color-success-graphic)"
                          : "var(--color-primary)",
                      } as CSSProperties
                    }
                  />
                </div>
              </>
            ) : isSpeakingTurmaMode ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t.results.speakingHeading}
                  </h2>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
                    {t.results.speakingBadge}
                  </span>
                </div>
                <div className="mt-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <p className="font-mono text-4xl font-black text-slate-900 dark:text-slate-100">
                    {speakingPracticedCount}/{summary.questionStats.length}
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.results.speakingCountLabel}
                  </p>
                </div>
              </>
            ) : isFlashCards ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t.results.flashCardsHeading}
                  </h2>
                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-950 dark:bg-indigo-950 dark:text-indigo-200">
                    {t.results.flashCardsBadge}
                  </span>
                </div>
                <div className="mt-4 rounded-2xl border-2 border-indigo-200 bg-indigo-50/60 p-5 dark:border-indigo-800 dark:bg-indigo-950/30">
                  <p className="font-mono text-4xl font-black text-slate-900 dark:text-slate-100">
                    {flashMasteredCount}/{summary.questionStats.length}
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                    {formatMessage(t.results.flashCardsStats, {
                      extra: flashExtraReviewCount,
                      extraWord:
                        flashExtraReviewCount === 1
                          ? t.results.flashExtraSingular
                          : t.results.flashExtraPlural,
                    })}
                  </p>
                </div>
              </>
            ) : isQrLive ? (
              <>
                {teamReport && (
                  <div className="mb-4">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {t.teams.reportHeading}
                    </h2>
                    <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">
                      {t.teams.reportHint}
                    </p>
                    <TeamStandingsBoard
                      standings={teamReport}
                      noPoints={analysis.hasNoScores}
                    />
                    <GameButton
                      variant="secondary"
                      size="sm"
                      className="no-print mt-3 min-h-11"
                      aria-expanded={showStudents}
                      onClick={() => setShowStudents((v) => !v)}
                    >
                      {showStudents ? t.teams.hideByStudent : t.teams.viewByStudent}
                    </GameButton>
                  </div>
                )}
                {(!teamReport || showStudents) && (
                <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {formatMessage(t.results.qrRankingHeading, {
                        count: playerRankings.length,
                      })}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t.results.qrRankingHint}
                    </p>
                  </div>
                  {playerRankings.length > 5 && (
                    <Field
                      className="no-print"
                      label={t.results.searchNicknameAria}
                      labelHidden
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="search"
                          value={rankingQuery}
                          onChange={(e) => setRankingQuery(e.target.value)}
                          placeholder={t.results.searchNicknamePlaceholder}
                        />
                      )}
                    </Field>
                  )}
                </div>

                {playerRankings.length > 0 ? (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {playerRankings.slice(0, 3).map((player) => (
                        <div
                          key={player.playerId}
                          className={`arena-motion rounded-2xl border-2 p-4 transition ${
                            (analysis.hasNoScores
                              ? undefined
                              : RANK_STYLES[player.rank]) ??
                            "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                          }`}
                        >
                          <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                            {analysis.hasNoScores
                              ? t.results.noPointsBadge
                              : formatMessage(t.results.placeRank, {
                                  rank: player.rank,
                                })}
                          </span>
                          <p className="mt-2 truncate text-lg font-extrabold text-slate-900 dark:text-slate-100">
                            {player.nickname}
                          </p>
                          <p className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-300">
                            {formatNumber(player.score)}{" "}
                            {isCryptoHack ? t.common.crypto : t.common.pts}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {formatMessage(t.results.hitsOutOf, {
                              correct: player.correctCount,
                              total: player.answeredCount,
                            })}
                            {player.avgResponseMs !== undefined &&
                            player.answeredCount > 0
                              ? ` · ${(player.avgResponseMs / 1000).toFixed(1)}s`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="stack-table w-full text-left text-xs sm:text-sm">
                        <thead className="sticky top-0 bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">
                              {t.results.colPos}
                            </th>
                            <th className="px-3.5 py-2.5">
                              {t.results.colParticipant}
                            </th>
                            {teamReport && (
                              <th className="px-3.5 py-2.5">{t.teams.colTeam}</th>
                            )}
                            <th className="px-3.5 py-2.5">
                              {t.results.colHits}
                            </th>
                            <th className="px-3.5 py-2.5">
                              {t.results.colAvgTime}
                            </th>
                            <th className="px-3.5 py-2.5 text-right">
                              {isCryptoHack ? t.common.crypto : t.common.points}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredPlayerRankings.map((player) => (
                            <tr
                              key={player.playerId}
                              className="bg-white dark:bg-slate-900"
                            >
                              <td data-label={t.results.colPos} className="px-3.5 py-2.5 font-mono font-black">
                                #{player.rank}
                              </td>
                              <td data-label={t.results.colParticipant} className="px-3.5 py-2.5 font-bold">
                                {player.nickname}
                              </td>
                              {teamReport && (
                                <td data-label={t.teams.colTeam} className="px-3.5 py-2.5">
                                  {findLiveTeam(player.teamId, locale)?.name ?? "—"}
                                </td>
                              )}
                              <td data-label={t.results.colHits} className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                {player.correctCount}/{player.answeredCount}
                              </td>
                              <td data-label={t.results.colAvgTime} className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                                {player.answeredCount > 0 &&
                                player.avgResponseMs !== undefined
                                  ? `${(player.avgResponseMs / 1000).toFixed(1)}s`
                                  : "—"}
                              </td>
                              <td data-label={isCryptoHack ? t.common.crypto : t.common.points} className="px-3.5 py-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300">
                                {formatNumber(player.score)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
                    {t.results.noQrParticipants}
                  </p>
                )}
                </>
                )}
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isTugOfWar
                    ? t.results.podiumTugTitle
                    : isMemoryGame
                      ? t.results.podiumMemoryTitle
                      : isGameshow
                        ? t.results.podiumGameshowTitle
                        : isOpenTheBox
                          ? t.results.podiumOpenBoxTitle
                          : isAnagram
                            ? t.results.podiumAnagramTitle
                            : isSpeakingCards
                              ? t.results.podiumSpeakingTitle
                              : isUnjumble
                                ? t.results.podiumUnjumbleTitle
                                : isWheel
                                  ? t.results.podiumSpinWheelTitle
                                  : t.results.podiumTeamsTitle}
                </h2>
                {isGameshow && summary.gameshow && (
                  <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    {formatMessage(t.results.gameshowBonusLine, {
                      rounds: summary.gameshow.bonusRoundsCompleted,
                      points: summary.gameshow.bonusPointsAwarded,
                    })}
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
                      ? formatMessage(t.results.tugDrawLine, {
                          target: tugSummary.targetPulls,
                        })
                      : Math.abs(tugSummary.position) >= tugSummary.targetPulls
                        ? formatMessage(t.results.tugKnockoutLine, {
                            winner:
                              analysis.podium[0]?.teamName ??
                              t.results.winnerTeamFallback,
                            pos: Math.abs(tugSummary.position),
                            target: tugSummary.targetPulls,
                          })
                        : formatMessage(t.results.tugAdvantageLine, {
                            winner:
                              analysis.podium[0]?.teamName ??
                              t.results.winnerTeamFallback,
                            pos: Math.abs(tugSummary.position),
                            target: tugSummary.targetPulls,
                          })}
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
                        className={`arena-motion flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 px-3 py-2 transition sm:block sm:p-4 ${
                          (analysis.hasNoScores
                            ? undefined
                            : RANK_STYLES[team.rank]) ??
                          "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60"
                        }`}
                      >
                        <span className="inline-block rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-slate-700">
                          {isTugOfWar && tugSummary?.position === 0
                            ? t.results.tieBadge
                            : analysis.hasNoScores
                              ? t.results.noPointsBadge
                              : formatMessage(t.results.placeRank, {
                                  rank: team.rank,
                                })}
                        </span>
                        <p className="min-w-0 flex-1 truncate text-base font-extrabold text-slate-900 sm:mt-2 sm:text-lg dark:text-slate-100">
                          {team.teamName}
                        </p>
                        <p className="font-mono text-lg font-black text-indigo-700 sm:mt-1 sm:text-2xl dark:text-indigo-300">
                          {formatNumber(team.score)} {t.common.pts}
                        </p>
                        <p className="w-full text-xs text-slate-600 dark:text-slate-400">
                          {team.correctCount}{" "}
                          {isMemoryGame
                            ? team.correctCount === 1
                              ? t.results.pairFound
                              : t.results.pairsFound
                            : team.correctCount === 1
                              ? t.results.hitSingular
                              : t.results.hitPlural}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                    {t.results.participationDone}
                  </p>
                )}
              </>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {analysis.achievements.map((badge) => (
                <span
                  key={badge.id}
                  title={badge.description}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                >
                  <StarIcon filled className="h-3 w-3 shrink-0" />
                  {badge.label}
                </span>
              ))}
            </div>
          </div>

          {/* Card Pontos de Atenção */}
          <div className="print-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.results.attentionHeading}
            </h2>

            {!analysis.hasAnswers ? (
              <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                {analysis.statusMessage}
              </p>
            ) : analysis.isAllMastered ? (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <p className="text-sm font-extrabold">
                  {analysis.statusMessage}
                </p>
                <p className="mt-1 text-xs">
                  {t.results.attentionAllMasteredSub}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {analysis.attentionPoints.map((item) => (
                  <article
                    key={item.questionId}
                    className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-amber-200 px-2 py-0.5 text-xs font-extrabold text-amber-950 dark:bg-amber-900 dark:text-amber-100">
                        {formatMessage(t.results.attentionPercentHit, {
                          percent: item.accuracyPercent,
                        })}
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
                      <strong>
                        {formatMessage(t.results.attentionAnswerPrefix, {
                          option: item.correctOptionId,
                        })}
                      </strong>{" "}
                      {item.explanation ?? t.results.attentionFallbackHint}
                    </p>
                  </article>
                ))}

                <div className="no-print space-y-3 pt-2">
                  <ActiveSchoolSelector
                    state={activeSchool}
                    id="results-active-school"
                  />
                  <div className="flex flex-wrap gap-2">
                    <GameButton
                      variant="secondary"
                      accent="amber"
                      size="sm"
                      disabled={reinforcementBusy !== null}
                      loading={reinforcementBusy === "direct"}
                      onClick={() => void handleCreateReinforcementQuiz(false)}
                    >
                      {reinforcementBusy === "direct"
                          ? t.results.creatingReinforcement
                          : analysis.allAttentionQuestions.length === 1
                          ? t.results.createReinforcementSingleBtn
                          : formatMessage(t.results.createReinforcementBtn, {
                            count: analysis.allAttentionQuestions.length,
                      })}
                    </GameButton>
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      disabled={reinforcementBusy !== null}
                      loading={reinforcementBusy === "ai"}
                      onClick={() => void handleCreateReinforcementQuiz(true)}
                    >
                      {reinforcementBusy === "ai"
                          ? t.results.generatingAiVariations
                          : t.results.generateAiVariationsBtn}
                    </GameButton>
                  </div>
                  {reinforcementError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-semibold text-red-700 dark:text-red-300"
                    >
                      {reinforcementError}
                    </p>
                  )}
                  {canPlayOriginalOnly && (
                    <GameButton
                      variant="secondary"
                      size="sm"
                      className="mt-2"
                      disabled={reinforcementBusy !== null}
                      onClick={() =>
                        void handleCreateReinforcementQuiz(false, {
                          originalOnly: true,
                        })
                      }
                    >
                      {t.results.playOriginalOnlyBtn}
                    </GameButton>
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
                {t.results.thermometerCaption}
              </caption>
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colQuestion}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colBncc}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colAnswerKey}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colHits}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colAccuracyRate}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    {t.results.colDistractors}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {summary.questionStats.map((stat, idx) => {
                  const optionEntries = stat.optionCounts
                    ? (["A", "B", "C", "D"] as const)
                        .filter((optId) => stat.optionCounts?.[optId] !== undefined)
                        .map((optId) => ({
                          id: optId,
                          count: stat.optionCounts?.[optId] ?? 0,
                          isCorrect: optId === stat.correctOptionId,
                        }))
                    : [];
                  const maxDistractorCount = optionEntries
                    .filter((entry) => !entry.isCorrect && entry.count > 0)
                    .reduce((max, entry) => Math.max(max, entry.count), 0);
                  const totalCounted = optionEntries.reduce(
                    (sum, entry) => sum + entry.count,
                    0,
                  );

                  return (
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
                      {stat.totalAnswers === 0 ? (
                        <span className="text-slate-600 dark:text-slate-400">
                          {t.results.noAnswers}
                        </span>
                      ) : (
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
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {optionEntries.length === 0 ? (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          —
                        </span>
                      ) : (
                        <ul
                          aria-label={formatMessage(
                            t.results.distractorsListAria,
                            { index: idx + 1 },
                          )}
                          className="min-w-[160px] space-y-1"
                        >
                          {optionEntries.map((entry) => {
                            const pct =
                              totalCounted > 0
                                ? Math.round((entry.count / totalCounted) * 100)
                                : 0;
                            const isTopDistractor =
                              !entry.isCorrect &&
                              maxDistractorCount > 0 &&
                              entry.count === maxDistractorCount;
                            return (
                              <li
                                key={entry.id}
                                className="flex items-center gap-1.5 text-xs"
                              >
                                <span
                                  className={`w-4 shrink-0 font-bold ${
                                    entry.isCorrect
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : isTopDistractor
                                        ? "text-amber-700 dark:text-amber-300"
                                        : "text-slate-600 dark:text-slate-400"
                                  }`}
                                >
                                  {entry.id}
                                </span>
                                <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className={`h-full rounded-full ${
                                      entry.isCorrect
                                        ? "bg-emerald-600"
                                        : isTopDistractor
                                          ? "bg-amber-500"
                                          : "bg-slate-400 dark:bg-slate-500"
                                    }`}
                                  />
                                </div>
                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                  {entry.count}
                                </span>
                                {entry.isCorrect && (
                                  <span className="sr-only">
                                    {t.results.correctOptionSr}
                                  </span>
                                )}
                                {isTopDistractor && (
                                  <span className="sr-only">
                                    {t.results.topDistractorSr}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

      <ReviewMissedModal
        open={reviewOpen}
        missedQuestions={analysis.allAttentionQuestions}
        onClose={() => setReviewOpen(false)}
        onCreateReinforcement={handleCreateReinforcementQuiz}
        reinforcementBusy={reinforcementBusy}
        reinforcementError={reinforcementError}
        onPlayOriginalOnly={
          canPlayOriginalOnly
            ? () =>
                void handleCreateReinforcementQuiz(false, {
                  originalOnly: true,
                })
            : undefined
        }
      />
    </PageShell>
  );
}
