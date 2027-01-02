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
import { shouldUseServerAiProxy } from "@/lib/ai-proxy-client";
import { formatMessage } from "@/lib/i18n";
import {
  DEFAULT_GEMINI_IMAGE_MODEL,
  GEMINI_IMAGE_MODEL_OPTIONS,
  type GeminiImageModelId,
} from "@/lib/ai-providers";
import {
  MAX_MONTHLY_AI_LIMIT_USES,
  MAX_SCHOOL_NAME_CHARS,
  SchoolNameError,
  createSchool,
  normalizeMonthlyAiLimitUses,
  renameSchool,
  setSchoolActive,
  setSchoolAiSettings,
  sortSchools,
  type SchoolRecord,
} from "@/lib/schools-firestore";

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
  const [editingLimit, setEditingLimit] = useState<{
    id: string;
    value: string;
    enforceMonthlyAiHardLimit: boolean;
    allowAiRasterImages: boolean;
    monthlyAiImageLimit: string;
    aiRasterModel: GeminiImageModelId;
  } | null>(null);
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

  function closeLimitEditing(schoolId: string) {
    setEditingLimit(null);
    requestAnimationFrame(() =>
      document.getElementById(`limit-school-${schoolId}`)?.focus(),
    );
  }

  function handleSaveLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingLimit) return;
    const {
      id,
      value,
      enforceMonthlyAiHardLimit,
      allowAiRasterImages,
      monthlyAiImageLimit,
      aiRasterModel,
    } = editingLimit;
    const target = schools.find((s) => s.schoolId === id);
    let parsedLimit: number | null;
    let parsedImageLimit: number | null;
    try {
      parsedLimit = normalizeMonthlyAiLimitUses(value);
      parsedImageLimit = normalizeMonthlyAiLimitUses(monthlyAiImageLimit);
    } catch {
      onError(t.adminSchools.errMonthlyLimit);
      return;
    }
    void run(async () => {
      const saved = await setSchoolAiSettings(id, {
        monthlyAiLimitUses: parsedLimit,
        enforceMonthlyAiHardLimit,
        allowAiRasterImages,
        monthlyAiImageLimit: parsedImageLimit,
        aiRasterModel,
      });
      onChange((prev) =>
        prev.map((s) => (s.schoolId === id ? { ...s, ...saved } : s)),
      );
      closeLimitEditing(id);
      return formatMessage(t.adminSchools.aiSettingsSaved, {
        name: target?.name ?? id,
      });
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
                ) : editingLimit?.id === school.schoolId ? (
                  <form
                    onSubmit={handleSaveLimit}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") closeLimitEditing(school.schoolId);
                    }}
                    className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <Field
                      label={t.adminSchools.monthlyLimitLabel}
                      hint={t.adminSchools.monthlyLimitHint}
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={MAX_MONTHLY_AI_LIMIT_USES}
                          step={1}
                          autoFocus
                          placeholder={t.adminSchools.monthlyLimitPlaceholder}
                          value={editingLimit.value}
                          onChange={(e) =>
                            setEditingLimit({
                              ...editingLimit,
                              value: e.target.value,
                            })
                          }
                        />
                      )}
                    </Field>

                    {shouldUseServerAiProxy() && (
                      <label className="flex items-start gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                        <input
                          type="checkbox"
                          checked={editingLimit.enforceMonthlyAiHardLimit}
                          onChange={(e) =>
                            setEditingLimit({
                              ...editingLimit,
                              enforceMonthlyAiHardLimit: e.target.checked,
                            })
                          }
                          className="mt-0.5 h-4 w-4 accent-indigo-600"
                        />
                        <span>
                          {t.adminSchools.enforceHardLimitLabel}
                          <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">
                            {t.adminSchools.enforceHardLimitHint}
                          </span>
                        </span>
                      </label>
                    )}

                    <label className="flex items-start gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={editingLimit.allowAiRasterImages}
                        onChange={(e) =>
                          setEditingLimit({
                            ...editingLimit,
                            allowAiRasterImages: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-indigo-600"
                      />
                      <span>
                        {t.adminSchools.allowRasterLabel}
                        <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">
                          {t.adminSchools.allowRasterHint}
                        </span>
                      </span>
                    </label>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={t.adminSchools.rasterModelLabel}>
                        {(control) => (
                          <select
                            {...control}
                            value={editingLimit.aiRasterModel}
                            onChange={(e) =>
                              setEditingLimit({
                                ...editingLimit,
                                aiRasterModel: e.target
                                  .value as GeminiImageModelId,
                              })
                            }
                          >
                            {GEMINI_IMAGE_MODEL_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </Field>

                      <Field
                        label={t.adminSchools.monthlyImageLimitLabel}
                        hint={t.adminSchools.monthlyImageLimitHint}
                      >
                        {(control) => (
                          <input
                            {...control}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={MAX_MONTHLY_AI_LIMIT_USES}
                            step={1}
                            placeholder={
                              t.adminSchools.monthlyImageLimitPlaceholder
                            }
                            value={editingLimit.monthlyAiImageLimit}
                            onChange={(e) =>
                              setEditingLimit({
                                ...editingLimit,
                                monthlyAiImageLimit: e.target.value,
                              })
                            }
                          />
                        )}
                      </Field>
                    </div>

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
                        onClick={() => closeLimitEditing(school.schoolId)}
                      >
                        {t.adminInvite.cancelDeleteBtn}
                      </GameButton>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {school.name}{" "}
                        {!school.active && (
                          <span className="ml-1 inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {t.adminSchools.inactiveBadge}
                          </span>
                        )}
                      </p>
                      {school.monthlyAiLimitUses ? (
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {formatMessage(t.adminSchools.monthlyLimitBadge, {
                            limit: school.monthlyAiLimitUses,
                          })}
                          {school.enforceMonthlyAiHardLimit
                            ? ` · ${t.adminSchools.hardLimitActiveBadge}`
                            : ""}
                        </p>
                      ) : null}
                      {school.allowAiRasterImages ? (
                        <p className="mt-0.5 text-xs text-indigo-700 dark:text-indigo-300">
                          {formatMessage(t.adminSchools.rasterEnabledBadge, {
                            model:
                              school.aiRasterModel ?? DEFAULT_GEMINI_IMAGE_MODEL,
                          })}
                          {school.monthlyAiImageLimit
                            ? ` · ${formatMessage(t.adminSchools.rasterLimitBadge, {
                                limit: school.monthlyAiImageLimit,
                              })}`
                            : ""}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap shrink-0 gap-2">
                      <GameButton
                        variant="secondary"
                        size="sm"
                        id={`limit-school-${school.schoolId}`}
                        onClick={() =>
                          setEditingLimit({
                            id: school.schoolId,
                            value: school.monthlyAiLimitUses
                              ? String(school.monthlyAiLimitUses)
                              : "",
                            enforceMonthlyAiHardLimit:
                              school.enforceMonthlyAiHardLimit === true,
                            allowAiRasterImages:
                              school.allowAiRasterImages === true,
                            monthlyAiImageLimit: school.monthlyAiImageLimit
                              ? String(school.monthlyAiImageLimit)
                              : "",
                            aiRasterModel:
                              school.aiRasterModel ?? DEFAULT_GEMINI_IMAGE_MODEL,
                          })
                        }
                      >
                        {t.adminSchools.aiSettingsBtn}
                      </GameButton>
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
