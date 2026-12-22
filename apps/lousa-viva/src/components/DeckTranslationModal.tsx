"use client";

import type { GameDeck } from "@lousa-viva/contracts/schemas";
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
  if (!open || !translatedDeck) {
    return null;
  }

  const previewQuestions = translatedDeck.questions.slice(0, 3);
  const remainingCount = Math.max(
    0,
    translatedDeck.questions.length - previewQuestions.length,
  );
  const isBusy = savingMode !== null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-translation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="deck-translation-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
            >
              {formatMessage(t.lobby.translateModalTitle, {
                lang: targetLanguageLabel,
              })}
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
              {translatedDeck.title}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {t.lobby.translateModalSubtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label={t.lobby.translateCloseModalBtn}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {t.lobby.translateCloseModalBtn}
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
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

        <footer className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/90">
          <button
            type="button"
            disabled={isBusy}
            onClick={onReplaceCurrent}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {savingMode === "replace"
              ? t.lobby.translateReplacingCurrentBtn
              : t.lobby.translateReplaceCurrentBtn}
          </button>
          <button
            type="button"
            disabled={isBusy || !canSaveNewLesson}
            title={!canSaveNewLesson ? t.lobby.saveLoginRequired : undefined}
            onClick={onSaveAsNew}
            className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingMode === "new"
              ? t.lobby.translateSavingNewBtn
              : t.lobby.translateSaveAsNewBtn}
          </button>
        </footer>
      </div>
    </div>
  );
}
