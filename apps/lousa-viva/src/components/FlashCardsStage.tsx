"use client";

import type { CSSProperties } from "react";
import type {
  EditableDeckQuestion,
  FlashCardsState,
} from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface FlashCardsStageProps {
  question: EditableDeckQuestion;
  flashCards: FlashCardsState;
  totalQuestions: number;
  theme: "light" | "dark";
  showImage: boolean;
  onOpenZoom: () => void;
  onImageError: () => void;
  onFlip: () => void;
  onMarkKnown: () => void;
  onMarkReview: () => void;
  onUndo: () => void;
  onFinish: () => void;
}

export function FlashCardsStage({
  question,
  flashCards,
  totalQuestions,
  theme,
  showImage,
  onOpenZoom,
  onImageError,
  onFlip,
  onMarkKnown,
  onMarkReview,
  onUndo,
  onFinish,
}: FlashCardsStageProps) {
  const { t } = useLocale();
  const isDark = theme === "dark";
  const masteredCount = flashCards.masteredQuestionIds.length;
  const progressPercent =
    totalQuestions > 0
      ? Math.min(100, Math.round((masteredCount / totalQuestions) * 100))
      : 0;
  const currentReviewCount = flashCards.reviewCounts[question.id] ?? 0;
  const totalReviews = Object.values(flashCards.reviewCounts).reduce(
    (sum, n) => sum + n,
    0,
  );

  const answerText =
    question.targetAnswer?.trim() ||
    question.targetSentence?.trim() ||
    question.options.find((o) => o.id === question.correctOptionId)?.text ||
    "";

  const showPromptOnFront = !flashCards.invertSides;

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-5 min-h-0"
      data-testid="flashcards-stage"
    >
      {/* Barra de progresso e contagem de revisões */}
      <div className="w-full max-w-4xl space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-extrabold">
          <span
            className={isDark ? "text-slate-100" : "text-slate-900"}
          >
            {formatMessage(t.boards.flashMasteredStatus, {
              mastered: masteredCount,
              total: totalQuestions,
              unit:
                totalQuestions === 1
                  ? t.boards.flashCardSingular
                  : t.boards.flashCardPlural,
              queued: flashCards.queueQuestionIds.length,
            })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {currentReviewCount > 0 && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isDark
                    ? "bg-amber-950/70 text-amber-200 border border-amber-600/50"
                    : "bg-amber-100 text-amber-950 border border-amber-300"
                }`}
              >
                {formatMessage(t.boards.flashInReview, {
                  count: currentReviewCount,
                })}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                isDark
                  ? "bg-slate-800 text-slate-300"
                  : "bg-slate-200 text-slate-800"
              }`}
            >
              {formatMessage(t.boards.flashTotalReviews, {
                count: totalReviews,
              })}
            </span>
          </div>
        </div>

        <progress
          className="collective-progress"
          max={100}
          value={progressPercent}
          aria-label={t.boards.flashProgressAria}
          style={
            {
              "--progress-bar-fill": "#10b981",
            } as CSSProperties
          }
        />
      </div>

      {/* Cartão Central 3D */}
      <div className="flashcard-perspective w-full max-w-4xl">
        <div
          className={`flashcard-inner ${flashCards.isFlipped ? "is-flipped" : ""}`}
        >
          {/* Face Frontal */}
          <div
            role="button"
            tabIndex={0}
            aria-pressed={flashCards.isFlipped}
            aria-label={
              flashCards.isFlipped
                ? t.boards.flashFrontHiddenAria
                : t.boards.flashFrontAria
            }
            onClick={onFlip}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onFlip();
              }
            }}
            className={`flashcard-face min-h-[260px] sm:min-h-[320px] rounded-3xl border-2 p-6 sm:p-8 shadow-lg flex flex-col justify-between gap-4 cursor-pointer ${
              isDark
                ? "border-indigo-400/50 bg-[#162036] text-slate-100"
                : "border-indigo-200 bg-white text-slate-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
                  isDark
                    ? "bg-indigo-950 text-indigo-200"
                    : "bg-indigo-100 text-indigo-900"
                }`}
              >
                {t.boards.flashFrontTag} ·{" "}
                {showPromptOnFront
                  ? t.boards.flashPromptUnit
                  : t.boards.flashAnswerUnit}
              </span>
              {question.bnccCode && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    isDark
                      ? "bg-slate-800 text-slate-300"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {question.bnccCode}
                </span>
              )}
            </div>

            <div className="flex flex-col md:flex-row items-center gap-6 my-auto">
              <p className="flex-1 min-w-0 font-black leading-snug text-2xl sm:text-3xl lg:text-[36px] text-center md:text-left">
                {showPromptOnFront ? question.prompt : answerText}
              </p>

              {showPromptOnFront && showImage && question.imageUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenZoom();
                  }}
                  aria-label={t.boards.flashZoomAria}
                  className="relative flex h-40 md:h-48 w-full md:w-60 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={question.imageUrl}
                    alt={t.boards.flashZoomAlt}
                    onError={onImageError}
                    className="h-full w-full object-contain"
                  />
                </button>
              )}
            </div>

            <p
              className={`text-center text-xs font-semibold ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              {t.boards.flashFlipHint}
            </p>
          </div>

          {/* Face Traseira (Verso) */}
          <div
            role="button"
            tabIndex={0}
            aria-label={t.boards.flashBackAria}
            onClick={onFlip}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onFlip();
              }
            }}
            className={`flashcard-face flashcard-face-back min-h-[260px] sm:min-h-[320px] rounded-3xl border-2 p-6 sm:p-8 shadow-lg flex flex-col justify-between gap-4 cursor-pointer ${
              isDark
                ? "border-emerald-500/70 bg-emerald-950/60 text-emerald-50"
                : "border-emerald-400 bg-emerald-50 text-emerald-950"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
                  isDark
                    ? "bg-emerald-900 text-emerald-200"
                    : "bg-emerald-200 text-emerald-950"
                }`}
              >
                {t.boards.flashBackTag} ·{" "}
                {showPromptOnFront
                  ? t.boards.flashAnswerUnit
                  : t.boards.flashPromptUnit}
              </span>
              <span className="text-xs font-bold opacity-80">
                {t.boards.flashTapBack}
              </span>
            </div>

            <div className="space-y-3 my-auto">
              <p className="font-black leading-snug text-2xl sm:text-3xl lg:text-[34px]">
                {showPromptOnFront ? answerText : question.prompt}
              </p>
              {question.explanation && (
                <p
                  className={`rounded-2xl border px-4 py-3 text-sm sm:text-base font-medium ${
                    isDark
                      ? "border-emerald-700/70 bg-slate-900/60 text-slate-100"
                      : "border-emerald-300 bg-white/85 text-slate-800"
                  }`}
                >
                  {question.explanation}
                </p>
              )}
            </div>

            <p className="text-center text-xs font-semibold opacity-80">
              {t.boards.flashRateBelow}
            </p>
          </div>
        </div>
      </div>

      {/* Controles de Ação */}
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onFlip}
            className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
              isDark
                ? "border-indigo-400/70 bg-indigo-950/70 text-indigo-100 hover:bg-indigo-900/70"
                : "border-indigo-300 bg-indigo-50 text-indigo-950 hover:bg-indigo-100"
            }`}
          >
            {flashCards.isFlipped
              ? t.boards.flashShowFrontBtn
              : t.boards.flashFlipBtn}
          </button>

          <button
            type="button"
            disabled={flashCards.undoStack.length === 0}
            onClick={onUndo}
            className={`min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDark
                ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
            }`}
          >
            {t.boards.flashUndoBtn}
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
            {t.boards.flashFinishBtn}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onMarkReview}
            className={`min-h-[48px] rounded-xl border-2 px-5 py-2.5 text-sm font-extrabold transition cursor-pointer ${
              flashCards.flippedOnceOnCurrent
                ? isDark
                  ? "border-amber-400 bg-amber-900/70 text-amber-100 hover:bg-amber-800/80 shadow-md"
                  : "border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200 shadow-md"
                : isDark
                  ? "border-amber-600/60 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            {t.boards.flashReviewLaterBtn}
          </button>

          <button
            type="button"
            onClick={onMarkKnown}
            className={`min-h-[48px] rounded-xl border-2 px-5 py-2.5 text-sm font-extrabold text-white transition cursor-pointer ${
              flashCards.flippedOnceOnCurrent
                ? "border-emerald-400 bg-emerald-600 hover:bg-emerald-500 shadow-lg ring-2 ring-emerald-400/50"
                : "border-emerald-700 bg-emerald-700 hover:bg-emerald-600"
            }`}
          >
            {t.boards.flashMasteredBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
