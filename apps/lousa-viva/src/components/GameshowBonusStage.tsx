"use client";

import { useEffect, useRef } from "react";
import type { GameshowBonusCard, GameshowState, TeamState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage, type MessagesDictionary } from "@/lib/i18n";

interface GameshowBonusStageProps {
  gameshow: GameshowState;
  teams: TeamState[];
  nextQuestionNumber: number;
  totalQuestions: number;
  theme: "light" | "dark";
  onPickCard: (cardId: string) => void;
  onContinue: () => void;
}

function getCardMeta(
  effect: GameshowBonusCard["effect"],
  boards: MessagesDictionary["boards"],
): {
  badge: string;
  headline: string;
  detail: string;
  accentClass: string;
} {
  switch (effect) {
    case "plus_500":
      return {
        badge: boards.gameshowSuperBonusBadge,
        headline: boards.gameshowPlus500Title,
        detail: boards.gameshowAddedNowDetail,
        accentClass:
          "border-amber-500 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-950/70 dark:text-amber-100",
      };
    case "plus_300":
      return {
        badge: boards.gameshowBonusBadge,
        headline: boards.gameshowPlus300Title,
        detail: boards.gameshowAddedNowDetail,
        accentClass:
          "border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-950/70 dark:text-emerald-100",
      };
    case "double_next":
      return {
        badge: boards.gameshowMultBadge,
        headline: boards.gameshowDoubleTitle,
        detail: boards.gameshowDoubleDetail,
        accentClass:
          "border-purple-500 bg-purple-50 text-purple-950 dark:border-purple-400 dark:bg-purple-950/70 dark:text-purple-100",
      };
    case "zero":
    default:
      return {
        badge: boards.gameshowMissBadge,
        headline: boards.gameshowZeroTitle,
        detail: boards.gameshowZeroDetail,
        accentClass:
          "border-slate-400 bg-slate-100 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100",
      };
  }
}

