"use client";

import { useEffect, useState } from "react";
import type { GameSessionQuestionStat } from "@lousa-viva/contracts/schemas";
import { useLocale } from "@/components/LocaleProvider";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  Dialog,
  GameButton,
} from "@/components/ui";
import { formatMessage } from "@/lib/i18n";

interface ReviewMissedModalProps {
  open: boolean;
  missedQuestions: readonly GameSessionQuestionStat[];
  onClose: () => void;
  onCreateReinforcement?: (useAi: boolean) => Promise<void>;
  reinforcementBusy?: "direct" | "ai" | null;
  reinforcementError?: string | null;
  /** Offered when the AI could not expand a single missed question. */
  onPlayOriginalOnly?: () => void;
}

export function ReviewMissedModal({
  open,
  missedQuestions,
  onClose,
  onCreateReinforcement,
  reinforcementBusy = null,
  reinforcementError = null,
  onPlayOriginalOnly,
}: ReviewMissedModalProps) {
  const { t } = useLocale();
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setCurrentIndex(0);
    }
  }, [open]);

  const current = missedQuestions[currentIndex];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={formatMessage(t.reviewMissed.title, {
        current: missedQuestions.length > 0 ? currentIndex + 1 : 0,
        total: missedQuestions.length,
      })}
      subtitle={t.reviewMissed.subtitle}
      size="lg"
      footerLayout="custom"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <GameButton
              variant="secondary"
              size="sm"
              disabled={currentIndex <= 0}
              leftIcon={<ArrowLeftIcon />}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            >
              {t.common.previous}
            </GameButton>
            <GameButton
              variant="primary"
              size="sm"
              disabled={currentIndex >= missedQuestions.length - 1}
              rightIcon={<ArrowRightIcon />}
              onClick={() =>
                setCurrentIndex((i) =>
                  Math.min(missedQuestions.length - 1, i + 1),
                )
              }
            >
              {t.common.next}
            </GameButton>
          </div>

          {onCreateReinforcement && missedQuestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <GameButton
                variant="primary"
                accent="amber"
                size="sm"
                disabled={reinforcementBusy !== null}
                loading={reinforcementBusy === "direct"}
                onClick={() => void onCreateReinforcement(false)}
              >
                {reinforcementBusy === "direct"
                    ? t.reviewMissed.buildingQuiz
                    : missedQuestions.length === 1
                    ? t.results.createReinforcementSingleBtn
                    : t.reviewMissed.createReinforcement}
              </GameButton>
              <GameButton
                variant="secondary"
                accent="indigo"
                size="sm"
                disabled={reinforcementBusy !== null}
                loading={reinforcementBusy === "ai"}
                onClick={() => void onCreateReinforcement(true)}
              >
                {reinforcementBusy === "ai"
                    ? t.reviewMissed.generatingAi
                    : t.reviewMissed.aiVariations}
              </GameButton>
              {onPlayOriginalOnly && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  disabled={reinforcementBusy !== null}
                  onClick={onPlayOriginalOnly}
                >
                  {t.results.playOriginalOnlyBtn}
                </GameButton>
              )}
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-4">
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
    </Dialog>
  );
}
