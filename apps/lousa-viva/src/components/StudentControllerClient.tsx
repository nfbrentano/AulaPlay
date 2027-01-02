"use client";

import { QuestionImage } from "@/components/QuestionImage";
import { ReadAloudControl } from "@/components/ReadAloudControl";
import { liveReadAloudContent } from "@/lib/read-aloud-content";
import { useReadAloud } from "@/lib/use-read-aloud";
import { LiveRegion } from "@/components/ui/LiveRegion";
import { getStudentScoreboardAnnouncement } from "@/lib/arena-announcement";

import { PreferencesButton } from "@/components/PreferencesButton";
import { usePreferences } from "@/components/PreferencesProvider";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  generateSafeNickname,
  validateCustomNickname,
  type LiveRoomPublicQuestion,
  type OptionId,
} from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import {
  ConfirmDialog,
  ConnectionNotice,
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
} from "@/components/ui";
import { TeamBadge, TeamStandingsBoard } from "@/components/TeamViews";
import { findLiveTeam } from "@/lib/live-room-teams";
import {
  drawThreeTerminals,
  getCycleQuestionId,
  generateVaultPasswordOptions,
  shuffleQuestionsForCycle,
  type CryptoTerminalOption,
} from "@/lib/crypto-hack";
import { formatMessage, resolveLocaleFromSearch } from "@/lib/i18n";
import {
  clearStudentPlayerSession,
  computeQuestionRemainingTimer,
  getOrCreateStudentPlayerId,
  joinLiveRoomAsStudent,
  leaveLiveRoomAsStudent,
  submitLiveRoomAnswer,
  AnswerRejectedError,
  subscribeToLiveRoom,
  subscribeToSinglePlayer,
  toPublicPlayerId,
  type LiveRoomDoc,
  type LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";
import {
  useConnectionLost,
  useConnectionNotice,
} from "@/lib/connection-status";
import { useScreenWakeLock } from "@/lib/screen-wake-lock";
import { getExitFlowMessages } from "@/lib/exit-flow-i18n";
import { ARENA_THEME_TOKENS, OPTION_PALETTE } from "@/lib/option-palette";
import { validatePin } from "@/lib/pin";
import { useDynamicRouteParam } from "@/lib/route-params";
import {
  CryptoHackFeedbackBanner,
  CryptoHackTerminalStage,
} from "./CryptoHackStudentPanels";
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
  | "LEFT"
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

const UNCONFIRMED_ANSWER_MS = 5_000;
const STUDENT_WARNING_CLASS =
  "rounded-xl border border-amber-300 bg-amber-100 px-3 py-2 text-center text-sm font-bold text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100";

export function StudentControllerClient(props: StudentControllerClientProps) {
  const rawPin = useDynamicRouteParam(props.pin, "000000", /^\/j\/([^/]+)/);
  const pin = validatePin(rawPin) ?? rawPin;
  return <StudentControllerScreen key={pin} pin={pin} />;
}

function StudentControllerScreen({ pin }: StudentControllerClientProps) {
  const { locale, t, setRoomLocale, formatNumber } = useLocale();
  const { closePreferences } = usePreferences();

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
  const [pendingAnswer, setPendingAnswer] = useState<{
    questionId: string;
    optionId: OptionId;
  } | null>(null);
  const [answerUnconfirmed, setAnswerUnconfirmed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [hasLeftVoluntarily, setHasLeftVoluntarily] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submittedByQuestion, setSubmittedByQuestion] = useState<
    Record<string, OptionId>
  >(() => loadSubmittedMap(pin));
  const [selfPacedIndex, setSelfPacedIndex] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Crypto Hack states
  const [vaultPasswordOptions, setVaultPasswordOptions] = useState<string[]>(
    () => generateVaultPasswordOptions(),
  );
  const [selectedVaultPassword, setSelectedVaultPassword] = useState<string>(
    () => vaultPasswordOptions[0] ?? "SOLAR-7",
  );
  const [cryptoDeck, setCryptoDeck] = useState<LiveRoomPublicQuestion[]>([]);
  const [cryptoDeckPos, setCryptoDeckPos] = useState(0);
  const [cryptoCycle, setCryptoCycle] = useState(0);
  const [drawnTerminalsByQuestion, setDrawnTerminalsByQuestion] = useState<{
    questionKey: string;
    terminals: CryptoTerminalOption[];
  } | null>(null);
  const [dismissedHackReqId, setDismissedHackReqId] = useState<string | null>(
    null,
  );

  const questionStartMsRef = useRef<number>(Date.now());
  const exitText = useMemo(() => getExitFlowMessages(locale), [locale]);


  useEffect(() => {
    setSubmittedByQuestion(loadSubmittedMap(pin));
  }, [pin]);

  // Student inherits the lesson/room locale (?lang= or room.locale) until they choose one.
  useEffect(() => {
    const queryLocale = resolveLocaleFromSearch();
    const inherited = queryLocale ?? room?.locale ?? "pt-BR";
    setRoomLocale(inherited);
  }, [room?.locale, setRoomLocale]);

  useEffect(() => {
    return () => {
      setRoomLocale(null);
    };
  }, [setRoomLocale]);

  useEffect(() => {
    if (!pin) return;
    if (!validatePin(pin)) {
      setRoom(null);
      setRoomLoaded(true);
      setPlayerLoaded(true);
      setErrorText(t.student.invalidRoomCode);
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
        setErrorText(t.student.connectRoomError);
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
  }, [pin, playerId, t.student.connectRoomError, t.student.invalidRoomCode]);

  const isCryptoHack = room?.dynamic === "crypto_hack";

  // Keep selfPacedIndex aligned with unanswered questions on reconnect (non-crypto_hack)
  useEffect(() => {
    if (!room || room.pacingMode !== "self_paced" || isCryptoHack) return;
    const firstUnanswered = room.questionsPublic.findIndex(
      (q) => !(q.id in submittedByQuestion),
    );
    if (firstUnanswered >= 0 && selfPacedIndex < firstUnanswered) {
      setSelfPacedIndex(firstUnanswered);
    }
  }, [isCryptoHack, room, selfPacedIndex, submittedByQuestion]);

  // Initialize shuffled deck when entering Crypto Hack
  useEffect(() => {
    if (
      !isCryptoHack ||
      !room ||
      room.questionsPublic.length === 0 ||
      cryptoDeck.length > 0
    ) {
      return;
    }
    setCryptoDeck(
      shuffleQuestionsForCycle(
        room.questionsPublic as unknown as Parameters<
          typeof shuffleQuestionsForCycle
        >[0],
      ) as unknown as LiveRoomPublicQuestion[],
    );
  }, [cryptoDeck.length, isCryptoHack, room]);

  const activeQuestion: LiveRoomPublicQuestion | null = useMemo(() => {
    if (!room) return null;
    if (isCryptoHack) {
      return (
        cryptoDeck[cryptoDeckPos] ??
        room.questionsPublic[cryptoDeckPos] ??
        room.questionsPublic[0] ??
        null
      );
    }
    if (room.pacingMode === "self_paced") {
      return room.questionsPublic[selfPacedIndex] ?? null;
    }
    return room.currentQuestion;
  }, [cryptoDeck, cryptoDeckPos, isCryptoHack, room, selfPacedIndex]);

  const effectiveQuestionId = useMemo(() => {
    if (!activeQuestion) return "";
    if (isCryptoHack) {
      return getCycleQuestionId(activeQuestion.id, cryptoCycle);
    }
    return activeQuestion.id;
  }, [activeQuestion, cryptoCycle, isCryptoHack]);

  useEffect(() => {
    questionStartMsRef.current =
      activeQuestion?.startedAtMs ?? Date.now();
    setNowMs(Date.now());
  }, [effectiveQuestionId, activeQuestion?.startedAtMs]);

  const myPublicPlayerId = useMemo(
    () => toPublicPlayerId(player?.playerId ?? playerId),
    [player?.playerId, playerId],
  );

  const myRankingEntry = useMemo(() => {
    if (!room || !player) return null;
    return room.rankings.find((r) => r.playerId === myPublicPlayerId) ?? null;
  }, [myPublicPlayerId, player, room]);

  const teamMode = Boolean(room?.teamCount);
  const myTeam = teamMode ? findLiveTeam(player?.teamId, locale) : null;
  const myTeamStanding = myTeam
    ? (room?.teamStandings.find((s) => s.teamId === myTeam.id) ?? null)
    : null;
  const scoreboardRank = teamMode ? myTeamStanding?.rank : myRankingEntry?.rank;

  const status: UiStatus = useMemo(() => {
    if (hasLeftVoluntarily || player?.left) return "LEFT";
    if (!roomLoaded || !playerLoaded) return "CONNECTING";
    if (!room) return "NOT_FOUND";
    if (player?.kicked) return "KICKED";
    if (!player) {
      return room.phase === "FINISHED" ? "FINISHED" : "NEEDS_NICKNAME";
    }
    if (room.phase === "FINISHED") return "FINISHED";
    if (room.phase === "LOBBY") return "WAITING";

    if (room.pacingMode === "self_paced") {
      if (!isCryptoHack && selfPacedIndex >= room.questionsPublic.length) {
        return "SELF_PACED_DONE";
      }
      return "QUESTION_ACTIVE";
    }

    if (room.phase === "QUESTION_ACTIVE") return "QUESTION_ACTIVE";
    if (room.phase === "REVEAL_ANSWER") return "REVEAL";
    if (room.phase === "SCOREBOARD") return "SCOREBOARD";
    return "WAITING";
  }, [
    hasLeftVoluntarily,
    isCryptoHack,
    player,
    playerLoaded,
    room,
    roomLoaded,
    selfPacedIndex,
  ]);

  // Read aloud: only what this phone is showing.
  const readingQuestion = status === "REVEAL" ? room?.currentQuestion : activeQuestion;
  const readingFeedback =
    player?.lastFeedback?.questionId === effectiveQuestionId
      ? player.lastFeedback
      : null;
  // Right answers in Crypto Hack go to the terminals: nothing is shown to read.
  const feedbackOnScreen =
    status === "QUESTION_ACTIVE" &&
    room?.pacingMode === "self_paced" &&
    !(room.dynamic === "crypto_hack" && readingFeedback?.isCorrect);
  const revealedOptionId =
    status === "REVEAL"
      ? (room?.currentQuestion?.correctOptionId ??
        readingFeedback?.correctOptionId)
      : feedbackOnScreen
        ? readingFeedback?.correctOptionId
        : undefined;
  const readingContent = liveReadAloudContent({
    question: readingQuestion,
    open: status === "QUESTION_ACTIVE",
    reveal: revealedOptionId
      ? {
          correctOptionId: revealedOptionId,
          explanation:
            room?.currentQuestion?.explanation ?? readingFeedback?.explanation,
        }
      : null,
    answer:
      pendingAnswer?.questionId === effectiveQuestionId
        ? pendingAnswer.optionId
        : submittedByQuestion[effectiveQuestionId],
  });
  const reading = useReadAloud({
    segments: readingContent.segments,
    contentKey: readingContent.contentKey,
    autoKey: readingContent.autoKey,
    onlineVoice: room?.studentOnlineVoice ? "allowed" : "local_only",
    enabled: room?.studentReadAloud !== false,
  });

  // A question started: nothing may sit on top of the answers.
  useEffect(() => {
    if (status === "QUESTION_ACTIVE") closePreferences();
  }, [status, closePreferences]);

  const isSpeedQuiz = room?.dynamic === "speed_quiz";
  const speedTimer = useMemo(() => {
    if (!isSpeedQuiz || !activeQuestion || status !== "QUESTION_ACTIVE") {
      return null;
    }
    return computeQuestionRemainingTimer({
      startedAtMs: activeQuestion.startedAtMs,
      deadlineMs: activeQuestion.deadlineMs,
      pausedRemainingMs: activeQuestion.pausedRemainingMs,
      timeLimitSeconds: activeQuestion.timeLimitSeconds,
      nowMs,
    });
  }, [activeQuestion, isSpeedQuiz, nowMs, status]);

  useEffect(() => {
    if (
      (!isSpeedQuiz && !isCryptoHack) ||
      status !== "QUESTION_ACTIVE" ||
      !activeQuestion
    ) {
      return;
    }
    setNowMs(Date.now());
    const interval = setInterval(
      () => {
        setNowMs(Date.now());
      },
      isCryptoHack ? 500 : 200,
    );
    return () => clearInterval(interval);
  }, [activeQuestion, isCryptoHack, isSpeedQuiz, status]);

  const cryptoOpponents = useMemo(() => {
    if (!room || !player) return [];
    return room.rankings.filter((r) => r.playerId !== myPublicPlayerId);
  }, [myPublicPlayerId, player, room]);

  const cryptoRemainingSeconds = useMemo(() => {
    if (!isCryptoHack || !room?.cryptoConfig) return null;
    if (room.cryptoConfig.endCondition !== "time") return null;
    if (typeof room.cryptoConfig.pausedRemainingMs === "number") {
      return Math.max(0, Math.ceil(room.cryptoConfig.pausedRemainingMs / 1000));
    }
    if (typeof room.cryptoConfig.endsAtMs === "number") {
      return Math.max(
        0,
        Math.ceil((room.cryptoConfig.endsAtMs - nowMs) / 1000),
      );
    }
    return room.cryptoConfig.durationSeconds;
  }, [isCryptoHack, nowMs, room?.cryptoConfig]);

  const handleAdvanceCryptoQuestion = useMemo(
    () => () => {
      if (!room) return;
      const total = cryptoDeck.length || room.questionsPublic.length;
      if (cryptoDeckPos + 1 >= total) {
        setCryptoCycle((c) => c + 1);
        setCryptoDeckPos(0);
        setCryptoDeck(
          shuffleQuestionsForCycle(
            room.questionsPublic as unknown as Parameters<
              typeof shuffleQuestionsForCycle
            >[0],
          ) as unknown as LiveRoomPublicQuestion[],
        );
      } else {
        setCryptoDeckPos((pos) => pos + 1);
      }
      setDrawnTerminalsByQuestion(null);
    },
    [cryptoDeck.length, cryptoDeckPos, room],
  );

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
        ...(isCryptoHack
          ? {
              passwordOptions: vaultPasswordOptions,
              secretPassword: selectedVaultPassword,
            }
          : {}),
      });
    } catch {
      setErrorText(t.student.joinRoomError);
    } finally {
      setJoining(false);
    }
  }

  async function handleOptionClick(optionId: OptionId) {
    if (
      !room ||
      !player ||
      !activeQuestion ||
      !effectiveQuestionId ||
      pendingAnswer?.questionId === effectiveQuestionId ||
      submittedByQuestion[effectiveQuestionId] ||
      typeof activeQuestion.pausedRemainingMs === "number" ||
      (isSpeedQuiz && speedTimer?.expired)
    ) {
      return;
    }

    const questionId = effectiveQuestionId;
    setPendingAnswer({ questionId, optionId });
    setErrorText(null);
    const responseMs = Math.max(0, Date.now() - questionStartMsRef.current);

    try {
      // Offline, this only settles once the server answers.
      const registered = await submitLiveRoomAnswer({
        pin,
        playerId: player.playerId,
        questionId,
        optionId,
        responseMs,
      });
      setSubmittedByQuestion((current) => {
        const updated = { ...current, [questionId]: registered };
        saveSubmittedMap(pin, updated);
        return updated;
      });
    } catch (err) {
      setErrorText(
        err instanceof AnswerRejectedError
          ? t.student.answerRejected
          : t.student.submitAnswerError,
      );
    } finally {
      setPendingAnswer((current) =>
        current?.questionId === questionId ? null : current,
      );
    }
  }

  async function handleConfirmLeave() {
    if (leaving) return;
    setLeaving(true);
    setErrorText(null);
    try {
      await leaveLiveRoomAsStudent({ pin, playerId });
      clearStudentPlayerSession(pin);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(`${SUBMITTED_CACHE_PREFIX}${pin}`);
        } catch {
          // Ignore storage errors
        }
      }
      setLeaveConfirmOpen(false);
      setHasLeftVoluntarily(true);
    } catch {
      setErrorText(exitText.studentLeaveError);
      setLeaveConfirmOpen(false);
    } finally {
      setLeaving(false);
    }
  }

  function handleExitButtonClick() {
    if (status === "WAITING") {
      void handleConfirmLeave();
      return;
    }
    setLeaveConfirmOpen(true);
  }

  const chosenOption = effectiveQuestionId
    ? submittedByQuestion[effectiveQuestionId]
    : undefined;
  const feedbackForActive =
    player?.lastFeedback &&
    effectiveQuestionId &&
    player.lastFeedback.questionId === effectiveQuestionId
      ? player.lastFeedback
      : null;

  useEffect(() => {
    setAnswerUnconfirmed(false);
    if (!pendingAnswer) return;
    const timer = setTimeout(
      () => setAnswerUnconfirmed(true),
      UNCONFIRMED_ANSWER_MS,
    );
    return () => clearTimeout(timer);
  }, [pendingAnswer]);

  // An answer error belongs to its question; the room errors have no question.
  useEffect(() => {
    if (effectiveQuestionId) setErrorText(null);
  }, [effectiveQuestionId]);

  const connectionLost = useConnectionLost(
    status !== "LEFT" &&
      status !== "KICKED" &&
      status !== "NOT_FOUND" &&
      status !== "FINISHED",
  );
  const connectionNotice = useConnectionNotice(connectionLost);
  useScreenWakeLock(
    status === "WAITING" ||
      status === "QUESTION_ACTIVE" ||
      status === "REVEAL" ||
      status === "SCOREBOARD" ||
      status === "SELF_PACED_DONE",
  );

  const isSendingActive =
    pendingAnswer !== null && pendingAnswer.questionId === effectiveQuestionId;

  // Draw 3 terminals once per correctly answered Crypto Hack question
  useEffect(() => {
    if (
      !isCryptoHack ||
      !feedbackForActive?.isCorrect ||
      !effectiveQuestionId ||
      drawnTerminalsByQuestion?.questionKey === effectiveQuestionId
    ) {
      return;
    }
    setDrawnTerminalsByQuestion({
      questionKey: effectiveQuestionId,
      terminals: drawThreeTerminals({
        hacksEnabled: room?.cryptoConfig?.hacksEnabled ?? true,
        hasTargets: cryptoOpponents.length > 0,
      }),
    });
  }, [
    cryptoOpponents.length,
    drawnTerminalsByQuestion?.questionKey,
    effectiveQuestionId,
    feedbackForActive?.isCorrect,
    isCryptoHack,
    room?.cryptoConfig?.hacksEnabled,
  ]);

  // Auto-advance after brief 1.5s feedback on wrong answer in Crypto Hack
  useEffect(() => {
    if (
      !isCryptoHack ||
      status !== "QUESTION_ACTIVE" ||
      !chosenOption ||
      !feedbackForActive ||
      feedbackForActive.isCorrect
    ) {
      return;
    }
    const timer = setTimeout(() => {
      handleAdvanceCryptoQuestion();
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    chosenOption,
    feedbackForActive,
    handleAdvanceCryptoQuestion,
    isCryptoHack,
    status,
  ]);

  const visibleHackFeedback =
    isCryptoHack &&
    player?.hackFeedback &&
    player.hackFeedback.requestId !== dismissedHackReqId
      ? player.hackFeedback
      : null;

  if (status === "LEFT") {
    return (
      <EmptyState
        layout="page"
        footer={<PreferencesButton appearance="discreet" />}
        title={exitText.studentFarewellTitle}
        description={exitText.studentFarewellSubtitle}
        actions={
          <GameButton variant="primary" href="/j">
            {exitText.studentJoinAnotherClass}
          </GameButton>
        }
      />
    );
  }

  if (status === "NOT_FOUND" || status === "KICKED") {
    return (
      <ErrorState
        layout="page"
        footer={<PreferencesButton appearance="discreet" />}
        title={
          status === "KICKED" ? t.student.kickedTitle : t.student.notFoundTitle
        }
        description={
          status === "KICKED"
            ? t.student.kickedBody
            : (errorText ?? t.student.notFoundBody)
        }
        actions={
          <GameButton variant="primary" href="/j">
            {t.student.enterAnotherCode}
          </GameButton>
        }
      />
    );
  }

  return (
    <main id="main" className="mobile-safe-shell mx-auto flex min-h-dvh max-w-page-focus flex-col justify-between bg-arena-page text-content">
      <header className="flex items-center justify-between gap-2 rounded-xl border border-line bg-arena-surface px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {formatMessage(t.student.roomPrefix, { pin })}{" "}
            {room ? `· ${room.title}` : ""}
          </p>
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
            {player?.nickname ?? t.student.joiningStatus}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isCryptoHack && player?.shieldActive && (
            <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              {t.common.shield}
            </span>
          )}
          <span
            className={`rounded-lg px-3 py-1 font-mono text-sm font-extrabold ${
              isCryptoHack
                ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200"
            }`}
          >
            {formatNumber(player?.score ?? 0)}{" "}
            {isCryptoHack ? t.common.crypto : t.common.pts}
          </span>
          {player &&
            (status === "WAITING" ||
              status === "QUESTION_ACTIVE" ||
              status === "REVEAL" ||
              status === "SCOREBOARD" ||
              status === "SELF_PACED_DONE") && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  loading={leaving}
                  disabled={leaving}
                  onClick={handleExitButtonClick}
                >
                  {leaving
                      ? exitText.studentLeavingBusy
                      : status === "WAITING"
                      ? exitText.studentLeaveWaitingButton
                      : exitText.studentExitButton}
                </GameButton>
            )}
          {status !== "QUESTION_ACTIVE" && (
            <PreferencesButton appearance="discreet" />
          )}
        </div>
      </header>

      {teamMode && player && (
        <p role="status" className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
          {myTeam ? (
            <>
              <span>{t.teams.yourTeam}</span>
              <TeamBadge team={myTeam} />
            </>
          ) : (
            t.teams.waitingTeam
          )}
        </p>
      )}

      <CryptoHackFeedbackBanner
        feedback={visibleHackFeedback}
        onDismiss={() => {
          if (player?.hackFeedback?.requestId) {
            setDismissedHackReqId(player.hackFeedback.requestId);
          }
        }}
      />

      <LiveRegion
        message={
          status === "WAITING"
            ? t.student.waitingBadge
            : status === "QUESTION_ACTIVE" && activeQuestion
              ? feedbackForActive && room?.pacingMode === "self_paced"
                ? feedbackForActive.isCorrect
                  ? formatMessage(t.student.selfPacedRight, {
                      points: feedbackForActive.pointsEarned,
                    })
                  : formatMessage(t.student.selfPacedWrong, {
                      option: feedbackForActive.correctOptionId,
                    })
                : chosenOption
                  ? formatMessage(t.a11y.studentAnswerSent, {
                      option: chosenOption,
                    })
                  : speedTimer?.expired
                    ? t.student.timeUpWaiting
                    : formatMessage(t.a11y.studentQuestion, {
                        number: activeQuestion.questionNumber,
                        prompt: activeQuestion.prompt,
                      })
              : status === "REVEAL" && room
                ? `${
                    feedbackForActive?.isCorrect
                      ? t.student.revealRight
                      : chosenOption
                        ? t.student.revealAlmost
                        : t.student.revealTimeout
                  } ${
                    feedbackForActive?.isCorrect
                      ? formatMessage(t.student.revealPointsEarned, {
                          points: feedbackForActive.pointsEarned,
                        })
                      : formatMessage(t.student.revealCorrectOption, {
                          option:
                            room.currentQuestion?.correctOptionId ??
                            feedbackForActive?.correctOptionId ??
                            "—",
                        })
                  }`
                : status === "SCOREBOARD"
                  ? getStudentScoreboardAnnouncement(
                      scoreboardRank,
                      formatMessage(t.student.scoreboardPoints, {
                        score: formatNumber(player?.score ?? 0),
                      }),
                      t,
                    )
                  : status === "SELF_PACED_DONE"
                    ? t.student.selfPacedDoneTitle
                    : status === "FINISHED"
                      ? player
                        ? formatMessage(t.student.finishedCongrats, {
                            name: player.nickname,
                          })
                        : t.student.finishedFallback
                      : ""
        }
      />

      <div aria-live="polite" className="space-y-2">
        {connectionNotice && (
          <ConnectionNotice state={connectionNotice} live={false}>
            {connectionNotice === "lost"
              ? t.student.connectionLost
              : t.student.connectionRestored}
          </ConnectionNotice>
        )}
        {pendingAnswer && (
          <p className={STUDENT_WARNING_CLASS}>
            {answerUnconfirmed || connectionLost
              ? t.student.answerUnconfirmed
              : t.student.answerSending}
          </p>
        )}
        {errorText && player && (
          <p
            role="alert"
            className="text-center text-sm font-semibold text-red-700 dark:text-red-400"
          >
            {errorText}
          </p>
        )}
      </div>

      {status === "CONNECTING" && (
        <div className="my-auto">
          <LoadingState
            layout="inline"
            label={formatMessage(t.student.connectingText, { pin })}
          />
        </div>
      )}

      {status === "NEEDS_NICKNAME" && room && (
        <section className="my-auto rounded-2xl border border-line bg-arena-surface p-6 shadow-sm">
          <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            {room.pacingMode === "self_paced"
              ? t.student.pacingSelf
              : t.student.pacingLive}
          </span>
          <h1 className="mt-2 text-lg font-bold text-content">
            {room.title}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {formatMessage(
              room.allowCustomName
                ? t.student.roomSummaryCustomName
                : t.student.roomSummarySafeName,
              { count: room.totalQuestions },
            )}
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
              <Field id="student-nickname" label={t.student.customNameLabel}>
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    enterKeyHint="send"
                    value={customNickInput}
                    onChange={(e) => setCustomNickInput(e.target.value)}
                    maxLength={24}
                    placeholder={formatMessage(t.student.customNamePlaceholder, {
                      nick: suggestedNick,
                    })}
                  />
                )}
              </Field>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                    {t.student.safeNickLabel}
                  </p>
                  <p className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {suggestedNick}
                  </p>
                </div>
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setSuggestedNick(generateSafeNickname())}
                >
                  {t.student.swapNick}
                </GameButton>
              </div>
            )}

            {isCryptoHack && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/30">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    {t.student.vaultPasswordTitle}
                  </p>
                  <GameButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const nextOpts = generateVaultPasswordOptions();
                      setVaultPasswordOptions(nextOpts);
                      setSelectedVaultPassword(nextOpts[0] ?? "SOLAR-7");
                    }}
                  >
                    {t.student.vaultReroll}
                  </GameButton>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {vaultPasswordOptions.map((code) => (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={selectedVaultPassword === code}
                      onClick={() => setSelectedVaultPassword(code)}
                      className={`rounded-lg border-2 px-2.5 py-2 font-mono text-xs font-black transition ${
                        selectedVaultPassword === code
                          ? "border-emerald-600 bg-success text-on-success"
                          : "border-emerald-200 bg-white text-slate-900 hover:border-emerald-400 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {t.student.vaultHint}
                </p>
              </div>
            )}

            <GameButton
              variant="primary"
              size="lg"
              loading={joining}
              type="submit"
              disabled={joining}
              className="w-full"
            >
              {joining ? t.student.joiningStatus : t.student.enterRoomBtn}
            </GameButton>
          </form>
        </section>
      )}

      {status === "WAITING" && player && (
        <section className="my-auto rounded-2xl border border-line bg-arena-surface p-6 text-center shadow-sm">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            {t.student.waitingBadge}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-content">
            {player.nickname}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {t.student.waitingHint}
          </p>
        </section>
      )}

      {status === "QUESTION_ACTIVE" && activeQuestion && (
        <section className="my-auto space-y-4 py-4">
          <div className="rounded-2xl border border-line bg-arena-surface p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">
                {isCryptoHack
                  ? formatMessage(t.student.cryptoRoundCounter, {
                      round: cryptoCycle + 1,
                      current: cryptoDeckPos + 1,
                      total: cryptoDeck.length || activeQuestion.totalQuestions,
                    })
                  : formatMessage(t.student.questionCounter, {
                      current: activeQuestion.questionNumber,
                      total: activeQuestion.totalQuestions,
                    })}
              </p>
              <div className="flex items-center gap-1.5">
                {isCryptoHack && room?.cryptoConfig && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-xs font-extrabold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
                    {room.cryptoConfig.endCondition === "time"
                      ? typeof room.cryptoConfig.pausedRemainingMs === "number"
                        ? t.common.paused
                        : `${Math.floor((cryptoRemainingSeconds ?? 0) / 60)}:${String((cryptoRemainingSeconds ?? 0) % 60).padStart(2, "0")}`
                      : formatMessage(t.student.cryptoGoalPill, {
                          goal: formatNumber(room.cryptoConfig.targetCrypto),
                        })}
                  </span>
                )}
                {activeQuestion.gameTitle && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {activeQuestion.gameTitle}
                  </span>
                )}
              </div>
            </div>
            {activeQuestion.imageUrl && (
              <div className="mt-3">
                <QuestionImage
                  imageUrl={activeQuestion.imageUrl}
                  imageAlt={activeQuestion.imageAlt}
                  questionNumber={activeQuestion.questionNumber}
                  variant="mobile"
                />
              </div>
            )}
            <h1 className="mt-1.5 text-base font-bold leading-snug text-content">
              {activeQuestion.prompt}
            </h1>
            {typeof activeQuestion.pausedRemainingMs === "number" && (
              <p
                role="status"
                className="mt-2 inline-flex rounded-md bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950 dark:bg-amber-950 dark:text-amber-200"
              >
                {t.common.paused} · {Math.ceil(activeQuestion.pausedRemainingMs / 1000)}s
              </p>
            )}
            <ReadAloudControl reading={reading} className="mt-2" />
            {speedTimer && (
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-slate-700 dark:text-slate-200">
                    {t.student.speedQuizBadge}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono ${
                      speedTimer.expired
                        ? "bg-red-700 text-white"
                        : speedTimer.remainingSeconds <= 5
                          ? "bg-danger text-on-danger"
                          : "bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-200"
                    }`}
                  >
                    {speedTimer.paused
                      ? `${t.common.paused} · ${speedTimer.remainingSeconds}s`
                      : speedTimer.expired
                        ? t.student.timeUpBadge
                        : `${speedTimer.remainingSeconds}s`}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    role="progressbar"
                    aria-label={t.student.timeRemainingAria}
                    aria-valuemin={0}
                    aria-valuemax={activeQuestion.timeLimitSeconds}
                    aria-valuenow={speedTimer.remainingSeconds}
                    style={{ width: `${speedTimer.progressPercent}%` }}
                    className={`h-full transition-[width] duration-150 ${
                      speedTimer.remainingSeconds <= 5 || speedTimer.expired
                        ? "bg-red-600"
                        : "bg-indigo-600 dark:bg-indigo-400"
                    }`}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3">
            {activeQuestion.options.map((opt) => {
              const spec = OPTION_PALETTE[opt.id];
              const usesDarkOptionText = spec.text === ARENA_THEME_TOKENS.light.text;
              const isChosen =
                chosenOption === opt.id ||
                (isSendingActive && pendingAnswer?.optionId === opt.id);
              const isCorrectRevealed =
                feedbackForActive?.correctOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={
                    Boolean(chosenOption) ||
                    isSendingActive ||
                    typeof activeQuestion.pausedRemainingMs === "number" ||
                    Boolean(speedTimer?.expired)
                  }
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

          {!chosenOption && speedTimer?.expired && (
            <p
              className="text-center text-sm font-bold text-red-700 dark:text-red-300"
            >
              {t.student.timeUpWaiting}
            </p>
          )}

          {chosenOption && room?.pacingMode === "live_sync" && (
            <p className="text-center text-sm font-bold text-indigo-800 dark:text-indigo-300">
              {formatMessage(t.student.submittedLiveWaiting, {
                option: chosenOption,
              })}
            </p>
          )}

          {chosenOption && isCryptoHack && player && (
            feedbackForActive ? (
              feedbackForActive.isCorrect ? (
                drawnTerminalsByQuestion?.questionKey === effectiveQuestionId ? (
                  <CryptoHackTerminalStage
                    key={effectiveQuestionId}
                    pin={pin}
                    playerId={player.playerId}
                    playerNickname={player.nickname}
                    currentScore={player.score}
                    questionKey={effectiveQuestionId}
                    terminals={drawnTerminalsByQuestion.terminals}
                    opponents={cryptoOpponents}
                    onDone={handleAdvanceCryptoQuestion}
                  />
                ) : null
              ) : (
                <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center shadow-sm dark:border-amber-700 dark:bg-amber-950/60">
                  <p className="text-base font-extrabold text-amber-900 dark:text-amber-200">
                    {formatMessage(t.student.cryptoWrongHeader, {
                      option: feedbackForActive.correctOptionId,
                    })}
                  </p>
                  {feedbackForActive.explanation && (
                    <p className="text-xs text-amber-900/90 dark:text-amber-100">
                      {feedbackForActive.explanation}
                    </p>
                  )}
                  <GameButton
                    variant="primary"
                    accent="amber"
                    onClick={handleAdvanceCryptoQuestion}
                    className="w-full"
                  >
                    {t.student.cryptoAdvancingBtn}
                  </GameButton>
                </div>
              )
            ) : (
              <div className="rounded-2xl border border-line bg-arena-surface p-4 text-center shadow-sm">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {formatMessage(t.student.checkingAnswer, {
                    option: chosenOption,
                  })}
                </p>
              </div>
            )
          )}

          {chosenOption && room?.pacingMode === "self_paced" && !isCryptoHack && (
            <div className="space-y-3 rounded-2xl border border-line bg-arena-surface p-4 text-center shadow-sm">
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
                      ? formatMessage(t.student.selfPacedRight, {
                          points: feedbackForActive.pointsEarned,
                        })
                      : formatMessage(t.student.selfPacedWrong, {
                          option: feedbackForActive.correctOptionId,
                        })}
                  </p>
                  {feedbackForActive.explanation && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {feedbackForActive.explanation}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {formatMessage(t.student.answerRecorded, {
                    option: chosenOption,
                  })}
                </p>
              )}

              {teamMode && (
                <TeamStandingsBoard
                  standings={room.teamStandings}
                  highlightTeamId={myTeam?.id}
                />
              )}

              <GameButton
                variant="primary"
                onClick={() => setSelfPacedIndex((idx) => idx + 1)}
                className="w-full"
              >
                {selfPacedIndex + 1 >= room.questionsPublic.length
                    ? t.common.finishGame
                    : t.common.nextQuestion}
              </GameButton>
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
              ? t.student.revealRight
              : chosenOption
                ? t.student.revealAlmost
                : t.student.revealTimeout}
          </h1>
          <p className="mt-2 text-sm font-semibold">
            {feedbackForActive?.isCorrect
              ? formatMessage(t.student.revealPointsEarned, {
                  points: feedbackForActive.pointsEarned,
                })
              : formatMessage(t.student.revealCorrectOption, {
                  option:
                    room.currentQuestion?.correctOptionId ??
                    feedbackForActive?.correctOptionId ??
                    "—",
                })}
          </p>
          <ReadAloudControl reading={reading} className="mt-3" />
          {(room.currentQuestion?.explanation ||
            feedbackForActive?.explanation) && (
            <p className="mt-2 text-xs opacity-90">
              {room.currentQuestion?.explanation ??
                feedbackForActive?.explanation}
            </p>
          )}
          {teamMode && (
            <div className="mt-4 text-content">
              <TeamStandingsBoard
                standings={room.teamStandings}
                highlightTeamId={myTeam?.id}
              />
            </div>
          )}
        </section>
      )}

      {status === "SCOREBOARD" && (
        <section className="my-auto rounded-2xl border border-line bg-arena-surface p-6 text-center shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {teamMode ? t.teams.positionLabel : t.student.scoreboardLabel}
          </p>
          <h1 className="mt-2 text-4xl font-black text-indigo-700 dark:text-indigo-300">
            #{scoreboardRank ?? "-"}
          </h1>
          <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-200">
            {formatMessage(t.student.scoreboardPoints, {
              score: formatNumber(player?.score ?? 0),
            })}
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {t.student.scoreboardHint}
          </p>
          {teamMode && room && (
            <div className="mt-4">
              <TeamStandingsBoard
                standings={room.teamStandings}
                highlightTeamId={myTeam?.id}
              />
            </div>
          )}
        </section>
      )}

      {status === "SELF_PACED_DONE" && (
        <section className="my-auto rounded-2xl border border-line bg-arena-surface p-6 text-center shadow-sm">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            {t.student.selfPacedDoneBadge}
          </span>
          <h1 className="mt-3 text-xl font-extrabold text-content">
            {t.student.selfPacedDoneTitle}
          </h1>
          <p className="mt-2 text-base font-bold text-indigo-700 dark:text-indigo-300">
            {formatMessage(t.student.selfPacedDoneScore, {
              score: formatNumber(player?.score ?? 0),
            })}
            {myRankingEntry
              ? formatMessage(t.student.selfPacedDoneRank, {
                  rank: myRankingEntry.rank,
                })
              : ""}
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {t.student.selfPacedDoneHint}
          </p>
          {teamMode && room && (
            <div className="mt-4">
              <TeamStandingsBoard
                standings={room.teamStandings}
                highlightTeamId={myTeam?.id}
              />
            </div>
          )}
        </section>
      )}

      {status === "FINISHED" && (
        <section className="my-auto space-y-4 rounded-2xl border border-line bg-arena-surface p-6 text-center shadow-sm">
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            {t.student.finishedBadge}
          </span>
          <h1 className="text-2xl font-extrabold text-content">
            {player
              ? formatMessage(t.student.finishedCongrats, {
                  name: player.nickname,
                })
              : t.student.finishedFallback}
          </h1>
          {player && teamMode && room && (
            <>
              <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">
                {formatMessage(t.student.scoreboardPoints, {
                  score: formatNumber(player.score),
                })}
              </p>
              {myTeamStanding && (
                <p className="text-sm font-bold">
                  {formatMessage(t.teams.yourPosition, {
                    rank: myTeamStanding.rank,
                  })}
                </p>
              )}
              <TeamStandingsBoard
                standings={room.teamStandings}
                highlightTeamId={myTeam?.id}
              />
            </>
          )}
          {player && !teamMode && (
            <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">
              {formatMessage(t.student.finishedRankLine, {
                rank: myRankingEntry?.rank ?? "-",
                total: room?.rankings.length || room?.playerCount || "-",
                score: formatNumber(myRankingEntry?.score ?? player.score),
                unit: isCryptoHack ? t.common.crypto : t.common.pts,
              })}
            </p>
          )}
          {room && room.rankings.length > 0 && (
            <div className="space-y-1.5 text-left">
              <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t.student.leaderboardTitle}
              </p>
              {room.rankings.slice(0, 5).map((entry) => (
                <div
                  key={entry.playerId}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-bold ${
                    Boolean(player) && entry.playerId === myPublicPlayerId
                      ? "bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100"
                      : "bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <span>
                    #{entry.rank} · {entry.nickname}
                  </span>
                  <span className="font-mono">
                    {formatNumber(entry.score)}{" "}
                    {isCryptoHack ? t.common.crypto : t.common.pts}
                  </span>
                </div>
              ))}
            </div>
          )}
          <Link
            href="/j"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-primary dark:hover:bg-primary-hover"
          >
            {t.student.joinAnotherRoom}
          </Link>
        </section>
      )}

      <footer className="py-2 text-center text-xs text-content-muted">
        {t.student.footerLabel}
      </footer>

      <ConfirmDialog
        open={leaveConfirmOpen}
        title={exitText.studentConfirmTitle}
        confirmLabel={
          leaving ? exitText.studentLeavingBusy : exitText.studentConfirmAction
        }
        cancelLabel={exitText.studentCancelAction}
        busy={leaving}
        onCancel={() => setLeaveConfirmOpen(false)}
        onConfirm={() => void handleConfirmLeave()}
      >
        <p>{exitText.studentConfirmBody}</p>
        <p className="mt-2 rounded-control bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-950 dark:bg-indigo-950/70 dark:text-indigo-200">
          {exitText.studentConfirmKeepScoreNote}
        </p>
      </ConfirmDialog>
    </main>
  );
}
