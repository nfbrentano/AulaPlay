"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type ClipboardEvent } from "react";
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
import {
  AiImageGenerationError,
  MAX_DECK_JSON_CHARS,
  MAX_IMAGE_ALT_CHARS,
  MAX_RASTER_IMAGES_PER_DECK,
  checkRasterDeckQuota,
  compressRasterImageToWebp,
  estimateDataUrlBytes,
  isSafeQuestionImageUrl,
  type GeneratedQuestionImageResult,
  type QuestionImageMode,
  type RasterAccessResult,
} from "@/lib/ai-question-image";
import { GRADE_LEVELS, gradeOptionLabel } from "@/lib/grade-levels";
import { getSubjectSuggestions } from "@/lib/subject-suggestions";

export interface QuestionReviewDeckMetadata {
  title: string;
  subject?: string;
  grade?: string;
}

interface QuestionReviewDrawerProps {
  open: boolean;
  questions: readonly EditableDeckQuestion[];
  deckMetadata?: QuestionReviewDeckMetadata;
  onUpdateDeckMetadata?: (patch: Partial<QuestionReviewDeckMetadata>) => void;
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  canSaveDeck?: boolean;
  onSaveDeck?: (asCopy: boolean) => Promise<void>;
  onRegenerateQuestion?: (question: EditableDeckQuestion) => Promise<void>;
  onGenerateQuestionImage?: (
    question: EditableDeckQuestion,
    mode: QuestionImageMode,
    hint: string,
  ) => Promise<GeneratedQuestionImageResult>;
  rasterAccess?: RasterAccessResult;
  /** Why an action of the lobby was refused; also turns on the field errors. */
  blockedReason?: string | null;
}

