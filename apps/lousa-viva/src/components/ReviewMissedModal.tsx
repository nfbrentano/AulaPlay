"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameSessionQuestionStat } from "@lousa-viva/contracts/schemas";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";

interface ReviewMissedModalProps {
  open: boolean;
  missedQuestions: readonly GameSessionQuestionStat[];
  onClose: () => void;
  onCreateReinforcement?: (useAi: boolean) => Promise<void>;
  reinforcementBusy?: "direct" | "ai" | null;
  reinforcementError?: string | null;
}

export function ReviewMissedModal({
  open,
  missedQuestions,
  onClose,
  onCreateReinforcement,
  reinforcementBusy = null,
  reinforcementError = null,
}: ReviewMissedModalProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setCurrentIndex(0);
    }
  }, [open]);

  const stableOnClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useAccessibleDialog(dialogRef, open, stableOnClose);

  const current = missedQuestions[currentIndex];
  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="missed-review-title"
      {...closedByProps}
      className="missed-modal m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="shrink-0 flex items-start sm:items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800">
        <div className="min-w-0">
          <h1 id="missed-review-title" className="text-base sm:text-lg font-bold">
            {formatMessage(t.reviewMissed.title, {
              current: missedQuestions.length > 0 ? currentIndex + 1 : 0,
              total: missedQuestions.length,
            })}
          </h1>
          <p className="hidden sm:block text-xs text-slate-600 dark:text-slate-400">
            {t.reviewMissed.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          {t.common.close}
        </button>
      </div>

      <div className="flex-1 min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        {reinforcementError && (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            {reinforcementError}
          </div>
        )}

        {current && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950 dark:bg-amber-950 dark:text-amber-200">
                {formatMessage(t.reviewMissed.accuracyBadge, {
                  percent: current.accuracyPercent,
                })}
              </span>
              {current.bnccCode && (
                <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                  {formatMessage(t.reviewMissed.bnccPrefix, {
                    code: current.bnccCode,
                  })}
                </span>
              )}
            </div>

            <p className="text-lg sm:text-xl font-bold leading-snug text-slate-900 dark:text-slate-100">
              {current.prompt}
            </p>

            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              <p className="text-sm font-extrabold">
                {formatMessage(t.reviewMissed.correctAnswerTitle, {
                  option: current.correctOptionId,
                })}
              </p>
              <p className="mt-1 text-sm">
                {current.explanation ?? t.reviewMissed.fallbackExplanation}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-slate-200 px-4 py-3 sm:px-6 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={currentIndex <= 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {t.common.previous}
          </button>
          <button
            type="button"
            disabled={currentIndex >= missedQuestions.length - 1}
            onClick={() =>
              setCurrentIndex((i) =>
                Math.min(missedQuestions.length - 1, i + 1),
              )
            }
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            {t.common.next}
          </button>
        </div>

        {onCreateReinforcement && missedQuestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reinforcementBusy !== null}
              onClick={() => void onCreateReinforcement(false)}
              className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              {reinforcementBusy === "direct"
                ? t.reviewMissed.buildingQuiz
                : t.reviewMissed.createReinforcement}
            </button>
            <button
              type="button"
              disabled={reinforcementBusy !== null}
              onClick={() => void onCreateReinforcement(true)}
              className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              {reinforcementBusy === "ai"
                ? t.reviewMissed.generatingAi
                : t.reviewMissed.aiVariations}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
