"use client";

import type {
  EditableDeckQuestion,
  SpeakingCardsState,
  TeamState,
} from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface SpeakingCardsStageProps {
  question: EditableDeckQuestion;
  speaking: SpeakingCardsState;
  teams: TeamState[];
  activeTeamId: string;
  timeLeftSeconds: number;
  theme: "light" | "dark";
  showImage: boolean;
  onOpenZoom: () => void;
  onImageError: () => void;
  onToggleHint: () => void;
  onReturnCard: () => void;
  onShuffleRemaining: () => void;
  onMarkResult: (outcome: "correct" | "pass" | "done") => void;
  onFinish: () => void;
}

export function SpeakingCardsStage({
  question,
  speaking,
  teams,
  activeTeamId,
  timeLeftSeconds,
  theme,
  showImage,
  onOpenZoom,
  onImageError,
  onToggleHint,
  onReturnCard,
  onShuffleRemaining,
  onMarkResult,
  onFinish,
}: SpeakingCardsStageProps) {
  const { t } = useLocale();
  const isDark = theme === "dark";
  const remainingCount = Math.max(
    0,
    speaking.deckOrder.length - speaking.currentIndex,
  );
  const totalCount = speaking.deckOrder.length;
  const activeTeam = teams.find((t) => t.id === activeTeamId) ?? teams[0];
  const isTeamsMode = teams.length > 1;

  const sampleAnswerText =
    question.targetAnswer?.trim() ||
    question.options.find((o) => o.id === question.correctOptionId)?.text ||
    "";

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-5 min-h-0"
      data-testid="speaking-cards-stage"
    >
      {/* Status do Monte e Timer Opcional */}
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-xs ${
              isDark
                ? "border-indigo-500/60 bg-indigo-950/70 text-indigo-200"
                : "border-indigo-300 bg-indigo-50 text-indigo-950"
            }`}
          >
            {formatMessage(t.boards.speakingDeckStatus, {
              remaining: remainingCount,
              cardWord:
                remainingCount === 1
                  ? t.boards.speakingCardLeftSingular
                  : t.boards.speakingCardLeftPlural,
              done: speaking.spokenQuestionIds.length,
              total: totalCount,
            })}
          </span>
          {question.bnccCode && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                isDark
                  ? "bg-emerald-950/70 text-emerald-200 border border-emerald-700/60"
                  : "bg-emerald-50 text-emerald-900 border border-emerald-300"
              }`}
            >
              {question.bnccCode}
            </span>
          )}
        </div>

        {speaking.useTimer && (
          <span
            role={speaking.timerExpired ? "status" : undefined}
            className={`rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-extrabold ${
              speaking.timerExpired
                ? "bg-amber-500 text-slate-950"
                : timeLeftSeconds <= 5
                  ? "bg-danger text-on-danger"
                  : isDark
                    ? "bg-slate-800 text-slate-100 border border-slate-700"
                    : "bg-white text-slate-900 border border-slate-300"
            }`}
          >
            {speaking.timerExpired
              ? t.boards.speakingTimerExpired
              : formatMessage(t.boards.speakingTimerPrefix, {
                  seconds: timeLeftSeconds,
                })}
          </span>
        )}
      </div>

      {/* Carta Ativa com Efeito Visual de Baralho Empilhado */}
      <div className="relative w-full max-w-4xl">
        {remainingCount > 1 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-3 -bottom-2.5 h-6 rounded-2xl border ${
              isDark
                ? "border-slate-700 bg-slate-800/80"
                : "border-slate-300 bg-slate-100"
            }`}
          />
        )}
        {remainingCount > 2 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-6 -bottom-4 h-6 rounded-2xl border ${
              isDark
                ? "border-slate-800 bg-slate-900/80"
                : "border-slate-200 bg-slate-200/70"
            }`}
          />
        )}

        <article
          className={`arena-motion relative flex min-h-[240px] sm:min-h-[300px] flex-col justify-between gap-5 rounded-3xl border-2 p-6 sm:p-8 shadow-lg transition ${
            isDark
              ? "border-indigo-400/50 bg-arena-surface text-slate-100"
              : "border-indigo-200 bg-white text-slate-900"
          }`}
        >
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-6">
            <div className="flex-1 min-w-0">
              <p
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  isDark ? "text-indigo-300" : "text-indigo-700"
                }`}
              >
                {formatMessage(t.boards.speakingCardNum, {
                  num: speaking.dealtCount + 1,
                })}
              </p>
              <h2 className="mt-2 font-black leading-snug text-2xl sm:text-3xl lg:text-4xl xl:text-[42px]">
                {question.prompt}
              </h2>
            </div>

            {showImage && question.imageUrl && (
              <button
                type="button"
                onClick={onOpenZoom}
                aria-label={t.boards.speakingZoomAria}
                className="group relative flex h-44 md:h-52 w-full md:w-64 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={question.imageUrl}
                  alt={t.boards.speakingZoomAlt}
                  onError={onImageError}
                  className="h-full w-full object-contain transition group-hover:scale-[1.02]"
                />
                <span className="absolute right-2 bottom-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-xs font-bold text-white">
                  {t.arena.zoomBadge}
                </span>
              </button>
            )}
          </div>

          {/* Verso / Exemplo / Dica */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-700/80">
            <button
              type="button"
              onClick={onToggleHint}
              aria-expanded={speaking.cardFlipped}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition cursor-pointer ${
                speaking.cardFlipped
                  ? isDark
                    ? "border-amber-400 bg-amber-950/60 text-amber-200"
                    : "border-amber-400 bg-amber-50 text-amber-950"
                  : isDark
                    ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              {speaking.cardFlipped
                ? t.boards.speakingHideExample
                : t.boards.speakingShowExample}
            </button>

            {speaking.cardFlipped && (
              <div
                className={`mt-3 rounded-2xl border px-4 py-3.5 ${
                  isDark
                    ? "border-amber-500/60 bg-amber-950/40 text-amber-100"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                {sampleAnswerText && (
                  <p className="text-sm sm:text-base font-extrabold">
                    {formatMessage(t.boards.speakingSampleAnswer, {
                      text: sampleAnswerText,
                    })}
                  </p>
                )}
                {question.explanation && (
                  <p className="mt-1 text-xs sm:text-sm font-medium opacity-95">
                    {question.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        </article>
      </div>

      {/* Controles da Carta */}
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={remainingCount <= 1}
            onClick={onReturnCard}
            className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDark
                ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
            }`}
          >
            {t.boards.speakingReturnDeck}
          </button>

          <button
            type="button"
            disabled={remainingCount <= 1}
            onClick={onShuffleRemaining}
            className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDark
                ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
            }`}
          >
            {t.boards.speakingShuffleRemaining}
          </button>

          <button
            type="button"
            onClick={onFinish}
            className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
              isDark
                ? "border-rose-600/70 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60"
                : "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100"
            }`}
          >
            {t.boards.speakingFinishActivity}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isTeamsMode ? (
            <>
              <button
                type="button"
                onClick={() => onMarkResult("pass")}
                className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                  isDark
                    ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                }`}
              >
                {t.boards.speakingPassBtn}
              </button>
              <button
                type="button"
                onClick={() => onMarkResult("correct")}
                style={
                  activeTeam
                    ? { backgroundColor: activeTeam.color }
                    : undefined
                }
                className="min-h-[48px] rounded-xl bg-success px-5 py-2.5 text-sm font-extrabold text-on-success shadow hover:opacity-95 cursor-pointer"
              >
                {formatMessage(t.boards.speakingHitBtn, {
                  team: activeTeam?.name ?? t.boards.speakingTeamFallback,
                })}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onMarkResult("done")}
              className="min-h-[48px] rounded-xl bg-success px-6 py-2.5 text-sm font-extrabold text-on-success shadow hover:bg-success-hover cursor-pointer"
            >
              {remainingCount <= 1
                ? t.boards.speakingLastDoneBtn
                : t.boards.speakingNextDoneBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