export function GameshowBonusStage({
  gameshow,
  teams,
  nextQuestionNumber,
  totalQuestions,
  theme,
  onPickCard,
  onContinue,
}: GameshowBonusStageProps) {
  const { t, formatNumber } = useLocale();
  const onContinueRef = useRef(onContinue);
  useEffect(() => {
    onContinueRef.current = onContinue;
  }, [onContinue]);

  const hasPicked = Boolean(gameshow.pickedCardId);

  useEffect(() => {
    if (!hasPicked) return;
    const timer = setTimeout(() => {
      onContinueRef.current();
    }, 2600);
    return () => clearTimeout(timer);
  }, [hasPicked]);

  const bonusTeam =
    teams.find((t) => t.id === gameshow.bonusTeamId) ?? teams[0] ?? null;
  const pickedCard = hasPicked
    ? gameshow.bonusCards.find((c) => c.id === gameshow.pickedCardId) ?? null
    : null;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 sm:gap-6 px-4 py-5 sm:px-8 sm:py-6 min-h-0">
      <div className="text-center space-y-2">
        <span
          className={`gameshow-spotlight inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs sm:text-sm font-black uppercase tracking-wider ${
            theme === "dark"
              ? "border-amber-400/80 bg-amber-950/80 text-amber-200"
              : "border-amber-500 bg-amber-100 text-amber-950"
          }`}
        >
          {t.boards.gameshowSpotlightBadge}
        </span>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight">
          {hasPicked
            ? t.boards.gameshowResultHeading
            : t.boards.gameshowPickHeading}
        </h2>
        {bonusTeam && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm sm:text-base font-semibold">
            <span style={{ color: "var(--arena-muted)" }}>
              {teams.length > 1
                ? t.boards.gameshowTeamTurnLabel
                : t.boards.gameshowClassLabel}
            </span>
            <span
              className="rounded-xl px-3.5 py-1 text-sm font-extrabold text-white shadow-sm"
              style={{ backgroundColor: bonusTeam.color }}
            >
              {formatMessage(t.boards.gameshowTeamScorePill, {
                team: bonusTeam.name,
                score: formatNumber(bonusTeam.score),
              })}
            </span>
          </div>
        )}
      </div>

      <div
        role="group"
        aria-label={t.boards.gameshowCardsAria}
        className="grid w-full max-w-4xl grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5"
      >
        {gameshow.bonusCards.map((card, idx) => {
          const isPicked = gameshow.pickedCardId === card.id;
          const meta = getCardMeta(card.effect, t.boards);

          if (!card.revealed) {
            return (
              <button
                key={card.id}
                type="button"
                disabled={hasPicked}
                onClick={() => onPickCard(card.id)}
                aria-label={formatMessage(t.boards.gameshowPickCardAria, {
                  num: idx + 1,
                })}
                className={`gameshow-card min-h-[150px] sm:min-h-[210px] flex flex-col items-center justify-center gap-3 rounded-2xl border-4 p-5 text-center shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${
                  theme === "dark"
                    ? "border-amber-400 bg-gradient-to-b from-indigo-950 to-slate-900 text-amber-200 hover:border-amber-300"
                    : "border-amber-500 bg-gradient-to-b from-indigo-900 to-indigo-950 text-amber-200 hover:border-amber-300"
                }`}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-400/70 bg-amber-400/15 font-mono text-3xl font-black text-amber-300">
                  ?
                </span>
                <span className="text-lg sm:text-xl font-black tracking-wide text-white">
                  {formatMessage(t.boards.gameshowCardLabel, { num: idx + 1 })}
                </span>
                <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
                  {t.boards.gameshowTapReveal}
                </span>
              </button>
            );
          }

          return (
            <div
              key={card.id}
              aria-live={isPicked ? "polite" : undefined}
              className={`gameshow-card min-h-[150px] sm:min-h-[210px] flex flex-col items-center justify-center gap-2 rounded-2xl border-4 p-5 text-center shadow-md ${meta.accentClass} ${
                isPicked
                  ? "ring-4 ring-amber-400 scale-[1.02]"
                  : "opacity-80"
              }`}
            >
              <span className="rounded-full bg-black/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider dark:bg-white/15">
                {isPicked
                  ? t.boards.gameshowPickedTag
                  : t.boards.gameshowUnpickedTag}{" "}
                · {meta.badge}
              </span>
              <p className="mt-1 text-2xl sm:text-3xl font-black">
                {meta.headline}
              </p>
              <p className="text-xs sm:text-sm font-semibold opacity-90">
                {meta.detail}
              </p>
            </div>
          );
        })}
      </div>

      {hasPicked && pickedCard ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p
            role="status"
            className={`rounded-xl border px-4 py-2 text-sm sm:text-base font-bold ${
              theme === "dark"
                ? "border-indigo-700 bg-indigo-950/70 text-indigo-100"
                : "border-indigo-300 bg-indigo-50 text-indigo-950"
            }`}
          >
            {bonusTeam ? `${bonusTeam.name}: ` : ""}
            {pickedCard.effect === "plus_300"
              ? t.boards.gameshowPlus300Msg
              : pickedCard.effect === "plus_500"
                ? t.boards.gameshowPlus500Msg
                : pickedCard.effect === "double_next"
                  ? t.boards.gameshowDoubleMsg
                  : t.boards.gameshowZeroMsg}
          </p>
          <button
            type="button"
            onClick={onContinue}
            className="min-h-[44px] inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-indigo-600 px-8 py-3 text-base sm:text-lg font-bold text-white shadow hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {formatMessage(t.boards.gameshowContinueBtn, {
              next: nextQuestionNumber,
              total: totalQuestions,
            })}
          </button>
        </div>
      ) : (
        <p style={{ color: "var(--arena-muted)" }} className="text-xs sm:text-sm font-medium">
          {t.boards.gameshowFooterTip}
        </p>
      )}
    </main>
  );
}
