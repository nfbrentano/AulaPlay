"use client";

import { useEffect, useState } from "react";
import { Dialog, GameButton } from "@/components/ui";
import { useLocale } from "@/components/LocaleProvider";
import { isSafeQuestionImageUrl } from "@/lib/ai-question-image";
import { formatMessage } from "@/lib/i18n";

interface QuestionImageProps {
  imageUrl?: string | null;
  imageAlt?: string | null;
  questionNumber: number;
  variant?: "board" | "mobile";
  className?: string;
}

/**
 * Accessible question image renderer with safe URL guard, graceful load-error fallback
 * (hides frame cleanly), and keyboard/touch zoom modal.
 */
export function QuestionImage({
  imageUrl,
  imageAlt,
  questionNumber,
  variant = "board",
  className = "",
}: QuestionImageProps) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const trimmedUrl = imageUrl?.trim() ?? "";
  useEffect(() => {
    setFailed(false);
    setZoomOpen(false);
  }, [trimmedUrl]);

  if (!trimmedUrl || failed || !isSafeQuestionImageUrl(trimmedUrl)) {
    return null;
  }

  const resolvedAlt =
    imageAlt?.trim() ||
    formatMessage(t.liveRoom.questionImageAltFallback, {
      number: questionNumber,
    });

  return (
    <>
      <button
        type="button"
        onClick={() => setZoomOpen(true)}
        aria-label={formatMessage(t.liveRoom.questionImageZoomAria, {
          alt: resolvedAlt,
        })}
        className={`group relative flex cursor-zoom-in items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 transition hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 ${
          variant === "mobile"
            ? "max-h-44 w-full"
            : "max-h-56 max-w-full sm:max-h-64"
        } ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={trimmedUrl}
          alt={resolvedAlt}
          onError={() => setFailed(true)}
          className={
            variant === "mobile"
              ? "max-h-40 w-auto max-w-full object-contain"
              : "max-h-52 w-auto max-w-full object-contain sm:max-h-60"
          }
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-slate-900/75 px-2 py-0.5 text-xs font-semibold text-white opacity-90 transition group-hover:opacity-100"
        >
          {t.liveRoom.questionImageZoomHint}
        </span>
      </button>

      <Dialog
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={formatMessage(t.liveRoom.questionImageModalTitle, {
          number: questionNumber,
        })}
        closeLabel={t.common.close}
        size="lg"
        footer={
          <GameButton variant="primary" onClick={() => setZoomOpen(false)}>
            {t.common.close}
          </GameButton>
        }
      >
        <div className="flex flex-col items-center gap-3">
          <div className="flex max-h-[70vh] w-full items-center justify-center overflow-auto rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={trimmedUrl}
              alt={resolvedAlt}
              className="max-h-[64vh] w-auto max-w-full object-contain"
            />
          </div>
          {imageAlt?.trim() && (
            <p className="text-center text-sm text-slate-600 dark:text-slate-300">
              {imageAlt.trim()}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
