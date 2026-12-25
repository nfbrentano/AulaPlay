"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/LocaleProvider";
import {
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  RotateCcwIcon,
} from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  MAX_SCHOOL_NAME_CHARS,
  SchoolNameError,
  createSchool,
  renameSchool,
  setSchoolActive,
  sortSchools,
  type SchoolRecord,
} from "@/lib/schools-firestore";

const INPUT_CLASS =
  "min-h-[44px] w-full rounded-lg border border-line-control bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-focus dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500";
export function AdminSchoolsPanel({
  adminUid,
  schools,
  loading,
  loadFailed,
  onChange,
  onReload,
  onError,
  onSuccess,
}: {
  adminUid: string;
  schools: SchoolRecord[];
  loading: boolean;
  loadFailed: boolean;
  onChange: (update: (prev: SchoolRecord[]) => SchoolRecord[]) => void;
  onReload: () => void;
  onError: (message: string | null) => void;
  onSuccess: (message: string | null) => void;
}) {
  const { t } = useLocale();
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string>) {
    if (busy) return;
    onError(null);
    onSuccess(null);
    setBusy(true);
    try {
      onSuccess(await action());
    } catch (err) {
      onError(
        err instanceof SchoolNameError
          ? err.reason === "duplicate_name"
            ? t.adminSchools.errDuplicate
            : t.adminSchools.errEmpty
          : t.adminSchools.errSave,
      );
    } finally {
      setBusy(false);
    }
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const created = await createSchool(adminUid, newName);
      onChange((prev) => sortSchools([...prev, created]));
      setNewName("");
      return formatMessage(t.adminSchools.created, { name: created.name });
    });
  }

  function closeEditing(schoolId: string) {
    setEditing(null);
    // The form replaces the button that opened it, so give focus back.
    requestAnimationFrame(() =>
      document.getElementById(`rename-school-${schoolId}`)?.focus(),
    );
  }

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const { id, name } = editing;
    void run(async () => {
      const saved = await renameSchool(id, name);
      onChange((prev) =>
        sortSchools(
          prev.map((s) => (s.schoolId === id ? { ...s, name: saved } : s)),
        ),
      );
      closeEditing(id);
      return formatMessage(t.adminSchools.renamed, { name: saved });
    });
  }

  function handleToggle(school: SchoolRecord) {
    const active = !school.active;
    void run(async () => {
      await setSchoolActive(school.schoolId, active);
      onChange((prev) =>
        prev.map((s) =>
          s.schoolId === school.schoolId ? { ...s, active } : s,
        ),
      );
      return formatMessage(
        active ? t.adminSchools.activated : t.adminSchools.deactivated,
        { name: school.name },
      );
    });
  }

  return (
    <div className="grid gap-6 sm:gap-8 lg:grid-cols-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {t.adminSchools.newTitle}
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {t.adminSchools.newDescription}
        </p>
        <form onSubmit={handleCreate} className="mt-5 space-y-4">
          <Field id="new-school-name" label={t.adminSchools.nameLabel}>
            {(control) => (
              <input
                {...control}
                type="text"
                required
                maxLength={MAX_SCHOOL_NAME_CHARS}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.adminSchools.namePlaceholder}
                className={INPUT_CLASS}
              />
            )}
          </Field>
          <GameButton
            variant="primary"
            loading={busy}
            type="submit"
            disabled={busy}
            className="w-full"
          >
            {t.adminSchools.createBtn}
          </GameButton>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {t.adminSchools.listTitle}
        </h2>
        {loading ? (
          <LoadingState layout="inline" label={t.adminInvite.loadingList} />
        ) : loadFailed ? (
          <ErrorState
            layout="inline"
            heading="h3"
            title={t.adminSchools.loadError}
            description={t.errors.checkConnection}
            actions={
              <GameButton
                variant="secondary"
                leftIcon={<RotateCcwIcon />}
                onClick={onReload}
              >
                {t.common.retry}
              </GameButton>
            }
          />
        ) : schools.length === 0 ? (
          <EmptyState
            layout="inline"
            heading="h3"
            title={t.adminSchools.empty}
            description={t.adminSchools.emptyHint}
          />
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {schools.map((school) => (
              <li key={school.schoolId} className="py-3">
                {editing?.id === school.schoolId ? (
                  <form
                    onSubmit={handleRename}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") closeEditing(school.schoolId);
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <Field
                      label={formatMessage(t.adminSchools.renameAria, { name: school.name })}
                      labelHidden
                      className="flex-1"
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          required
                          autoFocus
                          maxLength={MAX_SCHOOL_NAME_CHARS}
                          value={editing.name}
                          onChange={(e) =>
                            setEditing({ id: school.schoolId, name: e.target.value })
                          }
                        />
                      )}
                    </Field>
                    <div className="flex gap-2">
                      <GameButton
                        variant="primary"
                        size="sm"
                        loading={busy}
                        type="submit"
                        disabled={busy}
                      >
                        {t.adminSchools.saveBtn}
                      </GameButton>
                      <GameButton
                        variant="secondary"
                        size="sm"
                        onClick={() => closeEditing(school.schoolId)}
                      >
                        {t.adminInvite.cancelDeleteBtn}
                      </GameButton>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {school.name}{" "}
                      {!school.active && (
                        <span className="ml-1 inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {t.adminSchools.inactiveBadge}
                        </span>
                      )}
                    </p>
                    <div className="flex shrink-0 gap-2">
                      <GameButton
                        variant="secondary"
                        size="sm"
                        id={`rename-school-${school.schoolId}`}
                        aria-label={formatMessage(t.adminSchools.renameAria, {
                          name: school.name,
                        })}
                        onClick={() =>
                          setEditing({ id: school.schoolId, name: school.name })
                        }
                      >
                        {t.adminSchools.renameBtn}
                      </GameButton>
                      <GameButton
                        variant="secondary"
                        size="sm"
                        aria-label={formatMessage(
                          school.active
                            ? t.adminSchools.deactivateAria
                            : t.adminSchools.activateAria,
                          { name: school.name },
                        )}
                        onClick={() => handleToggle(school)}
                      >
                        {school.active
                            ? t.adminInvite.deactivateBtn
                            : t.adminInvite.activateBtn}
                      </GameButton>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
