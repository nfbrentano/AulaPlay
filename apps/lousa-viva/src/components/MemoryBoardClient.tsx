"use client";

import { useEffect, useRef } from "react";
import type { MemoryBoardState, MemoryCard } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface MemoryBoardClientProps {
  board: MemoryBoardState;
  teams: Array<{
    id: string;
    name: string;
    color: string;
    score: number;
    correctCount: number;
  }>;
  phase: string;
  theme?: "light" | "dark";
  onFlip: (cardId: string) => void;
  onHideCards: () => void;
}

function CardFace({
  card,
  isDark,
  onClick,
  disabled,
}: {
  card: MemoryCard;
  isDark: boolean;
  onClick: () => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const isRevealed = card.isFlipped || card.isMatched;
  const isInteractable = !isRevealed && !disabled;
  const faceLabel =
    card.face === "question"
      ? t.boards.memoryQuestionLabel
      : t.boards.memoryAnswerLabel;

  return (
    <button
      type="button"
      title={isRevealed ? card.text : t.boards.memoryFlipTitle}
      aria-label={
        card.isMatched
          ? `${t.boards.memoryMatchedTag} — ${faceLabel}: ${card.text}`
          : isRevealed
            ? `${faceLabel}: ${card.text}`
            : t.boards.memoryFaceDownAria
      }
      aria-pressed={isRevealed}
      aria-disabled={!isInteractable}
      onClick={() => {
        if (isInteractable) {
          onClick();
        }
      }}
      className={`memory-card-perspective group relative min-h-[92px] sm:min-h-[112px] h-full w-full rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
        isInteractable ? "cursor-pointer" : "cursor-default"
      } ${!isInteractable && !isRevealed ? "opacity-75" : ""}`}
    >
      <span
        className={`memory-card-inner${
          isRevealed ? " memory-card-flipped" : ""
        }${card.isMatched ? " memory-card-matched" : ""}`}
      >
        {/* Back of card (face-down) */}
        <span
          className={`memory-card-face memory-card-back flex flex-col items-center justify-center rounded-xl border-2 p-2 shadow-sm transition-colors ${
            isDark
              ? `border-slate-700 bg-slate-800 text-slate-100 ${
                  isInteractable ? "group-hover:border-indigo-400 group-hover:bg-slate-700/80" : ""
                }`
              : `border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                  isInteractable
                    ? "group-hover:border-indigo-400 group-hover:bg-indigo-50 dark:group-hover:border-indigo-500"
                    : ""
                }`
          }`}
          aria-hidden={isRevealed}
        >
          <span className="text-2xl select-none">🃏</span>
          <span
            className={`mt-1 text-[10px] font-bold uppercase tracking-wider ${
              isDark ? "text-slate-400" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {t.boards.memoryFlipTag}
          </span>
        </span>

        {/* Front of card (face-up: question or answer) */}
        <span
          aria-hidden={!isRevealed}
          className={`memory-card-face memory-card-front flex flex-col items-center justify-center gap-1 rounded-xl border-2 p-2.5 text-xs sm:text-sm font-semibold shadow-sm ${
            card.isMatched
              ? isDark
                ? "border-emerald-500 bg-emerald-950/80 text-emerald-100"
                : "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/80 dark:text-emerald-100"
              : card.face === "question"
                ? isDark
                  ? "border-indigo-400 bg-indigo-950/85 text-indigo-100"
                  : "border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/85 dark:text-indigo-100"
                : isDark
                  ? "border-amber-400 bg-amber-950/85 text-amber-100"
                  : "border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-950/85 dark:text-amber-100"
          }`}
        >
          {card.isMatched ? (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                isDark
                  ? "bg-emerald-400/20 text-emerald-200"
                  : "bg-emerald-700/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
              }`}
            >
              {t.boards.memoryMatchedTag}
            </span>
          ) : (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                isDark ? "bg-white/10" : "bg-black/10 dark:bg-white/10"
              }`}
            >
              {faceLabel}
            </span>
          )}
          <span className="line-clamp-3 leading-snug break-words">
            {card.text}
          </span>
        </span>
      </span>
    </button>
  );
}

export function MemoryBoardClient({
  board,
  teams,
  phase,
  theme = "light",
  onFlip,
  onHideCards,
}: MemoryBoardClientProps) {
  const { t, formatNumber } = useLocale();
  const isDark = theme === "dark";
  const onHideCardsRef = useRef(onHideCards);
  useEffect(() => {
    onHideCardsRef.current = onHideCards;
  }, [onHideCards]);

  // Schedule MEMORY_HIDE_CARDS after 1500ms when hidePending is true
  useEffect(() => {
    if (!board.hidePending) return;
    const timer = setTimeout(() => {
      onHideCardsRef.current();
    }, 1500);
    return () => clearTimeout(timer);
  }, [board.hidePending]);

  const isFinished = phase === "FINISHED";
  const isBlocked = board.hidePending || isFinished;
  const matchedCount = board.matchedPairIds.length;
  const totalPairs = board.cards.length / 2;

  const activeTeam =
    teams.length > 0 ? teams[board.currentTeamIndex % teams.length] : null;

  const gridClass =
    board.cards.length <= 8
      ? "grid-cols-2 sm:grid-cols-4"
      : board.cards.length <= 12
        ? "grid-cols-3 sm:grid-cols-4"
        : "grid-cols-4";

  return (
    <div className="flex w-full flex-1 flex-col gap-3 min-h-0">
      {/* Status bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2 ${
          isDark
            ? "border-slate-800 bg-slate-900/90"
            : "border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-900/90"
        }`}
      >
        <span
          className={`text-sm font-semibold ${
            isDark ? "text-slate-100" : "text-slate-800 dark:text-slate-100"
          }`}
        >
          {t.boards.memoryFoundLabel}{" "}
          <span
            className={`font-mono font-extrabold ${
              isDark ? "text-indigo-300" : "text-indigo-700 dark:text-indigo-300"
            }`}
          >
            {matchedCount}/{totalPairs}
          </span>
        </span>
        {activeTeam && !isFinished && (
          <span
            className="rounded-lg px-3 py-1 text-xs font-bold text-white shadow-sm"
            style={{ backgroundColor: activeTeam.color }}
          >
            {teams.length > 1
              ? formatMessage(t.boards.memoryTurnOf, {
                  team: activeTeam.name,
                })
              : formatMessage(t.boards.memoryCollectiveMode, {
                  team: activeTeam.name,
                })}
          </span>
        )}
        {board.hidePending && (
          <span
            role="status"
            className={`text-xs font-bold ${
              isDark ? "text-amber-300" : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {t.boards.memoryNotMatch}
          </span>
        )}
      </div>

      {/* Team scores */}
      {teams.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {teams.map((team, idx) => (
            <div
              key={team.id}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-white ${
                idx === board.currentTeamIndex % teams.length && !isFinished
                  ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-950"
                  : "opacity-85"
              }`}
              style={{ backgroundColor: team.color }}
            >
              <span>{team.name}</span>
              <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono">
                {team.correctCount}{" "}
                {team.correctCount === 1
                  ? t.boards.memoryPairSingular
                  : t.boards.memoryPairPlural}{" "}
                · {formatNumber(team.score)} {t.common.pts}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Board grid */}
      <div className={`grid flex-1 auto-rows-fr gap-2 sm:gap-3 ${gridClass}`}>
        {board.cards.map((card) => (
          <CardFace
            key={card.id}
            card={card}
            isDark={isDark}
            disabled={isBlocked}
            onClick={() => onFlip(card.id)}
          />
        ))}
      </div>

      {isFinished && (
        <div
          className={`mt-2 rounded-xl border px-4 py-3 text-center ${
            isDark
              ? "border-emerald-800 bg-emerald-950/50"
              : "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50"
          }`}
        >
          <p
            className={`text-base font-bold ${
              isDark
                ? "text-emerald-200"
                : "text-emerald-800 dark:text-emerald-200"
            }`}
          >
            {t.boards.memoryAllMatched}
          </p>
        </div>
      )}
    </div>
  );
}
