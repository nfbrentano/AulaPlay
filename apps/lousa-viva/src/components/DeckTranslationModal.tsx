"use client";

import type { GameDeck } from "@lousa-viva/contracts/schemas";
import { Dialog, GameButton } from "@/components/ui";
import { formatMessage, type MessagesDictionary } from "@/lib/i18n";

interface DeckTranslationModalProps {
  open: boolean;
  translatedDeck: GameDeck | null;
  targetLanguageLabel: string;
  savingMode: "new" | "replace" | null;
  saveError: string | null;
  canSaveNewLesson: boolean;
  t: MessagesDictionary;
  onSaveAsNew: () => void;
  onReplaceCurrent: () => void;
  onClose: () => void;
}

export function DeckTranslationModal({
  open,
  translatedDeck,
  targetLanguageLabel,
  savingMode,
  saveError,
  canSaveNewLesson,
  t,
  onSaveAsNew,
  onReplaceCurrent,
  onClose,
}: DeckTranslationModalProps) {
  const questions = translatedDeck?.questions ?? [];
  const previewQuestions = questions.slice(0, 3);
  const remainingCount = Math.max(
    0,
    questions.length - previewQuestions.length,
  );
  const isBusy = savingMode !== null;

  return (
    <Dialog
      open={open && translatedDeck !== null}
      onClose={onClose}
      title={formatMessage(t.lobby.translateModalTitle, {
        lang: targetLanguageLabel,
      })}
      subtitle={t.lobby.translateModalSubtitle}
      closeLabel={t.lobby.translateCloseModalBtn}
      size="lg"
      busy={isBusy}
      footer={
        <>
          <GameButton
            variant="secondary"
            disabled={isBusy}
            loading={savingMode === "replace"}
            onClick={onReplaceCurrent}
          >
            {savingMode === "replace"
                ? t.lobby.translateReplacingCurrentBtn
                : t.lobby.translateReplaceCurrentBtn}
          </GameButton>
          <GameButton
            variant="primary"
            disabled={isBusy || !canSaveNewLesson}
            loading={savingMode === "new"}
            title={!canSaveNewLesson ? t.lobby.saveLoginRequired : undefined}
            onClick={onSaveAsNew}
          >
            {savingMode === "new"
                ? t.lobby.translateSavingNewBtn
                : t.lobby.translateSaveAsNewBtn}
          </GameButton>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
          {translatedDeck?.title}
        </p>
        {saveError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            {saveError}
          </div>
        )}

        {previewQuestions.map((question, idx) => (
          <article
            key={question.id}
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Q{idx + 1}
              </span>
              <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                {formatMessage(t.lobby.translateCorrectTag, {
                  id: question.correctOptionId,
                })}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {question.prompt}
            </p>
            <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
              {question.options.map((opt) => {
                const isCorrect = opt.id === question.correctOptionId;
                return (
                  <li
                    key={opt.id}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                      isCorrect
                        ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <span className="font-bold">{opt.id}.</span> {opt.text}
                  </li>
                );
              })}
            </ul>
            {question.explanation && (
              <p className="mt-2 text-xs italic text-slate-600 dark:text-slate-400">
                {question.explanation}
              </p>
            )}
          </article>
        ))}

        {remainingCount > 0 && (
          <p className="text-center text-xs font-medium text-slate-600 dark:text-slate-400">
            {formatMessage(t.lobby.translateMoreQuestionsNote, {
              count: remainingCount,
            })}
          </p>
        )}
      </div>
    </Dialog>
  );
}
