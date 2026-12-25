"use client";

import { useEffect, useState } from "react";
import type { OptionId, TimeLimitSeconds } from "@lousa-viva/contracts";
import {
  ALLOWED_TIME_LIMITS,
  canDeleteQuestion,
  canDisableQuestion,
  getIncompleteQuestions,
  type EditableDeckQuestion,
  type GameAction,
} from "@/lib/game-engine";
import {
  CloseIcon,
  ConfirmDialog,
  Dialog,
  Field,
  GameButton,
} from "@/components/ui";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { toUserMessage } from "@/lib/user-message";
import {
  MAX_OPTIONS,
  MAX_QUESTIONS_PER_GAME,
  MIN_OPTIONS,
  getQuestionIssues,
  hasWrittenOptions,
  type QuestionIssue,
} from "@/lib/question-rules";

interface QuestionReviewDrawerProps {
  open: boolean;
  questions: readonly EditableDeckQuestion[];
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  canSaveDeck?: boolean;
  onSaveDeck?: (asCopy: boolean) => Promise<void>;
  onRegenerateQuestion?: (question: EditableDeckQuestion) => Promise<void>;
  /** Why an action of the lobby was refused; also turns on the field errors. */
  blockedReason?: string | null;
}

export function QuestionReviewDrawer({
  open,
  questions,
  dispatch,
  onClose,
  canSaveDeck = false,
  onSaveDeck,
  onRegenerateQuestion,
  blockedReason = null,
}: QuestionReviewDrawerProps) {
  const { locale, t } = useLocale();
  const [guardWarning, setGuardWarning] = useState<string | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [questionToConvert, setQuestionToConvert] = useState<string | null>(
    null,
  );
  /** Save waiting for the teacher to accept that disabled questions stay out. */
  const [pendingSave, setPendingSave] = useState<{ asCopy: boolean } | null>(
    null,
  );
  const [saveRefused, setSaveRefused] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setGuardWarning(null);
      setSaveFeedback(null);
      setSaveRefused(false);
    }
  }, [open]);

  const activeCount = questions.filter((q) => q.enabled).length;
  const disabledCount = questions.length - activeCount;
  const incomplete = getIncompleteQuestions(questions);
  const showErrors = Boolean(blockedReason) || saveRefused;
  const isFull = questions.length >= MAX_QUESTIONS_PER_GAME;

  function describeIssue(issue: QuestionIssue): string {
    if (issue.kind === "prompt") return t.drawer.issuePrompt;
    if (issue.kind === "correct") return t.drawer.issueCorrect;
    return formatMessage(t.drawer.issueOption, { option: issue.optionId });
  }

  function refuseWhenFull(): boolean {
    if (!isFull) return false;
    setGuardWarning(
      formatMessage(t.drawer.maxQuestionsErr, { max: MAX_QUESTIONS_PER_GAME }),
    );
    return true;
  }

  function handleAddQuestion(type: "multiple_choice" | "true_false") {
    if (refuseWhenFull()) return;
    setGuardWarning(null);
    dispatch({ type: "ADD_QUESTION", question: { type }, locale });
  }

  function convert(question: EditableDeckQuestion) {
    dispatch({
      type: "CONVERT_QUESTION_TYPE",
      questionId: question.id,
      to: question.type === "true_false" ? "multiple_choice" : "true_false",
      locale,
    });
  }

  function handleConvert(question: EditableDeckQuestion) {
    if (hasWrittenOptions(question)) {
      setQuestionToConvert(question.id);
    } else {
      convert(question);
    }
  }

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

  function handleSaveRequest(asCopy: boolean) {
    if (incomplete.length > 0) {
      setSaveRefused(true);
      setSaveFeedback({ kind: "error", text: t.drawer.incompleteBlocked });
      return;
    }
    if (disabledCount > 0) {
      setPendingSave({ asCopy });
      return;
    }
    void handleSaveClick(asCopy);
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
          toUserMessage(err, t.drawer.saveErrorFallback, locale),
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
          toUserMessage(err, t.drawer.regenerateErrorFallback, locale),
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
              onClick={() => handleAddQuestion("multiple_choice")}
            >
              {t.drawer.addMultipleChoiceBtn}
            </GameButton>
            <GameButton
              variant="primary"
              size="sm"
              onClick={() => handleAddQuestion("true_false")}
            >
              {t.drawer.addTrueFalseBtn}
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
              {saveFeedback && (
                <div
                  role={saveFeedback.kind === "error" ? "alert" : "status"}
                  className={`w-full rounded-lg border px-4 py-2.5 text-sm font-semibold ${
                    saveFeedback.kind === "error"
                      ? "border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                  }`}
                >
                  {saveFeedback.text}
                </div>
              )}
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
                  onClick={() => handleSaveRequest(false)}
                  className="flex-1 sm:flex-initial"
                >
                  {saving ? t.drawer.savingBtn : t.drawer.saveChangesBtn}
                </GameButton>
                <GameButton
                  variant="secondary"
                  size="sm"
                  disabled={!canSaveDeck || saving}
                  onClick={() => handleSaveRequest(true)}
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

          {blockedReason && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              {blockedReason}
              <ul className="mt-1 list-disc pl-5 font-medium">
                {incomplete.map((q) => (
                  <li key={q.id}>
                    {formatMessage(t.drawer.issueSummary, {
                      index: questions.indexOf(q) + 1,
                      issues: getQuestionIssues(q).map(describeIssue).join(", "),
                    })}
                  </li>
                ))}
              </ul>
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
                      if (refuseWhenFull()) return;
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

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-content">
                  {question.type === "true_false"
                    ? t.drawer.typeTrueFalse
                    : t.drawer.typeMultipleChoice}
                </span>
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => handleConvert(question)}
                  aria-label={formatMessage(
                    question.type === "true_false"
                      ? t.drawer.toMultipleChoiceAria
                      : t.drawer.toTrueFalseAria,
                    { index: idx + 1 },
                  )}
                >
                  {question.type === "true_false"
                    ? t.drawer.toMultipleChoiceBtn
                    : t.drawer.toTrueFalseBtn}
                </GameButton>
              </div>

              {question.enabled && getQuestionIssues(question).length > 0 && (
                <p className="mb-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                  {formatMessage(t.drawer.issueMissing, {
                    issues: getQuestionIssues(question)
                      .map(describeIssue)
                      .join(", "),
                  })}
                </p>
              )}

              <Field
                label={t.drawer.promptLabel}
                error={
                  showErrors && question.enabled && !question.prompt.trim()
                    ? t.drawer.promptError
                    : undefined
                }
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={2}
                    value={question.prompt}
                    placeholder={
                      question.type === "true_false"
                        ? t.drawer.promptHintTrueFalse
                        : t.drawer.promptHint
                    }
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

              <fieldset className="mt-3">
                <legend className="sr-only">
                  {formatMessage(t.drawer.answersLegend, { index: idx + 1 })}
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {question.options.map((option) => (
                    <div key={option.id} className="flex items-center gap-1">
                      <label className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1">
                        <input
                          type="radio"
                          name={`correct-${question.id}`}
                          checked={
                            !question.missingAnswer &&
                            question.correctOptionId === option.id
                          }
                          aria-label={formatMessage(t.drawer.markCorrectAria, {
                            option:
                              question.type === "true_false"
                                ? option.text
                                : option.id,
                          })}
                          onChange={() =>
                            dispatch({
                              type: "UPDATE_QUESTION",
                              questionId: question.id,
                              patch: { correctOptionId: option.id as OptionId },
                            })
                          }
                          className="h-5 w-5 accent-indigo-600"
                        />
                        <span className="w-5 text-xs font-bold text-slate-700 dark:text-slate-300">
                          {option.id})
                        </span>
                      </label>
                      {question.type === "true_false" ? (
                        <span className="min-w-0 flex-1 text-base font-semibold text-content">
                          {option.text}
                        </span>
                      ) : (
                        <>
                          <Field
                            label={formatMessage(t.drawer.optionTextAria, {
                              option: option.id,
                            })}
                            labelHidden
                            className="min-w-0 flex-1"
                            error={
                              showErrors &&
                              question.enabled &&
                              !option.text.trim()
                                ? formatMessage(t.drawer.optionError, {
                                    option: option.id,
                                  })
                                : undefined
                            }
                          >
                            {(control) => (
                              <input
                                {...control}
                                type="text"
                                value={option.text}
                                placeholder={formatMessage(t.drawer.optionHint, {
                                  option: option.id,
                                })}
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
                          <GameButton
                            variant="icon"
                            size="sm"
                            disabled={question.options.length <= MIN_OPTIONS}
                            aria-label={formatMessage(
                              t.drawer.removeOptionAria,
                              { option: option.id, index: idx + 1 },
                            )}
                            onClick={() =>
                              dispatch({
                                type: "REMOVE_OPTION",
                                questionId: question.id,
                                optionId: option.id as OptionId,
                              })
                            }
                          >
                            <CloseIcon />
                          </GameButton>
                        </>
                      )}
                    </div>
                  ))}
                </div>
                {question.type !== "true_false" && (
                  <GameButton
                    variant="secondary"
                    size="sm"
                    className="mt-2"
                    disabled={question.options.length >= MAX_OPTIONS}
                    onClick={() =>
                      dispatch({ type: "ADD_OPTION", questionId: question.id })
                    }
                  >
                    {t.drawer.addOptionBtn}
                  </GameButton>
                )}
              </fieldset>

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
        open={questionToConvert !== null}
        title={t.drawer.convertTitle}
        confirmLabel={t.drawer.convertConfirm}
        cancelLabel={t.drawer.convertCancel}
        onCancel={() => setQuestionToConvert(null)}
        onConfirm={() => {
          const target = questions.find((q) => q.id === questionToConvert);
          if (target) convert(target);
          setQuestionToConvert(null);
        }}
      >
        {t.drawer.convertBody}
      </ConfirmDialog>
      <ConfirmDialog
        open={pendingSave !== null}
        title={t.drawer.disabledSaveTitle}
        confirmLabel={t.drawer.disabledSaveConfirm}
        cancelLabel={t.drawer.disabledSaveCancel}
        onCancel={() => setPendingSave(null)}
        onConfirm={() => {
          const request = pendingSave;
          setPendingSave(null);
          if (request) void handleSaveClick(request.asCopy);
        }}
      >
        {formatMessage(t.drawer.disabledSaveBody, { count: disabledCount })}
      </ConfirmDialog>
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
