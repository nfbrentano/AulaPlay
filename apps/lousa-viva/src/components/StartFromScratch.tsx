"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { Field, GameButton } from "@/components/ui";
import { createBlankMatch } from "@/lib/blank-match";
import { buildClientSessionId } from "@/lib/client-ingest";
import { GRADE_LEVELS, gradeOptionLabel, saveLastGrade } from "@/lib/grade-levels";
import { requestOpenEditor, saveMatchState } from "@/lib/match-storage";
import { getSubjectSuggestions } from "@/lib/subject-suggestions";

/** "Create from scratch": title, subject and year, then the lobby with the editor open. */
export function StartFromScratch() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [titleError, setTitleError] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const subjectSuggestions = getSubjectSuggestions(locale);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError(true);
      titleRef.current?.focus();
      return;
    }
    const sessionId = buildClientSessionId();
    saveMatchState(
      createBlankMatch({
        sessionId,
        title,
        subject,
        grade,
        ownerUid: user?.uid ?? null,
      }),
    );
    if (grade) saveLastGrade(grade);
    requestOpenEditor(sessionId);
    router.push(`/lobby/${sessionId}`);
  }

  return (
    <section
      aria-labelledby="scratch-heading"
      className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="scratch-heading"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t.launcher.scratchTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.launcher.scratchSubtitle}
          </p>
        </div>
        <GameButton
          variant="secondary"
          accent="indigo"
          aria-expanded={open}
          aria-controls="scratch-form"
          onClick={() => setOpen((value) => !value)}
        >
          {t.launcher.scratchBtn}
        </GameButton>
      </div>
      {open && (
        <form
          id="scratch-form"
          noValidate
          onSubmit={handleSubmit}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <Field
            label={t.launcher.scratchTitleLabel}
            error={titleError ? t.launcher.scratchTitleError : undefined}
            className="sm:col-span-2"
          >
            {(control) => (
              <input
                {...control}
                ref={titleRef}
                type="text"
                required
                autoFocus
                maxLength={180}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleError(false);
                }}
              />
            )}
          </Field>
          <Field label={t.launcher.scratchSubjectLabel}>
            {(control) => (
              <>
                <input
                  {...control}
                  type="text"
                  maxLength={80}
                  list="scratch-subject-suggestions"
                  placeholder={t.launcher.scratchSubjectPlaceholder}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
                <datalist id="scratch-subject-suggestions">
                  {subjectSuggestions.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label={t.launcher.scratchGradeLabel}>
            {(control) => (
              <select
                {...control}
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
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
          <div className="sm:col-span-2">
            <GameButton type="submit" variant="primary" disabled={loading}>
              {t.launcher.scratchSubmit}
            </GameButton>
          </div>
        </form>
      )}
    </section>
  );
}
