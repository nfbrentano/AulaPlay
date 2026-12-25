"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { ConfirmDialog, GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  discardMatch,
  listDraftMatches,
  type DraftSummary,
} from "@/lib/match-storage";

/** Games with edits that are only on this device. */
export function DraftGames() {
  const { user, loading } = useAuth();
  const { locale, t } = useLocale();
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [toDiscard, setToDiscard] = useState<DraftSummary | null>(null);
  const uid = user?.uid ?? null;

  useEffect(() => {
    // Wait for sign-in to settle: a signed-out list must not flash for an account.
    setDrafts(loading ? [] : listDraftMatches(uid));
  }, [loading, uid]);

  if (drafts.length === 0) return null;

  const formatDate = (ms: number) =>
    new Date(ms).toLocaleDateString(locale, { day: "2-digit", month: "2-digit" });

  return (
    <section
      aria-labelledby="drafts-heading"
      className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-6 dark:border-amber-800 dark:bg-amber-950/40"
    >
      <h2
        id="drafts-heading"
        className="text-lg font-bold text-slate-900 dark:text-slate-100"
      >
        {t.launcher.draftsTitle}
      </h2>
      <ul className="mt-3 space-y-3">
        {drafts.map((draft) => (
          <li
            key={draft.sessionId}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="break-words font-semibold text-slate-900 dark:text-slate-100">
                {draft.title}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {formatMessage(t.launcher.draftMeta, {
                  count: draft.questionCount,
                  date: formatDate(draft.expiresAt),
                })}
              </p>
            </div>
            <div className="flex gap-2">
              <GameButton
                variant="primary"
                size="sm"
                href={`/lobby/${draft.sessionId}`}
                aria-label={formatMessage(t.launcher.draftContinueAria, {
                  title: draft.title,
                })}
              >
                {t.launcher.draftContinue}
              </GameButton>
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() => setToDiscard(draft)}
                aria-label={formatMessage(t.launcher.draftDiscardAria, {
                  title: draft.title,
                })}
              >
                {t.launcher.draftDiscard}
              </GameButton>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={toDiscard !== null}
        title={t.launcher.draftDiscardTitle}
        confirmLabel={t.launcher.draftDiscardConfirm}
        cancelLabel={t.launcher.draftKeep}
        onCancel={() => setToDiscard(null)}
        onConfirm={() => {
          if (toDiscard) discardMatch(toDiscard.sessionId);
          setToDiscard(null);
          setDrafts(listDraftMatches(uid));
        }}
      >
        {formatMessage(t.launcher.draftDiscardBody, {
          title: toDiscard?.title ?? "",
        })}
      </ConfirmDialog>
    </section>
  );
}