export function QuestionReviewDrawer({
  open,
  questions,
  deckMetadata,
  onUpdateDeckMetadata,
  dispatch,
  onClose,
  canSaveDeck = false,
  onSaveDeck,
  onRegenerateQuestion,
  onGenerateQuestionImage,
  rasterAccess,
  blockedReason = null,
}: QuestionReviewDrawerProps) {
  const { locale, t } = useLocale();
  const subjectSuggestions = getSubjectSuggestions(locale);
  const [batchTime, setBatchTime] = useState<TimeLimitSeconds>(30);
  const [attachOpenId, setAttachOpenId] = useState<string | null>(null);
  const [manualImageUrlDrafts, setManualImageUrlDrafts] = useState<
    Record<string, string>
  >({});
  const [attachingImageId, setAttachingImageId] = useState<string | null>(null);
  const [guardWarning, setGuardWarning] = useState<string | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [illustrateOpenId, setIllustrateOpenId] = useState<string | null>(null);
  const [illustrateHints, setIllustrateHints] = useState<Record<string, string>>({});
  const [generatingImage, setGeneratingImage] = useState<{
    questionId: string;
    mode: QuestionImageMode;
  } | null>(null);
  const [imageFeedbackByQuestion, setImageFeedbackByQuestion] = useState<
    Record<
      string,
      {
        kind: "ok" | "error";
        text: string;
        offerSvgFallback?: boolean;
      }
    >
  >({});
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
  const estimatedDeckChars = useMemo(
    () =>
      JSON.stringify({
        title: deckMetadata?.title ?? "",
        subject: deckMetadata?.subject ?? "",
        grade: deckMetadata?.grade ?? "",
        questions,
      }).length,
    [deckMetadata?.grade, deckMetadata?.subject, deckMetadata?.title, questions],
  );
  const nearDeckSizeLimit = estimatedDeckChars > MAX_DECK_JSON_CHARS * 0.85;
  const overDeckSizeLimit = estimatedDeckChars > MAX_DECK_JSON_CHARS;

  function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new Error(t.drawer.attachImageReadError));
      reader.onerror = () => reject(new Error(t.drawer.attachImageReadError));
      reader.readAsDataURL(file);
    });
  }

  async function handleAttachLocalImage(
    question: EditableDeckQuestion,
    file: File,
  ) {
    if (!file.type.startsWith("image/")) {
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "error",
          text: t.drawer.attachImageInvalidType,
        },
      }));
      return;
    }

    setAttachingImageId(question.id);
    setImageFeedbackByQuestion((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      const compressed = await compressRasterImageToWebp(rawDataUrl);
      const projected = JSON.stringify({
        title: deckMetadata?.title ?? "",
        subject: deckMetadata?.subject ?? "",
        grade: deckMetadata?.grade ?? "",
        questions: questions.map((q) =>
          q.id === question.id
            ? {
                ...q,
                imageUrl: compressed.dataUrl,
                imageAlt: q.imageAlt ?? "",
              }
            : q,
        ),
      }).length;
      if (projected > MAX_DECK_JSON_CHARS) {
        setImageFeedbackByQuestion((prev) => ({
          ...prev,
          [question.id]: {
            kind: "error",
            text: formatMessage(t.drawer.attachDeckSizeExceeded, {
              kb: Math.ceil(projected / 1024),
              maxKb: Math.floor(MAX_DECK_JSON_CHARS / 1024),
            }),
          },
        }));
        return;
      }
      dispatch({
        type: "UPDATE_QUESTION",
        questionId: question.id,
        patch: { imageUrl: compressed.dataUrl },
      });
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "ok",
          text: formatMessage(t.drawer.attachImageOk, {
            kb: Math.max(0.1, compressed.byteLength / 1024).toFixed(1),
          }),
        },
      }));
    } catch (err) {
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "error",
          text: toUserMessage(err, t.drawer.attachImageReadError, locale),
        },
      }));
    } finally {
      setAttachingImageId(null);
    }
  }

  function handleAttachFileChange(
    question: EditableDeckQuestion,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleAttachLocalImage(question, file);
    }
  }

  function handleAttachPaste(
    question: EditableDeckQuestion,
    event: ClipboardEvent<HTMLDivElement>,
  ) {
    const items = Array.from(event.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith("image/"));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    event.preventDefault();
    void handleAttachLocalImage(question, file);
  }

  function handleApplyManualImageUrl(question: EditableDeckQuestion) {
    const candidate = (manualImageUrlDrafts[question.id] ?? "").trim();
    if (!candidate) return;
    if (!isSafeQuestionImageUrl(candidate)) {
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "error",
          text: t.drawer.attachImageUnsafeUrl,
        },
      }));
      return;
    }
    const projected = JSON.stringify({
      title: deckMetadata?.title ?? "",
      subject: deckMetadata?.subject ?? "",
      grade: deckMetadata?.grade ?? "",
      questions: questions.map((q) =>
        q.id === question.id ? { ...q, imageUrl: candidate } : q,
      ),
    }).length;
    if (projected > MAX_DECK_JSON_CHARS) {
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "error",
          text: formatMessage(t.drawer.attachDeckSizeExceeded, {
            kb: Math.ceil(projected / 1024),
            maxKb: Math.floor(MAX_DECK_JSON_CHARS / 1024),
          }),
        },
      }));
      return;
    }
    dispatch({
      type: "UPDATE_QUESTION",
      questionId: question.id,
      patch: { imageUrl: candidate },
    });
    setManualImageUrlDrafts((prev) => ({ ...prev, [question.id]: "" }));
    setImageFeedbackByQuestion((prev) => ({
      ...prev,
      [question.id]: {
        kind: "ok",
        text: t.drawer.attachImageUrlOk,
      },
    }));
  }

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

  async function handleGenerateImageClick(
    question: EditableDeckQuestion,
    mode: QuestionImageMode,
  ) {
    if (!onGenerateQuestionImage) return;
    const hint = (illustrateHints[question.id] ?? "").trim();
    setGeneratingImage({ questionId: question.id, mode });
    setImageFeedbackByQuestion((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    try {
      const result = await onGenerateQuestionImage(question, mode, hint);
      dispatch({
        type: "UPDATE_QUESTION",
        questionId: question.id,
        patch: {
          imageUrl: result.imageUrl,
          imageAlt: result.imageAlt,
        },
      });
      const kb = Math.max(0.1, result.byteLength / 1024).toFixed(1);
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "ok",
          text:
            result.mode === "svg"
              ? t.drawer.illustrateSvgOk
              : formatMessage(t.drawer.illustrateRasterOk, { kb }),
        },
      }));
    } catch (err) {
      const isFreeTierFallback =
        mode === "raster" &&
        err instanceof AiImageGenerationError &&
        err.code === "free_tier_or_quota";
      setImageFeedbackByQuestion((prev) => ({
        ...prev,
        [question.id]: {
          kind: "error",
          text: toUserMessage(err, t.drawer.illustrateErrorFallback, locale),
          offerSvgFallback: isFreeTierFallback,
        },
      }));
    } finally {
      setGeneratingImage(null);
    }
  }

  function getRasterDisabledReason(questionId: string): string | null {
    if (rasterAccess && !rasterAccess.allowed) {
      if (rasterAccess.reason === "school_disabled") {
        return t.drawer.illustrateRasterLockedSchool;
      }
      if (rasterAccess.reason === "general_key_disabled") {
        return t.drawer.illustrateRasterLockedGeneral;
      }
      if (rasterAccess.reason === "unsupported_provider") {
        return t.drawer.illustrateRasterLockedProvider;
      }
    }
    const quota = checkRasterDeckQuota(questions, questionId);
    if (!quota.allowed) {
      return quota.reason === "max_raster_count"
        ? formatMessage(t.drawer.illustrateRasterLimitReached, {
            max: MAX_RASTER_IMAGES_PER_DECK,
          })
        : t.drawer.illustrateDeckSizeLimit;
    }
    return null;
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
            <div className="flex items-center gap-1.5">
              <Field label={t.drawer.batchTimeAria} labelHidden>
                {(control) => (
                  <select
                    {...control}
                    id="drawer-batch-time"
                    value={batchTime}
                    onChange={(e) =>
                      setBatchTime(Number(e.target.value) as TimeLimitSeconds)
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
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  dispatch({
                    type: "APPLY_TIME_TO_ALL",
                    timeLimitSeconds: batchTime,
                  })
                }
              >
                {t.drawer.applyTimeAllBtn}
              </GameButton>
            </div>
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
          {deckMetadata && onUpdateDeckMetadata && (
            <section
              aria-label={t.drawer.metadataSectionAria}
              className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/40"
            >
              <Field
                label={t.drawer.deckTitleLabel}
                className="sm:col-span-3"
              >
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    maxLength={180}
                    value={deckMetadata.title}
                    onChange={(e) =>
                      onUpdateDeckMetadata({ title: e.target.value })
                    }
                  />
                )}
              </Field>
              <Field
                label={t.drawer.deckSubjectLabel}
                className="sm:col-span-2"
              >
                {(control) => (
                  <>
                    <input
                      {...control}
                      type="text"
                      maxLength={80}
                      list="drawer-subject-suggestions"
                      placeholder={t.launcher.scratchSubjectPlaceholder}
                      value={deckMetadata.subject ?? ""}
                      onChange={(e) =>
                        onUpdateDeckMetadata({ subject: e.target.value })
                      }
                    />
                    <datalist id="drawer-subject-suggestions">
                      {subjectSuggestions.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </>
                )}
              </Field>
              <Field label={t.drawer.deckGradeLabel}>
                {(control) => (
                  <select
                    {...control}
                    value={deckMetadata.grade ?? ""}
                    onChange={(e) =>
                      onUpdateDeckMetadata({ grade: e.target.value })
                    }
                  >
                    <option value="">{t.launcher.gradeNotInformed}</option>
                    {GRADE_LEVELS.map((item) => (
                      <option key={item.id} value={item.value}>
                        {gradeOptionLabel(item, locale)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </section>
          )}

          {(nearDeckSizeLimit || overDeckSizeLimit) && (
            <div
              role={overDeckSizeLimit ? "alert" : "status"}
              className={`rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                overDeckSizeLimit
                  ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                  : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              }`}
            >
              {formatMessage(
                overDeckSizeLimit
                  ? t.drawer.deckSizeOverWarning
                  : t.drawer.deckSizeNearWarning,
                {
                  kb: Math.ceil(estimatedDeckChars / 1024),
                  maxKb: Math.floor(MAX_DECK_JSON_CHARS / 1024),
                },
              )}
            </div>
          )}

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
                  <div className="flex items-center gap-1">
                    <GameButton
                      variant="secondary"
                      size="sm"
                      disabled={idx === 0}
                      aria-label={formatMessage(t.drawer.moveUpAria, {
                        index: idx + 1,
                      })}
                      title={t.drawer.moveUpLabel}
                      onClick={() =>
                        dispatch({
                          type: "MOVE_QUESTION",
                          questionId: question.id,
                          direction: "up",
                        })
                      }
                    >
                      ↑
                    </GameButton>
                    <GameButton
                      variant="secondary"
                      size="sm"
                      disabled={idx === questions.length - 1}
                      aria-label={formatMessage(t.drawer.moveDownAria, {
                        index: idx + 1,
                      })}
                      title={t.drawer.moveDownLabel}
                      onClick={() =>
                        dispatch({
                          type: "MOVE_QUESTION",
                          questionId: question.id,
                          direction: "down",
                        })
                      }
                    >
                      ↓
                    </GameButton>
                  </div>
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
                    pressed={attachOpenId === question.id}
                    onClick={() =>
                      setAttachOpenId((prev) =>
                        prev === question.id ? null : question.id,
                      )
                    }
                  >
                    {attachOpenId === question.id
                      ? t.drawer.attachImageCloseBtn
                      : t.drawer.attachImageBtn}
                  </GameButton>

                  {onGenerateQuestionImage && (
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      pressed={illustrateOpenId === question.id}
                      onClick={() =>
                        setIllustrateOpenId((prev) =>
                          prev === question.id ? null : question.id,
                        )
                      }
                    >
                      {illustrateOpenId === question.id
                        ? t.drawer.illustrateCloseBtn
                        : t.drawer.illustrateBtn}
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

              {(question.imageUrl ||
                attachOpenId === question.id ||
                illustrateOpenId === question.id ||
                imageFeedbackByQuestion[question.id]) && (
                <div
                  onPaste={(e) => handleAttachPaste(question, e)}
                  className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/60"
                >
                  {question.imageUrl && (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      {isSafeQuestionImageUrl(question.imageUrl) && (
                        <div className="flex h-28 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white sm:w-40 dark:border-slate-700">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={question.imageUrl}
                            alt={
                              question.imageAlt ||
                              formatMessage(t.drawer.imagePreviewAltFallback, {
                                index: idx + 1,
                              })
                            }
                            className="h-full w-full object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {question.imageUrl.startsWith("data:")
                              ? formatMessage(t.drawer.imageSizeInfo, {
                                  kb: Math.max(
                                    0.1,
                                    estimateDataUrlBytes(question.imageUrl) / 1024,
                                  ).toFixed(1),
                                })
                              : t.drawer.imageSectionLabel}
                          </span>
                          <GameButton
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              dispatch({
                                type: "UPDATE_QUESTION",
                                questionId: question.id,
                                patch: { imageUrl: undefined, imageAlt: undefined },
                              })
                            }
                          >
                            {t.drawer.imageRemoveBtn}
                          </GameButton>
                        </div>
                        <Field label={t.drawer.imageAltLabel}>
                          {(control) => (
                            <input
                              {...control}
                              type="text"
                              maxLength={MAX_IMAGE_ALT_CHARS}
                              value={question.imageAlt ?? ""}
                              placeholder={t.drawer.imageAltPlaceholder}
                              onChange={(e) =>
                                dispatch({
                                  type: "UPDATE_QUESTION",
                                  questionId: question.id,
                                  patch: { imageAlt: e.target.value },
                                })
                              }
                            />
                          )}
                        </Field>
                      </div>
                    </div>
                  )}

                  {attachOpenId === question.id && (
                    <div className="space-y-2.5 border-t border-slate-200 pt-3 first:border-t-0 first:pt-0 dark:border-slate-700">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
                          <span>
                            {attachingImageId === question.id
                              ? t.drawer.attachImageCompressing
                              : t.drawer.attachImageUploadLabel}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            disabled={attachingImageId === question.id}
                            onChange={(e) => handleAttachFileChange(question, e)}
                          />
                        </label>
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          {t.drawer.attachImageHint}
                        </span>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <Field
                          label={t.drawer.attachImageUrlLabel}
                          className="flex-1"
                        >
                          {(control) => (
                            <input
                              {...control}
                              type="text"
                              placeholder={t.drawer.attachImageUrlPlaceholder}
                              value={manualImageUrlDrafts[question.id] ?? ""}
                              onChange={(e) =>
                                setManualImageUrlDrafts((prev) => ({
                                  ...prev,
                                  [question.id]: e.target.value,
                                }))
                              }
                            />
                          )}
                        </Field>
                        <GameButton
                          variant="secondary"
                          size="sm"
                          disabled={
                            !(manualImageUrlDrafts[question.id] ?? "").trim()
                          }
                          onClick={() => handleApplyManualImageUrl(question)}
                        >
                          {t.drawer.attachImageUrlApplyBtn}
                        </GameButton>
                      </div>
                    </div>
                  )}

                  {illustrateOpenId === question.id && onGenerateQuestionImage && (
                    <div className="space-y-3 border-t border-slate-200 pt-3 first:border-t-0 first:pt-0 dark:border-slate-700">
                      <Field label={t.drawer.illustrateHintLabel}>
                        {(control) => (
                          <input
                            {...control}
                            type="text"
                            maxLength={220}
                            value={illustrateHints[question.id] ?? ""}
                            placeholder={t.drawer.illustrateHintPlaceholder}
                            onChange={(e) =>
                              setIllustrateHints((prev) => ({
                                ...prev,
                                [question.id]: e.target.value,
                              }))
                            }
                          />
                        )}
                      </Field>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <GameButton
                            variant="primary"
                            accent="indigo"
                            size="sm"
                            disabled={generatingImage?.questionId === question.id}
                            loading={
                              generatingImage?.questionId === question.id &&
                              generatingImage.mode === "svg"
                            }
                            onClick={() =>
                              void handleGenerateImageClick(question, "svg")
                            }
                          >
                            {generatingImage?.questionId === question.id &&
                            generatingImage.mode === "svg"
                              ? t.drawer.illustrateGeneratingSvg
                              : t.drawer.illustrateSvgBtn}
                          </GameButton>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {t.drawer.illustrateSvgDesc}
                          </p>
                        </div>

                        {(() => {
                          const disabledReason = getRasterDisabledReason(
                            question.id,
                          );
                          const isBusy =
                            generatingImage?.questionId === question.id;
                          return (
                            <div className="flex flex-col gap-1">
                              <GameButton
                                variant="secondary"
                                size="sm"
                                disabled={isBusy || Boolean(disabledReason)}
                                loading={
                                  isBusy && generatingImage?.mode === "raster"
                                }
                                onClick={() =>
                                  void handleGenerateImageClick(
                                    question,
                                    "raster",
                                  )
                                }
                              >
                                {isBusy && generatingImage?.mode === "raster"
                                  ? t.drawer.illustrateGeneratingRaster
                                  : t.drawer.illustrateRasterBtn}
                              </GameButton>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {disabledReason ?? t.drawer.illustrateRasterDesc}
                              </p>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {imageFeedbackByQuestion[question.id] && (
                    <div
                      role={
                        imageFeedbackByQuestion[question.id]!.kind === "error"
                          ? "alert"
                          : "status"
                      }
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                        imageFeedbackByQuestion[question.id]!.kind === "error"
                          ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                          : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                      }`}
                    >
                      <span>{imageFeedbackByQuestion[question.id]!.text}</span>
                      {imageFeedbackByQuestion[question.id]!.offerSvgFallback &&
                        onGenerateQuestionImage && (
                          <GameButton
                            variant="primary"
                            size="sm"
                            disabled={generatingImage?.questionId === question.id}
                            onClick={() =>
                              void handleGenerateImageClick(question, "svg")
                            }
                          >
                            {t.drawer.illustrateFallbackSvgBtn}
                          </GameButton>
                        )}
                    </div>
                  )}
                </div>
              )}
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
