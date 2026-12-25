"use client";

import { useEffect, useState } from "react";
import type { OptionId, TimeLimitSeconds } from "@lousa-viva/contracts";
import {
  ALLOWED_TIME_LIMITS,
  canDeleteQuestion,
  canDisableQuestion,
  type EditableDeckQuestion,
  type GameAction,
} from "@/lib/game-engine";
import { ConfirmDialog, Dialog, Field, GameButton } from "@/components/ui";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface QuestionReviewDrawerProps {
  open: boolean;
  questions: readonly EditableDeckQuestion[];
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  canSaveDeck?: boolean;
  onSaveDeck?: (asCopy: boolean) => Promise<void>;
  onRegenerateQuestion?: (question: EditableDeckQuestion) => Promise<void>;
}

export function QuestionReviewDrawer({
  open,
  questions,
  dispatch,
  onClose,
  canSaveDeck = false,
  onSaveDeck,
  onRegenerateQuestion,
}: QuestionReviewDrawerProps) {
  const { t } = useLocale();
  const [guardWarning, setGuardWarning] = useState<string | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setGuardWarning(null);
      setSaveFeedback(null);
    }
  }, [open]);

  const activeCount = questions.filter((q) => q.enabled).length;

  function handleToggleQuestion(questionId: string) {
    if (!canDisableQuestion(questions, questionId)) {
      setGuardWarning(t.drawer.minActiveDisableErr);
      return;
    }
    setGuardWarning(null);
    dispatch({ type: "TOGGLE_QUESTION_ENABLED", questionId });
  }

  function handleDeleteQuestion(questionId: string) {
    if (!canDeleteQuestion(questions, questionId)) {
      setGuardWarning(t.drawer.minActiveDeleteErr);
      return;
    }
    setGuardWarning(null);
    setQuestionToDelete(questionId);
  }

  function handleConfirmDelete() {
    if (questionToDelete) {
      dispatch({ type: "DELETE_QUESTION", questionId: questionToDelete });
    }
    setQuestionToDelete(null);
  }

  async function handleSaveClick(asCopy: boolean) {
    if (!onSaveDeck) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      await onSaveDeck(asCopy);
      setSaveFeedback({
        kind: "ok",
        text: asCopy ? t.drawer.savedCopyOk : t.drawer.savedChangesOk,
      });
    } catch (err) {
      setSaveFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : t.drawer.saveErrorFallback,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateClick(question: EditableDeckQuestion) {
    if (!onRegenerateQuestion) return;
    setRegeneratingId(question.id);
    setSaveFeedback(null);
    try {
      await onRegenerateQuestion(question);
      setSaveFeedback({
        kind: "ok",
        text: t.drawer.regeneratedOk,
      });
    } catch (err) {
      setSaveFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : t.drawer.regenerateErrorFallback,
      });
    } finally {
      setRegeneratingId(null);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={formatMessage(t.drawer.title, {
          active: activeCount,
          total: questions.length,
        })}
        subtitle={t.drawer.subtitle}
        closeLabel={t.drawer.closeAria}
        size="lg"
        placement="side"
        toolbar={
          <>
            <GameButton
              variant="primary"
              size="sm"
              onClick={() => {
                setGuardWarning(null);
                dispatch({ type: "ADD_QUESTION" });
              }}
            >
              {t.drawer.addQuestionBtn}
            </GameButton>
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => dispatch({ type: "SHUFFLE_QUESTIONS" })}
            >
              {t.drawer.shuffleBtn}
            </GameButton>
          </>
        }
        footerLayout="custom"
        footer={
          onSaveDeck && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="hidden sm:inline text-xs text-slate-600 dark:text-slate-400">
                {canSaveDeck
                    ? t.drawer.savePromptAuthed
                    : t.drawer.savePromptUnauthed}
              </span>
              <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
                <GameButton
                  variant="primary"
                  accent="emerald"
                  size="sm"
                  disabled={!canSaveDeck || saving}
                  loading={saving}
                  onClick={() => void handleSaveClick(false)}
                  className="flex-1 sm:flex-initial"
                >
                  {saving ? t.drawer.savingBtn : t.drawer.saveChangesBtn}
                </GameButton>
                <GameButton
                  variant="secondary"
                  size="sm"
                  disabled={!canSaveDeck || saving}
                  onClick={() => void handleSaveClick(true)}
                >
                  {t.drawer.saveCopyBtn}
                </GameButton>
              </div>
            </div>
          )
        }
      >
        <div className="space-y-4">
          {guardWarning && (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              {guardWarning}
            </div>
          )}

          {saveFeedback && (
            <div
              role={saveFeedback.kind === "error" ? "alert" : "status"}
              className={`rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                saveFeedback.kind === "error"
                  ? "border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
              }`}
            >
              {saveFeedback.text}
            </div>
          )}

          {questions.map((question, idx) => (
            <article
              key={question.id}
              className={`rounded-xl border p-4 ${
                question.enabled
                  ? "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50"
                  : "border-slate-200 bg-slate-100/60 opacity-65 dark:border-slate-800 dark:bg-slate-900/60"
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                    Q{idx + 1}
                  </span>
                  {question.confidence === "needs_review" && (
                    <span
                      title={t.drawer.aiBadgeTitle}
                      className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                    >
                      {question.id.startsWith("q_ref_ai_")
                          ? t.drawer.aiNewBadge
                          : t.drawer.aiBadge}
                    </span>
                  )}
                  {question.bnccCode && (
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                      {question.bnccCode}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <Field label={t.drawer.timeLabel}>
                    {(control) => (
                      <select
                        {...control}
                        value={question.timeLimitSeconds}
                        onChange={(e) =>
                          dispatch({
                            type: "UPDATE_QUESTION",
                            questionId: question.id,
                            patch: {
                              timeLimitSeconds: Number(
                                e.target.value,
                              ) as TimeLimitSeconds,
                            },
                          })
                        }
                        className={`${control.className} !w-auto font-semibold`}
                      >
                        {ALLOWED_TIME_LIMITS.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}s
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>

                  {onRegenerateQuestion && (
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      disabled={regeneratingId === question.id}
                      loading={regeneratingId === question.id}
                      onClick={() => void handleRegenerateClick(question)}
                    >
                      {regeneratingId === question.id
                          ? t.drawer.regeneratingBtn
                          : t.drawer.regenerateBtn}
                    </GameButton>
                  )}

                  <GameButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setGuardWarning(null);
                      dispatch({
                        type: "DUPLICATE_QUESTION",
                        questionId: question.id,
                      });
                    }}
                  >
                    {t.drawer.duplicateBtn}
                  </GameButton>

                  <GameButton
                    variant="secondary"
                    accent={question.enabled ? "emerald" : "slate"}
                    size="sm"
                    pressed={question.enabled}
                    onClick={() => handleToggleQuestion(question.id)}
                  >
                    {question.enabled ? t.drawer.activeBtn : t.drawer.inactiveBtn}
                  </GameButton>

                  <GameButton
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteQuestion(question.id)}
                    aria-label={formatMessage(t.drawer.deleteAria, {
                      index: idx + 1,
                    })}
                  >
                    {t.drawer.deleteBtn}
                  </GameButton>
                </div>
              </div>

              <Field label={t.drawer.promptLabel}>
                {(control) => (
                  <textarea
                    {...control}
                    rows={2}
                    value={question.prompt}
                    onChange={(e) =>
                      dispatch({
                        type: "UPDATE_QUESTION",
                        questionId: question.id,
                        patch: { prompt: e.target.value },
                      })
                    }
                  />
                )}
              </Field>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {question.options.map((option) => (
                  <div key={option.id} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${question.id}`}
                      checked={question.correctOptionId === option.id}
                      aria-label={formatMessage(t.drawer.markCorrectAria, {
                        option: option.id,
                      })}
                      onChange={() =>
                        dispatch({
                          type: "UPDATE_QUESTION",
                          questionId: question.id,
                          patch: { correctOptionId: option.id as OptionId },
                        })
                      }
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <span className="w-5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {option.id})
                    </span>
                    <Field
                      label={formatMessage(t.drawer.optionTextAria, { option: option.id })}
                      labelHidden
                      className="min-w-0 flex-1"
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={option.text}
                          onChange={(e) =>
                            dispatch({
                              type: "UPDATE_QUESTION",
                              questionId: question.id,
                              patch: {
                                options: question.options.map((opt) =>
                                  opt.id === option.id
                                    ? { ...opt, text: e.target.value }
                                    : opt,
                                ),
                              },
                            })
                          }
                        />
                      )}
                    </Field>
                  </div>
                ))}
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field
                  label={t.drawer.explanationLabel}
                  className="sm:col-span-2"
                >
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      value={question.explanation ?? ""}
                      placeholder={t.drawer.explanationPlaceholder}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_QUESTION",
                          questionId: question.id,
                          patch: { explanation: e.target.value },
                        })
                      }
                    />
                  )}
                </Field>

                <Field label={t.drawer.bnccLabel}>
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      value={question.bnccCode ?? ""}
                      placeholder={t.drawer.bnccPlaceholder}
                      maxLength={32}
                      onChange={(e) =>
                        dispatch({
                          type: "UPDATE_QUESTION",
                          questionId: question.id,
                          patch: { bnccCode: e.target.value.toUpperCase() },
                        })
                      }
                      className={`${control.className} uppercase`}
                    />
                  )}
                </Field>
              </div>
            </article>
          ))}
        </div>
      </Dialog>
      <ConfirmDialog
        open={questionToDelete !== null}
        title={formatMessage(t.confirm.deleteQuestionTitle, {
          index: questions.findIndex((q) => q.id === questionToDelete) + 1,
        })}
        confirmLabel={t.confirm.deleteQuestionAction}
        cancelLabel={t.confirm.keepQuestion}
        onCancel={() => setQuestionToDelete(null)}
        onConfirm={handleConfirmDelete}
      >
        {t.confirm.deleteQuestionBody}
      </ConfirmDialog>
    </>
  );
}
