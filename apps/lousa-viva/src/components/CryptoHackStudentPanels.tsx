"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CryptoHackPlayerFeedback,
  GameSessionPlayerRanking,
} from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import {
  computeCryptoReward,
  createMiniChallengePuzzle,
  type CryptoMiniChallengePuzzle,
  type CryptoTerminalOption,
} from "@/lib/crypto-hack";
import { formatMessage } from "@/lib/i18n";
import {
  lookupLiveRoomTargetPlayerOptions,
  submitCryptoHackRequest,
} from "@/lib/live-room-firestore";

interface CryptoHackTerminalStageProps {
  pin: string;
  playerId: string;
  playerNickname: string;
  currentScore: number;
  questionKey: string;
  terminals: CryptoTerminalOption[];
  opponents: GameSessionPlayerRanking[];
  onDone: () => void;
}

type TerminalPhase =
  | "PICK_TERMINAL"
  | "MINI_CHALLENGE"
  | "HACK_PICK_TARGET"
  | "HACK_GUESS_PASSWORD"
  | "RESOLVED";

export function CryptoHackTerminalStage({
  pin,
  playerId,
  playerNickname,
  currentScore,
  questionKey,
  terminals,
  opponents,
  onDone,
}: CryptoHackTerminalStageProps) {
  const { t, formatNumber } = useLocale();
  const [phase, setPhase] = useState<TerminalPhase>("PICK_TERMINAL");
  const [chosenTerminal, setChosenTerminal] =
    useState<CryptoTerminalOption | null>(null);
  const [resultTitle, setResultTitle] = useState("");
  const [resultSubtitle, setResultSubtitle] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Mini-challenge 5s state
  const [puzzle, setPuzzle] = useState<CryptoMiniChallengePuzzle | null>(null);
  const [miniMatchedCount, setMiniMatchedCount] = useState(0);
  const [miniTimeLeftMs, setMiniTimeLeftMs] = useState(5000);
  const miniSubmittedRef = useRef(false);

  // Hack state
  const [loadingTarget, setLoadingTarget] = useState(false);
  const [targetInfo, setTargetInfo] = useState<{
    playerId: string;
    nickname: string;
    passwordOptions: string[];
  } | null>(null);
  const [hackTimeLeftSec, setHackTimeLeftSec] = useState(10);
  const hackSubmittedRef = useRef(false);

  // Mini-challenge 5s timer
  useEffect(() => {
    if (phase !== "MINI_CHALLENGE" || !chosenTerminal) return;
    const deadline = Date.now() + 5000;
    const timer = setInterval(() => {
      const rem = Math.max(0, deadline - Date.now());
      setMiniTimeLeftMs(rem);
      if (rem <= 0 && !miniSubmittedRef.current) {
        clearInterval(timer);
        miniSubmittedRef.current = true;
        const { deltaPoints } = computeCryptoReward({
          rewardType: "mini_bonus",
          currentScore,
          miniChallengeSuccess: false,
        });
        setResultTitle(
          formatMessage(t.cryptoHack.miniTimeoutTitle, {
            amount: deltaPoints,
          }),
        );
        setResultSubtitle(t.cryptoHack.miniTimeoutSubtitle);
        setPhase("RESOLVED");
        void submitCryptoHackRequest({
          pin,
          requestId: `${playerId}_${questionKey}_t${chosenTerminal.index}`.slice(
            0,
            80,
          ),
          attackerId: playerId,
          attackerNickname: playerNickname,
          kind: "terminal_reward",
          terminalIndex: chosenTerminal.index,
          rewardType: "mini_bonus",
          deltaPoints,
        }).catch(() => {});
      }
    }, 100);
    return () => clearInterval(timer);
  }, [
    chosenTerminal,
    currentScore,
    phase,
    pin,
    playerId,
    playerNickname,
    questionKey,
    t.cryptoHack.miniTimeoutSubtitle,
    t.cryptoHack.miniTimeoutTitle,
  ]);

  // Hack 10s guess countdown
  useEffect(() => {
    if (phase !== "HACK_GUESS_PASSWORD") return;
    const deadline = Date.now() + 10000;
    const timer = setInterval(() => {
      const rem = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setHackTimeLeftSec(rem);
      if (rem <= 0 && !hackSubmittedRef.current) {
        clearInterval(timer);
        hackSubmittedRef.current = true;
        setResultTitle(t.cryptoHack.hackTimeoutTitle);
        setResultSubtitle(t.cryptoHack.hackTimeoutSubtitle);
        setPhase("RESOLVED");
      }
    }, 200);
    return () => clearInterval(timer);
  }, [phase, t.cryptoHack.hackTimeoutSubtitle, t.cryptoHack.hackTimeoutTitle]);

  async function handleSelectTerminal(terminal: CryptoTerminalOption) {
    if (phase !== "PICK_TERMINAL" || submittingRequest) return;
    setChosenTerminal(terminal);

    if (terminal.rewardType === "mini_bonus") {
      miniSubmittedRef.current = false;
      setPuzzle(createMiniChallengePuzzle());
      setMiniMatchedCount(0);
      setMiniTimeLeftMs(5000);
      setPhase("MINI_CHALLENGE");
      return;
    }

    if (terminal.rewardType === "hack") {
      if (opponents.length === 0) {
        // Fallback if no other players remain active
        await submitRewardTerminal(terminal, "flat_25");
        return;
      }
      hackSubmittedRef.current = false;
      setPhase("HACK_PICK_TARGET");
      return;
    }

    await submitRewardTerminal(terminal, terminal.rewardType);
  }

  async function submitRewardTerminal(
    terminal: CryptoTerminalOption,
    rewardType: Exclude<CryptoTerminalOption["rewardType"], "hack">,
  ) {
    setSubmittingRequest(true);
    const reward = computeCryptoReward({
      rewardType,
      currentScore,
    });

    const labelMap: Record<typeof rewardType, [string, string]> = {
      flat_25: [
        formatMessage(t.cryptoHack.rewardFlatTitle, {
          amount: reward.deltaPoints,
        }),
        t.cryptoHack.rewardFlatSubtitle,
      ],
      plus_50_pct: [
        formatMessage(t.cryptoHack.rewardPctTitle, {
          amount: reward.deltaPoints,
        }),
        t.cryptoHack.rewardPctSubtitle,
      ],
      double: [
        formatMessage(t.cryptoHack.rewardDoubleTitle, {
          amount: reward.deltaPoints,
        }),
        currentScore === 0
          ? t.cryptoHack.rewardDoubleSubtitleZero
          : t.cryptoHack.rewardDoubleSubtitleMore,
      ],
      shield: [
        t.cryptoHack.rewardShieldTitle,
        t.cryptoHack.rewardShieldSubtitle,
      ],
      mini_bonus: [
        formatMessage(t.cryptoHack.rewardMiniTitle, {
          amount: reward.deltaPoints,
        }),
        t.cryptoHack.rewardMiniSubtitle,
      ],
    };

    const [title, subtitle] = labelMap[rewardType];
    setResultTitle(title);
    setResultSubtitle(subtitle);
    setPhase("RESOLVED");

    try {
      await submitCryptoHackRequest({
        pin,
        requestId: `${playerId}_${questionKey}_t${terminal.index}`.slice(
          0,
          80,
        ),
        attackerId: playerId,
        attackerNickname: playerNickname,
        kind: "terminal_reward",
        terminalIndex: terminal.index,
        rewardType,
        deltaPoints: reward.deltaPoints,
      });
    } catch {
      // Request errors are ignored so student never gets soft-locked
    } finally {
      setSubmittingRequest(false);
    }
  }

  function handleMiniNumberClick(num: number) {
    if (
      phase !== "MINI_CHALLENGE" ||
      !puzzle ||
      !chosenTerminal ||
      miniSubmittedRef.current
    ) {
      return;
    }
    const expected = puzzle.targetsAscending[miniMatchedCount];
    if (num !== expected) {
      setMiniMatchedCount(0);
      return;
    }
    const nextCount = miniMatchedCount + 1;
    setMiniMatchedCount(nextCount);
    if (nextCount >= puzzle.targetsAscending.length) {
      miniSubmittedRef.current = true;
      const { deltaPoints } = computeCryptoReward({
        rewardType: "mini_bonus",
        currentScore,
        miniChallengeSuccess: true,
      });
      setResultTitle(
        formatMessage(t.cryptoHack.miniWinTitle, { amount: deltaPoints }),
      );
      setResultSubtitle(t.cryptoHack.miniWinSubtitle);
      setPhase("RESOLVED");
      void submitCryptoHackRequest({
        pin,
        requestId: `${playerId}_${questionKey}_t${chosenTerminal.index}`.slice(
          0,
          80,
        ),
        attackerId: playerId,
        attackerNickname: playerNickname,
        kind: "terminal_reward",
        terminalIndex: chosenTerminal.index,
        rewardType: "mini_bonus",
        deltaPoints,
      }).catch(() => {});
    }
  }

  async function handleChooseTarget(target: GameSessionPlayerRanking) {
    if (loadingTarget || !chosenTerminal) return;
    setLoadingTarget(true);
    try {
      const info = await lookupLiveRoomTargetPlayerOptions({
        pin,
        targetPlayerId: target.playerId,
      });
      if (!info || info.passwordOptions.length === 0) {
        await submitRewardTerminal(chosenTerminal, "flat_25");
        return;
      }
      setTargetInfo({
        playerId: info.playerId,
        nickname: info.nickname,
        passwordOptions: info.passwordOptions,
      });
      setHackTimeLeftSec(10);
      setPhase("HACK_GUESS_PASSWORD");
    } finally {
      setLoadingTarget(false);
    }
  }

  async function handleGuessPassword(guessedPassword: string) {
    if (
      !chosenTerminal ||
      !targetInfo ||
      hackSubmittedRef.current ||
      submittingRequest
    ) {
      return;
    }
    hackSubmittedRef.current = true;
    setSubmittingRequest(true);
    setResultTitle(
      formatMessage(t.cryptoHack.hackSentTitle, { name: targetInfo.nickname }),
    );
    setResultSubtitle(t.cryptoHack.hackSentSubtitle);
    setPhase("RESOLVED");

    try {
      await submitCryptoHackRequest({
        pin,
        requestId: `${playerId}_${questionKey}_t${chosenTerminal.index}`.slice(
          0,
          80,
        ),
        attackerId: playerId,
        attackerNickname: playerNickname,
        kind: "hack_attempt",
        terminalIndex: chosenTerminal.index,
        rewardType: "hack",
        targetId: targetInfo.playerId,
        guessedPassword,
      });
    } catch {
      // Never block student progression
    } finally {
      setSubmittingRequest(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border-2 border-emerald-400 bg-white p-5 shadow-md dark:border-emerald-700 dark:bg-[#162036]">
      {phase === "PICK_TERMINAL" && (
        <>
          <div className="text-center">
            <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              {t.cryptoHack.terminalUnlockedBadge}
            </span>
            <h2 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t.cryptoHack.pickTerminalTitle}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.cryptoHack.pickTerminalSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {terminals.map((term, idx) => (
              <button
                key={term.index}
                type="button"
                onClick={() => void handleSelectTerminal(term)}
                className="flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-3 text-center shadow-xs transition hover:scale-[1.02] hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 font-mono text-lg font-black text-white">
                  ?
                </span>
                <span className="text-xs font-extrabold text-emerald-950 dark:text-emerald-100">
                  {formatMessage(t.cryptoHack.terminalLabel, { num: idx + 1 })}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "MINI_CHALLENGE" && puzzle && (
        <div className="space-y-3 text-center">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-emerald-700 dark:text-emerald-300">
              {t.cryptoHack.miniChallengeBadge}
            </span>
            <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-amber-950 dark:bg-amber-950 dark:text-amber-200">
              {(miniTimeLeftMs / 1000).toFixed(1)}s
            </span>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.cryptoHack.miniChallengePrompt}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {puzzle.shuffledButtons.map((num) => {
              const targetIdx = puzzle.targetsAscending.indexOf(num);
              const isSolved = targetIdx < miniMatchedCount;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={isSolved}
                  onClick={() => handleMiniNumberClick(num)}
                  className={`min-h-[56px] rounded-xl border-2 font-mono text-xl font-black transition ${
                    isSolved
                      ? "border-emerald-500 bg-emerald-500 text-white opacity-70"
                      : "border-indigo-400 bg-indigo-50 text-indigo-950 hover:bg-indigo-100 dark:border-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-100"
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {phase === "HACK_PICK_TARGET" && (
        <div className="space-y-3">
          <div className="text-center">
            <span className="inline-block rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-900 dark:bg-rose-950 dark:text-rose-200">
              {t.cryptoHack.hackActivatedBadge}
            </span>
            <h2 className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-slate-100">
              {t.cryptoHack.pickTargetTitle}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.cryptoHack.pickTargetSubtitle}
            </p>
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {opponents.slice(0, 12).map((opp) => (
              <button
                key={opp.playerId}
                type="button"
                disabled={loadingTarget}
                onClick={() => void handleChooseTarget(opp)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2 text-left hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:hover:bg-rose-900/40"
              >
                <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  #{opp.rank} · {opp.nickname}
                </span>
                <span className="shrink-0 font-mono text-xs font-black text-rose-700 dark:text-rose-300">
                  {formatNumber(opp.score)} {t.common.crypto}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "HACK_GUESS_PASSWORD" && targetInfo && (
        <div className="space-y-3 text-center">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-rose-700 dark:text-rose-300">
              {formatMessage(t.cryptoHack.guessVaultTitle, {
                name: targetInfo.nickname,
              })}
            </span>
            <span className="rounded bg-rose-600 px-2 py-0.5 font-mono text-white">
              {hackTimeLeftSec}s
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {t.cryptoHack.guessVaultPrompt}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {targetInfo.passwordOptions.map((code) => (
              <button
                key={code}
                type="button"
                disabled={submittingRequest}
                onClick={() => void handleGuessPassword(code)}
                className="min-h-[52px] rounded-xl border-2 border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-black text-slate-900 hover:border-rose-500 hover:bg-rose-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              >
                {code}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "RESOLVED" && (
        <div className="space-y-3 text-center">
          <h2 className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
            {resultTitle}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {resultSubtitle}
          </p>
          <button
            type="button"
            onClick={onDone}
            className="min-h-[46px] w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-500"
          >
            {t.common.nextQuestion}
          </button>
        </div>
      )}
    </div>
  );
}

export function CryptoHackFeedbackBanner({
  feedback,
  onDismiss,
}: {
  feedback: CryptoHackPlayerFeedback | null | undefined;
  onDismiss: () => void;
}) {
  const { t } = useLocale();
  if (!feedback) return null;

  let toneClass =
    "border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-100";
  let text = "";

  switch (feedback.outcome) {
    case "hack_success":
      toneClass =
        "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100";
      text = formatMessage(t.cryptoHack.bannerHackSuccess, {
        name: feedback.peerNickname ?? t.cryptoHack.peerFallback,
        amount: Math.abs(feedback.deltaCrypto),
      });
      break;
    case "hack_blocked":
      toneClass =
        "border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-100";
      text = formatMessage(t.cryptoHack.bannerHackBlocked, {
        name: feedback.peerNickname ?? t.cryptoHack.peerFallbackDefinite,
      });
      break;
    case "hack_wrong_password":
      toneClass =
        "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";
      text = formatMessage(t.cryptoHack.bannerHackWrong, {
        name: feedback.peerNickname ?? t.cryptoHack.peerFallbackShort,
      });
      break;
    case "stolen":
      toneClass =
        "border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/80 dark:text-rose-100";
      text = formatMessage(t.cryptoHack.bannerStolen, {
        name: feedback.peerNickname ?? t.cryptoHack.peerFallback,
        amount: Math.abs(feedback.deltaCrypto),
      });
      break;
    case "shield_defended":
      toneClass =
        "border-sky-400 bg-sky-50 text-sky-950 dark:border-sky-600 dark:bg-sky-950/70 dark:text-sky-100";
      text = formatMessage(t.cryptoHack.bannerShieldDefended, {
        name: feedback.peerNickname ?? t.cryptoHack.peerFallback,
      });
      break;
    case "shield_activated":
      toneClass =
        "border-sky-400 bg-sky-50 text-sky-950 dark:border-sky-600 dark:bg-sky-950/70 dark:text-sky-100";
      text = t.cryptoHack.bannerShieldActivated;
      break;
    case "credited":
      toneClass =
        "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100";
      text = formatMessage(t.cryptoHack.bannerCredited, {
        amount: Math.abs(feedback.deltaCrypto),
      });
      break;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-xs ${toneClass}`}
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded px-2 py-0.5 text-[11px] font-extrabold opacity-80 hover:opacity-100"
      >
        {t.common.ok}
      </button>
    </div>
  );
}
