"use client";

import { AdminAiUsagePanel } from "@/components/AdminAiUsagePanel";
import { AdminLibraryPanel } from "@/components/AdminLibraryPanel";
import { shouldUseServerAiProxy } from "@/lib/ai-proxy-client";
import { removeAuthorName } from "@/lib/library-moderation";
import { isLibraryEnabled } from "@/lib/school-library";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { AdminSchoolsPanel } from "@/components/AdminSchoolsPanel";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import { TeacherSchoolsEditor } from "@/components/TeacherSchoolsEditor";
import { TeacherPageHeader } from "@/components/TeacherPageHeader";
import {
  ArrowLeftIcon,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  RotateCcwIcon,
  PageShell,
} from "@/components/ui";
import {
  AdminInviteDomainError,
  AiKeyDomainError,
  checkIsAdmin,
  createAiKey,
  createTeacherAccountAsAdmin,
  deleteAiKey,
  deleteTeacherAccountAsAdmin,
  getTeacherInviteStatus,
  inviteTeacherByEmailAsAdmin,
  isInvite24hFunctionsEnabled,
  listAllAiKeysForAdmin,
  listTeachersForAdmin,
  replaceSchoolAiKey,
  resendTeacherInviteLink,
  sendTeacherPasswordReset,
  setTeacherActiveStatus,
  toggleAiKeyActive,
  type AdminAiKeyRecord,
  type AdminAiKeyScope,
  type AdminTeacherRecord,
} from "@/lib/admin-firestore";
import {
  aggregateMonthlyAiUsage,
  getCurrentUsageMonth,
  listMonthlyAiUsageForAdmin,
  type AiUsageRecord,
} from "@/lib/ai-usage-firestore";
import {
  GEMINI_MODEL_OPTIONS,
  NVIDIA_MODEL_OPTIONS,
  getDefaultModelForProvider,
  resolveNvidiaProxyEndpoint,
  type AiProviderId,
} from "@/lib/ai-providers";
import { isStaticExportMode } from "@/lib/client-ingest";
import { translateFirebaseAuthError } from "@/lib/firebase-auth-shared";
import { formatMessage } from "@/lib/i18n";
import {
  listSchoolsForAdmin,
  normalizeForSearch,
  type SchoolRecord,
} from "@/lib/schools-firestore";
import { toUserMessage } from "@/lib/user-message";

type AdminTab = "teachers" | "schools" | "ai_keys" | "ai_usage" | "library";
type TeacherProvisionMode = "invite" | "manual";

function maskApiKey(key: string): string {
  if (key.length <= 10) return "••••••••";
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

export function AdminClient() {
  const { user, loading } = useAuth();
  const { locale, t } = useLocale();
  const invite24hEnabled = isInvite24hFunctionsEnabled();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<AdminTab>("teachers");

  const [teachers, setTeachers] = useState<AdminTeacherRecord[]>([]);
  const [teachersCursor, setTeachersCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [loadingMoreTeachers, setLoadingMoreTeachers] = useState(false);
  const [teacherSearch, setTeacherSearch] = useState("");
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [schoolsFailed, setSchoolsFailed] = useState(false);
  const [aiKeys, setAiKeys] = useState<AdminAiKeyRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingResendTarget, setPendingResendTarget] =
    useState<AdminTeacherRecord | null>(null);
  const [generatedInviteLink, setGeneratedInviteLink] = useState<{
    email: string;
    url: string;
    emailSent: boolean;
  } | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [keyFieldError, setKeyFieldError] = useState<
    "teacher" | "school" | "confirm" | "model" | null
  >(null);
  const [teacherToDelete, setTeacherToDelete] =
    useState<AdminTeacherRecord | null>(null);
  const [keyToDelete, setKeyToDelete] = useState<AdminAiKeyRecord | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  // Teacher invite / manual create form
  const [teacherMode, setTeacherMode] =
    useState<TeacherProvisionMode>("invite");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitingTeacher, setInvitingTeacher] = useState(false);
  const [resendingUid, setResendingUid] = useState<string | null>(null);

  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPassword, setTeacherPassword] = useState("");
  const [creatingTeacher, setCreatingTeacher] = useState(false);

  // Create AI key form
  const [keyLabel, setKeyLabel] = useState("");
  const [keyProvider, setKeyProvider] = useState<AiProviderId>("gemini");
  const [keyModel, setKeyModel] = useState("gemini-3.5-flash-lite");
  const [customModel, setCustomModel] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [keyScope, setKeyScope] = useState<AdminAiKeyScope>("all_teachers");
  const [assignedTeacherUid, setAssignedTeacherUid] = useState("");
  const [assignedSchoolId, setAssignedSchoolId] = useState("");
  const [confirmSchoolProject, setConfirmSchoolProject] = useState(false);
  const [keyIsFallback, setKeyIsFallback] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  // Replace school AI key dialog
  const [replaceTarget, setReplaceTarget] = useState<AdminAiKeyRecord | null>(null);
  const [replaceSecret, setReplaceSecret] = useState("");
  const [replaceLabel, setReplaceLabel] = useState("");
  const [replaceConfirm, setReplaceConfirm] = useState(false);
  const [replacingKey, setReplacingKey] = useState(false);
  const [replaceError, setReplaceError] = useState<string | null>(null);

  // Monthly AI usage dashboard
  const [usageMonth, setUsageMonth] = useState(() => getCurrentUsageMonth());
  const [currentMonthUsageRecords, setCurrentMonthUsageRecords] = useState<
    AiUsageRecord[] | null
  >(null);
  const [usageRecords, setUsageRecords] = useState<AiUsageRecord[] | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [usageFailed, setUsageFailed] = useState(false);

  const resolveAdminErrorMessage = useCallback(
    (err: unknown): string => {
      if (err instanceof AdminInviteDomainError) {
        switch (err.reason) {
          case "invalid_email":
            return t.adminInvite.errInvalidEmail;
          case "resend_rate_limited":
            return formatMessage(t.adminInvite.errResendRateLimited, {
              minutes: err.retryMinutes ?? 5,
            });
          case "already_completed":
            return t.adminInvite.errAlreadyCompleted;
          case "permission_denied":
          case "unauthenticated":
            return t.adminInvite.errPermissionDenied;
          case "cannot_delete_self":
            return t.adminInvite.errCannotDeleteSelf;
          case "functions_required_for_delete":
            return t.adminInvite.errFunctionsRequiredForDelete;
          default:
            return t.errors.generic;
        }
      }
      const code = (err as { code?: unknown } | null)?.code;
      if (!String(code ?? "").startsWith("auth/")) {
        return toUserMessage(err, t.errors.generic, locale);
      }
      return translateFirebaseAuthError(err, locale);
    },
    [locale, t.adminInvite, t.errors.generic],
  );

  const loadErrorState = (
    <ErrorState
      layout="inline"
      heading="h3"
      title={t.adminInvite.loadError}
      description={t.errors.checkConnection}
      actions={
        <GameButton
          variant="secondary"
          leftIcon={<RotateCcwIcon />}
          onClick={() => void loadAdminData()}
        >
          {t.common.retry}
        </GameButton>
      }
    />
  );

  const [loadFailed, setLoadFailed] = useState(false);
  const loadUsageForMonth = useCallback(async (targetMonth: string) => {
    setLoadingUsage(true);
    setUsageFailed(false);
    try {
      const records = await listMonthlyAiUsageForAdmin(targetMonth);
      setUsageRecords(records);
      if (targetMonth === getCurrentUsageMonth()) {
        setCurrentMonthUsageRecords(records);
      }
    } catch {
      setUsageFailed(true);
      setUsageRecords(null);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setLoadingData(true);
    setLoadFailed(false);
    const activeCurrentMonth = getCurrentUsageMonth();
    try {
      const [teacherPage, keyList, schoolList, currentUsage] = await Promise.all([
        listTeachersForAdmin(),
        listAllAiKeysForAdmin(),
        // Schools and usage failing must not hide teachers and keys.
        listSchoolsForAdmin().catch(() => null),
        listMonthlyAiUsageForAdmin(activeCurrentMonth).catch(() => null),
      ]);
      setTeachers(teacherPage.teachers);
      setTeachersCursor(teacherPage.nextCursor);
      setSchools(schoolList ?? []);
      setSchoolsFailed(schoolList === null);
      setAiKeys(keyList);
      setCurrentMonthUsageRecords(currentUsage);
      if (usageMonth === activeCurrentMonth) {
        setUsageRecords(currentUsage);
        setUsageFailed(currentUsage === null);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoadingData(false);
    }
  }, [usageMonth]);

  useEffect(() => {
    if (!isAdmin || loadingData) return;
    if (usageMonth === getCurrentUsageMonth() && currentMonthUsageRecords !== null) {
      setUsageRecords(currentMonthUsageRecords);
      setUsageFailed(false);
      return;
    }
    void loadUsageForMonth(usageMonth);
  }, [currentMonthUsageRecords, isAdmin, loadUsageForMonth, loadingData, usageMonth]);

  const currentMonthSummary = useMemo(() => {
    if (!currentMonthUsageRecords) return null;
    return aggregateMonthlyAiUsage(
      getCurrentUsageMonth(),
      currentMonthUsageRecords,
      schools,
      teachers,
    );
  }, [currentMonthUsageRecords, schools, teachers]);

  const selectedMonthSummary = useMemo(() => {
    if (!usageRecords) return null;
    return aggregateMonthlyAiUsage(usageMonth, usageRecords, schools, teachers);
  }, [schools, teachers, usageMonth, usageRecords]);

  async function handleLoadMoreTeachers() {
    if (!teachersCursor || loadingMoreTeachers) return;
    setErrorMsg(null);
    setLoadingMoreTeachers(true);
    try {
      const page = await listTeachersForAdmin(teachersCursor);
      setTeachers((prev) => {
        const known = new Set(prev.map((item) => item.uid));
        return [
          ...prev,
          ...page.teachers.filter((item) => !known.has(item.uid)),
        ];
      });
      setTeachersCursor(page.nextCursor);
      if (!page.nextCursor) {
        // The button is about to disappear; keep keyboard focus in the list.
        document.getElementById("teacher-search")?.focus();
      }
    } catch {
      setErrorMsg(t.adminInvite.loadError);
    } finally {
      setLoadingMoreTeachers(false);
    }
  }

  useEffect(() => {
    if (loading) return;
    if (!user?.uid) {
      setIsAdmin(false);
      setCheckingAdmin(false);
      return;
    }

    let cancelled = false;
    setCheckingAdmin(true);
    void checkIsAdmin(user.uid)
      .then((ok) => {
        if (cancelled) return;
        setIsAdmin(ok);
        setCheckingAdmin(false);
        if (ok) {
          void loadAdminData();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsAdmin(false);
          setCheckingAdmin(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadAdminData, loading, user?.uid]);

  async function handleInviteTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || invitingTeacher) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingResendTarget(null);
    setGeneratedInviteLink(null);
    setCopiedInviteLink(false);
    setInvitingTeacher(true);
    try {
      const result = await inviteTeacherByEmailAsAdmin(user.uid, {
        email: inviteEmail,
        locale,
      });
      if (result.status === "invited") {
        setTeachers((prev) => [result.teacher, ...prev]);
        setInviteEmail("");
        if (result.inviteLink) {
          setGeneratedInviteLink({
            email: result.teacher.email,
            url: result.inviteLink,
            emailSent: result.emailSent,
          });
        }
        setSuccessMsg(
          result.usedFallback
            ? formatMessage(t.adminInvite.inviteSuccessFallback, {
                email: result.teacher.email,
              })
            : result.emailSent
              ? formatMessage(t.adminInvite.inviteSuccess, {
                  email: result.teacher.email,
                })
              : formatMessage(t.adminInvite.inviteSuccessManualNotice, {
                  email: result.teacher.email,
                }),
        );
      } else if (result.status === "already_pending") {
        setPendingResendTarget(result.teacher);
        setErrorMsg(
          formatMessage(t.adminInvite.inviteAlreadyPending, {
            email: result.teacher.email,
          }),
        );
      } else {
        setErrorMsg(
          formatMessage(t.adminInvite.inviteAlreadyCompleted, {
            email: result.teacher?.email ?? inviteEmail.trim().toLowerCase(),
          }),
        );
      }
    } catch (err) {
      setErrorMsg(resolveAdminErrorMessage(err));
    } finally {
      setInvitingTeacher(false);
    }
  }

  async function handleResendInvite(teacher: AdminTeacherRecord) {
    if (resendingUid) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setGeneratedInviteLink(null);
    setCopiedInviteLink(false);
    setResendingUid(teacher.uid);
    try {
      const res = await resendTeacherInviteLink(teacher, { locale });
      setPendingResendTarget(null);
      if (res.teacher) {
        const updatedTeacher = res.teacher;
        setTeachers((prev) =>
          prev.map((item) =>
            item.uid === teacher.uid
              ? { ...updatedTeacher, schoolIds: item.schoolIds }
              : item,
          ),
        );
      } else if (res.usedFallback) {
        const nowIso = new Date().toISOString();
        setTeachers((prev) =>
          prev.map((item) =>
            item.uid === teacher.uid ? { ...item, invitedAtIso: nowIso } : item,
          ),
        );
      }
      if (res.inviteLink) {
        setGeneratedInviteLink({
          email: teacher.email,
          url: res.inviteLink,
          emailSent: res.emailSent,
        });
      }
      setSuccessMsg(
        res.usedFallback
          ? formatMessage(t.adminInvite.resendSuccess1h, {
              email: teacher.email,
            })
          : res.emailSent
            ? formatMessage(t.adminInvite.resendSuccess, {
                email: teacher.email,
              })
            : formatMessage(t.adminInvite.resendSuccessManualNotice, {
                email: teacher.email,
              }),
      );
    } catch (err) {
      setErrorMsg(resolveAdminErrorMessage(err));
    } finally {
      setResendingUid(null);
    }
  }

  async function handleCopyInviteLink() {
    if (!generatedInviteLink?.url) return;
    try {
      await navigator.clipboard?.writeText(generatedInviteLink.url);
      setCopiedInviteLink(true);
    } catch {
      setCopiedInviteLink(false);
    }
  }

  async function handleCreateTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || creatingTeacher) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingResendTarget(null);
    setGeneratedInviteLink(null);
    setCreatingTeacher(true);
    try {
      const created = await createTeacherAccountAsAdmin(user.uid, {
        displayName: teacherName,
        email: teacherEmail,
        password: teacherPassword,
      });
      setTeachers((prev) => [created, ...prev]);
      setTeacherName("");
      setTeacherEmail("");
      setTeacherPassword("");
      setSuccessMsg(
        formatMessage(t.adminInvite.manualSuccess, {
          name: created.displayName,
          email: created.email,
        }),
      );
    } catch (err) {
      setErrorMsg(resolveAdminErrorMessage(err));
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleToggleTeacher(teacher: AdminTeacherRecord) {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const next = !teacher.active;
      await setTeacherActiveStatus(teacher.uid, next);
      setTeachers((prev) =>
        prev.map((item) =>
          item.uid === teacher.uid ? { ...item, active: next } : item,
        ),
      );
    } catch (err) {
      setErrorMsg(
        err instanceof AdminInviteDomainError
          ? resolveAdminErrorMessage(err)
          : t.adminInvite.toggleStatusError,
      );
    }
  }

  async function handleDeleteTeacher(teacher: AdminTeacherRecord) {
    if (deletingUid) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeletingUid(teacher.uid);
    try {
      // The name leaves the libraries first; no deletion if that fails.
      let restoreName: (() => Promise<void>) | null = null;
      if (isLibraryEnabled()) {
        try {
          restoreName = await removeAuthorName(teacher.uid);
        } catch {
          setErrorMsg(t.library.removeNameFailed);
          return;
        }
      }
      try {
        await deleteTeacherAccountAsAdmin(teacher.uid);
      } catch (err) {
        if (restoreName) {
          try {
            await restoreName();
          } catch {
            setErrorMsg(t.library.restoreNameFailed);
            return;
          }
        }
        throw err;
      }
      setTeachers((prev) => prev.filter((item) => item.uid !== teacher.uid));
      if (pendingResendTarget?.uid === teacher.uid) {
        setPendingResendTarget(null);
      }
      if (generatedInviteLink?.email === teacher.email) {
        setGeneratedInviteLink(null);
      }
      setSuccessMsg(
        formatMessage(t.adminInvite.deleteSuccess, { email: teacher.email }),
      );
    } catch (err) {
      setErrorMsg(
        err instanceof AdminInviteDomainError
          ? resolveAdminErrorMessage(err)
          : t.adminInvite.deleteError,
      );
    } finally {
      setDeletingUid(null);
      setTeacherToDelete(null);
    }
  }

  async function handleResetTeacherPassword(email: string) {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await sendTeacherPasswordReset(email);
      setSuccessMsg(
        formatMessage(t.adminInvite.resetPasswordSuccess, { email }),
      );
    } catch (err) {
      setErrorMsg(translateFirebaseAuthError(err, locale));
    }
  }

  const resolveKeyErrorMessage = useCallback(
    (err: unknown): string => {
      if (err instanceof AiKeyDomainError) {
        switch (err.reason) {
          case "school_required":
            return t.adminAiKeys.errSchoolRequired;
          case "school_already_has_active_key":
            return t.adminAiKeys.errSchoolAlreadyActive;
          case "duplicate_school_api_key":
            return t.adminAiKeys.errDuplicateSchoolKey;
          default:
            return t.adminAiKeys.errSave;
        }
      }
      return toUserMessage(err, t.adminAiKeys.errSave, locale);
    },
    [locale, t.adminAiKeys],
  );

  async function handleCreateAiKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || creatingKey) return;

    setErrorMsg(null);
    setKeyFieldError(null);
    setSuccessMsg(null);

    if (keyScope === "teacher" && !assignedTeacherUid) {
      setKeyFieldError("teacher");
      return;
    }

    if (keyScope === "school") {
      if (!assignedSchoolId) {
        setKeyFieldError("school");
        return;
      }
      if (!confirmSchoolProject) {
        setKeyFieldError("confirm");
        return;
      }
    }

    const resolvedModel =
      keyModel === "__custom__" ? customModel.trim() : keyModel;
    if (!resolvedModel) {
      setKeyFieldError("model");
      return;
    }

    setCreatingKey(true);
    try {
      const created = await createAiKey(user.uid, {
        label: keyLabel,
        provider: keyProvider,
        model: resolvedModel,
        apiKey: keySecret,
        scope: keyScope,
        assignedToUid: keyScope === "teacher" ? assignedTeacherUid : null,
        schoolId: keyScope === "school" ? assignedSchoolId : null,
        isFallback: keyIsFallback,
      });
      setAiKeys((prev) => [created, ...prev]);
      setKeyLabel("");
      setKeySecret("");
      setCustomModel("");
      setConfirmSchoolProject(false);
      setKeyIsFallback(false);
      setSuccessMsg(
        formatMessage(t.adminAiKeys.created, { label: created.label }),
      );
    } catch (err) {
      setErrorMsg(resolveKeyErrorMessage(err));
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleReplaceSchoolKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || !replaceTarget || replacingKey) return;

    setReplaceError(null);
    if (!replaceConfirm) {
      setReplaceError(t.adminAiKeys.errProjectConfirmRequired);
      return;
    }

    setReplacingKey(true);
    try {
      const created = await replaceSchoolAiKey(user.uid, replaceTarget.keyId, {
        label: replaceLabel.trim() || replaceTarget.label,
        provider: replaceTarget.provider,
        model: replaceTarget.model,
        apiKey: replaceSecret,
      });
      setAiKeys((prev) => [
        created,
        ...prev.map((k) =>
          k.keyId === replaceTarget.keyId ? { ...k, active: false } : k,
        ),
      ]);
      const schoolName =
        schools.find((s) => s.schoolId === replaceTarget.schoolId)?.name ??
        replaceTarget.schoolId ??
        "";
      setReplaceTarget(null);
      setReplaceSecret("");
      setReplaceLabel("");
      setReplaceConfirm(false);
      setSuccessMsg(
        formatMessage(t.adminAiKeys.replaced, { school: schoolName }),
      );
    } catch (err) {
      setReplaceError(resolveKeyErrorMessage(err));
    } finally {
      setReplacingKey(false);
    }
  }

  async function handleToggleKey(item: AdminAiKeyRecord) {
    setErrorMsg(null);
    try {
      const next = !item.active;
      await toggleAiKeyActive(item.keyId, next);
      setAiKeys((prev) =>
        prev.map((k) => (k.keyId === item.keyId ? { ...k, active: next } : k)),
      );
    } catch (err) {
      setErrorMsg(
        err instanceof AiKeyDomainError
          ? resolveKeyErrorMessage(err)
          : t.adminAiKeys.errToggle,
      );
    }
  }

  async function handleDeleteKey(keyId: string) {
    setErrorMsg(null);
    try {
      await deleteAiKey(keyId);
      setAiKeys((prev) => prev.filter((k) => k.keyId !== keyId));
    } catch {
      setErrorMsg(t.adminAiKeys.errDelete);
    }
  }

  if (loading || checkingAdmin) {
    return (
      <LoadingState layout="page" label={t.adminInvite.checkingPermissions} />
    );
  }

  if (!user || !isAdmin) {
    return (
      <ErrorState
        layout="page"
        title={t.adminInvite.restrictedTitle}
        description={t.adminInvite.restrictedDesc}
        actions={
          <GameButton variant="primary" href="/" leftIcon={<ArrowLeftIcon />}>
            {t.adminInvite.backHome}
          </GameButton>
        }
      />
    );
  }

  const searchKey = normalizeForSearch(teacherSearch);
  const visibleTeachers = teachers.filter((item) =>
    normalizeForSearch(`${item.displayName} ${item.email}`).includes(searchKey),
  );

  return (
    <PageShell>
      <TeacherPageHeader
        className="mb-6 sm:mb-8"
        eyebrow={
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
              {t.adminInvite.panelBadge}
            </span>
        }
        title={t.adminInvite.panelTitle}
        subtitle={t.adminInvite.panelSubtitle}
      />

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          <span>{errorMsg}</span>
          {pendingResendTarget && (
            <GameButton
              variant="secondary"
              size="sm"
              loading={resendingUid === pendingResendTarget.uid}
              onClick={() => void handleResendInvite(pendingResendTarget)}
              className="shrink-0"
            >
              {resendingUid === pendingResendTarget.uid
                  ? t.adminInvite.resendingBtn
                  : t.adminInvite.resendBtn}
            </GameButton>
          )}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          <p>{successMsg}</p>
          {generatedInviteLink && (
            <div className="mt-3 rounded-lg border border-emerald-300/70 bg-white/80 p-3 dark:border-emerald-800 dark:bg-slate-950/60">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field label={t.adminInvite.copyLinkLabel} className="flex-1">
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      readOnly
                      value={generatedInviteLink.url}
                      onFocus={(e) => e.currentTarget.select()}
                      className={`${control.className} font-mono`}
                    />
                  )}
                </Field>
                <GameButton
                  variant="primary"
                  size="sm"
                  onClick={() => void handleCopyInviteLink()}
                  className="shrink-0"
                >
                  {copiedInviteLink
                      ? t.adminInvite.copyLinkCopied
                      : t.adminInvite.copyLinkBtn}
                </GameButton>
              </div>
            </div>
          )}
        </div>
      )}

      {currentMonthSummary &&
        (currentMonthSummary.alerts.length > 0 ||
          currentMonthSummary.imageAlerts.length > 0) && (
        <div
          role="status"
          className="mb-6 rounded-card border border-warning bg-surface p-4 shadow-card"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-content">
                {t.adminAiUsage.alertBannerTitle}
              </p>
              <ul className="mt-1 space-y-1 text-xs text-content-muted">
                {currentMonthSummary.alerts.map((alert) => (
                  <li key={alert.schoolId}>
                    {formatMessage(
                      alert.alertLevel === "limit_100"
                        ? t.adminAiUsage.alert100Item
                        : t.adminAiUsage.alert80Item,
                      {
                        school: alert.schoolName,
                        uses: alert.uses,
                        limit: alert.monthlyAiLimitUses ?? 0,
                        percent: alert.percentOfLimit ?? 0,
                      },
                    )}
                  </li>
                ))}
                {currentMonthSummary.imageAlerts.map((alert) => (
                  <li key={`img-${alert.schoolId}`}>
                    {formatMessage(
                      alert.imageAlertLevel === "limit_100"
                        ? t.adminAiUsage.alertImage100Item
                        : t.adminAiUsage.alertImage80Item,
                      {
                        school: alert.schoolName,
                        uses: alert.imageUses,
                        limit: alert.monthlyAiImageLimit ?? 0,
                        percent: alert.imagePercentOfLimit ?? 0,
                      },
                    )}
                  </li>
                ))}
              </ul>
            </div>
            {tab !== "ai_usage" && (
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() => setTab("ai_usage")}
                className="shrink-0"
              >
                {t.adminAiUsage.viewUsageBtn}
              </GameButton>
            )}
          </div>
        </div>
      )}

      <div
        role="tablist"
        aria-label={t.adminInvite.tabsAria}
        className="mb-6 flex w-full flex-wrap sm:w-auto sm:inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "teachers"}
          onClick={() => setTab("teachers")}
          className={`min-h-[44px] flex-1 sm:flex-initial rounded-lg px-1.5 sm:px-4 py-2 text-sm font-semibold transition ${
            tab === "teachers"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}
        >
          {formatMessage(t.adminInvite.tabTeachers, {
            count: `${teachers.length}${teachersCursor ? "+" : ""}`,
          })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "schools"}
          onClick={() => setTab("schools")}
          className={`min-h-[44px] flex-1 sm:flex-initial rounded-lg px-1.5 sm:px-4 py-2 text-sm font-semibold transition ${
            tab === "schools"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}
        >
          {formatMessage(t.adminSchools.tab, { count: schools.length })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ai_keys"}
          onClick={() => setTab("ai_keys")}
          className={`min-h-[44px] flex-1 sm:flex-initial rounded-lg px-1.5 sm:px-4 py-2 text-sm font-semibold transition ${
            tab === "ai_keys"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}
        >
          {formatMessage(t.adminInvite.tabAiKeys, { count: aiKeys.length })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ai_usage"}
          onClick={() => setTab("ai_usage")}
          className={`min-h-[44px] flex-1 sm:flex-initial rounded-lg px-1.5 sm:px-4 py-2 text-sm font-semibold transition ${
            tab === "ai_usage"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}
        >
          {t.adminAiUsage.tab}
        </button>
        {isLibraryEnabled() && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "library"}
            onClick={() => setTab("library")}
            className={`min-h-[44px] flex-1 sm:flex-initial rounded-lg px-1.5 sm:px-4 py-2 text-sm font-semibold transition ${
              tab === "library"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            {t.library.title}
          </button>
        )}
      </div>

      {tab === "teachers" ? (
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <div
              role="tablist"
              aria-label={t.adminInvite.modeTabsAria}
              className="mb-4 flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={teacherMode === "invite"}
                onClick={() => {
                  setTeacherMode("invite");
                  setErrorMsg(null);
                  setPendingResendTarget(null);
                  setGeneratedInviteLink(null);
                }}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  teacherMode === "invite"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {t.adminInvite.modeInviteTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={teacherMode === "manual"}
                onClick={() => {
                  setTeacherMode("manual");
                  setErrorMsg(null);
                  setPendingResendTarget(null);
                  setGeneratedInviteLink(null);
                }}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  teacherMode === "manual"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {t.adminInvite.modeManualTab}
              </button>
            </div>

            {teacherMode === "invite" ? (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.adminInvite.inviteTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {invite24hEnabled
                    ? t.adminInvite.inviteDescription
                    : t.adminInvite.inviteDescription1h}
                </p>
                <form onSubmit={handleInviteTeacher} className="mt-5 space-y-4">
                  <Field
                    id="invite-teacher-email"
                    label={t.adminInvite.inviteEmailLabel}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder={t.adminInvite.inviteEmailPlaceholder}
                      />
                    )}
                  </Field>

                  <GameButton
                    variant="primary"
                    loading={invitingTeacher}
                    type="submit"
                    disabled={invitingTeacher}
                    className="w-full"
                  >
                    {invitingTeacher
                        ? t.adminInvite.inviteSubmitBusy
                        : t.adminInvite.inviteSubmitIdle}
                  </GameButton>
                </form>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.adminInvite.manualTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {t.adminInvite.manualDescription}
                </p>
                <form onSubmit={handleCreateTeacher} className="mt-5 space-y-4">
                  <Field
                    id="new-teacher-name"
                    label={t.adminInvite.manualNameLabel}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="text"
                        required
                        maxLength={120}
                        value={teacherName}
                        onChange={(e) => setTeacherName(e.target.value)}
                        placeholder={t.adminInvite.manualNamePlaceholder}
                      />
                    )}
                  </Field>

                  <Field
                    id="new-teacher-email"
                    label={t.adminInvite.manualEmailLabel}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="email"
                        required
                        value={teacherEmail}
                        onChange={(e) => setTeacherEmail(e.target.value)}
                        placeholder={t.adminInvite.manualEmailPlaceholder}
                      />
                    )}
                  </Field>

                  <Field
                    id="new-teacher-password"
                    label={t.adminInvite.manualPasswordLabel}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="password"
                        required
                        minLength={6}
                        value={teacherPassword}
                        onChange={(e) => setTeacherPassword(e.target.value)}
                        placeholder={t.adminInvite.manualPasswordPlaceholder}
                      />
                    )}
                  </Field>

                  <GameButton
                    variant="primary"
                    loading={creatingTeacher}
                    type="submit"
                    disabled={creatingTeacher}
                    className="w-full"
                  >
                    {creatingTeacher
                        ? t.adminInvite.manualSubmitBusy
                        : t.adminInvite.manualSubmitIdle}
                  </GameButton>
                </form>
              </>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.adminInvite.listTitle}
              </h2>
              <GameButton
                variant="ghost"
                size="sm"
                onClick={() => void loadAdminData()}
              >
                {t.adminInvite.refreshBtn}
              </GameButton>
            </div>

            {teachers.length > 0 && (
              <div className="mt-4">
                <Field id="teacher-search" label={t.adminSchools.searchLabel}>
                  {(control) => (
                    <input
                      {...control}
                      type="search"
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                    />
                  )}
                </Field>
                <p
                  role="status"
                  className="mt-1 text-xs text-slate-600 dark:text-slate-400"
                >
                  {searchKey &&
                    formatMessage(
                      teachersCursor
                        ? t.adminSchools.searchPartial
                        : t.adminSchools.searchComplete,
                      {
                        found: visibleTeachers.length,
                        total: teachers.length,
                      },
                    )}
                </p>
              </div>
            )}

            {schoolsFailed && (
              <p className="mt-2 text-xs text-red-800 dark:text-red-200">
                {t.adminSchools.loadError}
              </p>
            )}

            {loadingData ? (
              <LoadingState layout="inline" label={t.adminInvite.loadingList} />
            ) : loadFailed ? (
              loadErrorState
            ) : teachers.length === 0 ? (
              <EmptyState
                layout="inline"
                heading="h3"
                title={t.adminInvite.emptyList}
                description={t.adminInvite.emptyListHint}
              />
            ) : (
              <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {visibleTeachers.map((teacher) => {
                  const inviteStatus = getTeacherInviteStatus(teacher);
                  const isSelf = teacher.uid === user.uid;
                  return (
                    <li key={teacher.uid} className="py-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {teacher.displayName ||
                                teacher.email ||
                                t.adminInvite.pendingNameFallback}
                            </p>
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                teacher.active
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                  : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {teacher.active
                                ? t.adminInvite.statusActive
                                : t.adminInvite.statusInactive}
                            </span>
                            {inviteStatus.kind === "completed" ? (
                              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {t.adminInvite.statusCompleted}
                              </span>
                            ) : (
                              <>
                                <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                                  {t.adminInvite.pendingBadge}
                                </span>
                                {inviteStatus.kind === "expired" && (
                                  <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
                                    {t.adminInvite.statusExpired}
                                  </span>
                                )}
                                {inviteStatus.kind === "expiring_hours" && (
                                  <span className="inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                                    {formatMessage(t.adminInvite.expiresInHours, {
                                      hours: inviteStatus.hours,
                                    })}
                                  </span>
                                )}
                                {inviteStatus.kind === "expiring_minutes" && (
                                  <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                                    {formatMessage(
                                      t.adminInvite.expiresInMinutes,
                                      { minutes: inviteStatus.minutes },
                                    )}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                            {teacher.email}
                          </p>
                        </div>
                        <div className="flex flex-wrap shrink-0 items-center gap-2">
                          {teacher.email && !teacher.onboardingCompleted && (
                            <GameButton
                              variant="secondary"
                              accent="indigo"
                              size="sm"
                              loading={resendingUid === teacher.uid}
                              disabled={resendingUid === teacher.uid}
                              onClick={() => void handleResendInvite(teacher)}
                            >
                              {resendingUid === teacher.uid
                                  ? t.adminInvite.resendingBtn
                                  : t.adminInvite.resendBtn}
                            </GameButton>
                          )}
                          {teacher.email && teacher.onboardingCompleted && (
                            <GameButton
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                void handleResetTeacherPassword(teacher.email)
                              }
                            >
                              {t.adminInvite.resetPasswordBtn}
                            </GameButton>
                          )}
                          <GameButton
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleToggleTeacher(teacher)}
                          >
                            {teacher.active
                                ? t.adminInvite.deactivateBtn
                                : t.adminInvite.activateBtn}
                          </GameButton>
                          {invite24hEnabled &&
                            !isSelf &&
                            (
                              <GameButton
                                variant="danger"
                                size="sm"
                                onClick={() => setTeacherToDelete(teacher)}
                              >
                                {t.adminInvite.deleteBtn}
                              </GameButton>
                            )}
                        </div>
                      </div>
                      {!schoolsFailed && (
                        <TeacherSchoolsEditor
                          teacher={teacher}
                          schools={schools}
                          onLinkChange={(schoolId, linked) =>
                            setTeachers((prev) =>
                              prev.map((item) =>
                                item.uid === teacher.uid
                                  ? {
                                      ...item,
                                      schoolIds: linked
                                        ? [...item.schoolIds, schoolId]
                                        : item.schoolIds.filter(
                                            (id) => id !== schoolId,
                                          ),
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {teachersCursor && !loadingData && (
              <GameButton
                variant="secondary"
                loading={loadingMoreTeachers}
                disabled={loadingMoreTeachers}
                onClick={() => void handleLoadMoreTeachers()}
                className="mt-4 w-full"
              >
                {loadingMoreTeachers
                    ? t.adminInvite.loadingList
                    : t.adminSchools.loadMoreBtn}
              </GameButton>
            )}
          </section>
        </div>
      ) : tab === "library" ? (
        <AdminLibraryPanel
          schools={schools}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      ) : tab === "schools" ? (
        <AdminSchoolsPanel
          adminUid={user.uid}
          schools={schools}
          loading={loadingData}
          loadFailed={schoolsFailed}
          onChange={setSchools}
          onReload={() => void loadAdminData()}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      ) : tab === "ai_usage" ? (
        <AdminAiUsagePanel
          month={usageMonth}
          onMonthChange={setUsageMonth}
          summary={selectedMonthSummary}
          loading={loadingUsage || loadingData}
          loadFailed={usageFailed}
          onReload={() => void loadUsageForMonth(usageMonth)}
        />
      ) : (
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.adminAiKeys.newTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {t.adminAiKeys.newDescription}
            </p>
            <form onSubmit={handleCreateAiKey} className="mt-5 space-y-4">
              <Field
                id="ai-key-provider"
                label={t.adminAiKeys.providerLabel}
              >
                {(control) => (
                  <select
                    {...control}
                    value={keyProvider}
                    onChange={(e) => {
                      const nextProvider: AiProviderId =
                      e.target.value === "nvidia_nim" ? "nvidia_nim" : "gemini";
                      setKeyProvider(nextProvider);
                      setKeyModel(getDefaultModelForProvider(nextProvider));
                      setCustomModel("");
                    }}
                  >
                    <option value="gemini">{t.adminAiKeys.providerGemini}</option>
                    <option value="nvidia_nim">{t.adminAiKeys.providerNvidia}</option>
                  </select>
                )}
              </Field>

              {keyProvider === "nvidia_nim" &&
                !resolveNvidiaProxyEndpoint(isStaticExportMode()) && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                  >
                      {t.adminAiKeys.nvidiaCorsBefore}
                      <code>next start</code>
                      {t.adminAiKeys.nvidiaCorsAfter}{" "}
                    <code>NEXT_PUBLIC_NVIDIA_PROXY_URL</code>.
                  </p>
                )}

              <Field id="ai-key-label" label={t.adminAiKeys.labelLabel}>
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    required
                    maxLength={120}
                    value={keyLabel}
                    onChange={(e) => setKeyLabel(e.target.value)}
                    placeholder={
                      keyProvider === "nvidia_nim"
                        ? t.adminAiKeys.labelPlaceholderNvidia
                        : t.adminAiKeys.labelPlaceholderGemini
                    }
                  />
                )}
              </Field>

              <div>
                <Field
                  id="ai-key-model"
                  label={
                    keyProvider === "nvidia_nim"
                      ? t.adminAiKeys.modelLabelNvidia
                      : t.adminAiKeys.modelLabelGemini
                  }
                >
                  {(control) => (
                    <select
                      {...control}
                      value={keyModel}
                      onChange={(e) => setKeyModel(e.target.value)}
                    >
                      {(keyProvider === "nvidia_nim"
                          ? NVIDIA_MODEL_OPTIONS
                          : GEMINI_MODEL_OPTIONS
                      ).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="__custom__">{t.adminAiKeys.modelCustomOption}</option>
                    </select>
                  )}
                </Field>
                {keyModel === "__custom__" && (
                  <Field
                    label={t.adminAiKeys.modelCustomLabel}
                    error={
                      keyFieldError === "model"
                        ? t.adminAiKeys.errModelRequired
                        : null
                    }
                    labelHidden
                    className="mt-2"
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="text"
                        required
                        maxLength={80}
                        value={customModel}
                        onChange={(e) => setCustomModel(e.target.value)}
                        placeholder={
                          keyProvider === "nvidia_nim"
                            ? formatMessage(t.adminAiKeys.modelCustomPlaceholder, { id: "mistralai/mistral-large-2-instruct" })
                            : formatMessage(t.adminAiKeys.modelCustomPlaceholder, { id: "gemini-3-flash-preview" })
                        }
                      />
                    )}
                  </Field>
                )}
              </div>

              <Field
                id="ai-key-secret"
                label={
                  keyProvider === "nvidia_nim"
                    ? t.adminAiKeys.secretLabelNvidia
                    : t.adminAiKeys.secretLabelGemini
                }
                hint={
                  keyProvider === "nvidia_nim"
                    ? t.adminAiKeys.secretHintNvidia
                    : t.adminAiKeys.secretHintGemini
                }
              >
                {(control) => (
                  <input
                    {...control}
                    type="password"
                    required
                    minLength={10}
                    value={keySecret}
                    onChange={(e) => setKeySecret(e.target.value)}
                    placeholder={
                      keyProvider === "nvidia_nim"
                        ? "nvapi-..."
                        : t.adminAiKeys.secretPlaceholderGemini
                    }
                  />
                )}
              </Field>

              <Field id="ai-key-scope" label={t.adminAiKeys.scopeLabel}>
                {(control) => (
                  <select
                    {...control}
                    value={keyScope}
                    onChange={(e) => {
                      const next =
                        e.target.value === "teacher"
                          ? "teacher"
                          : e.target.value === "school"
                            ? "school"
                            : "all_teachers";
                      setKeyScope(next);
                      setKeyFieldError(null);
                    }}
                  >
                    <option value="all_teachers">{t.adminAiKeys.scopeAll}</option>
                    <option value="school">{t.adminAiKeys.scopeSchool}</option>
                    <option value="teacher">{t.adminAiKeys.scopeTeacher}</option>
                  </select>
                )}
              </Field>

              {keyScope === "school" && (
                <>
                  <Field
                    id="ai-key-school"
                    error={
                      keyFieldError === "school"
                        ? t.adminAiKeys.errSchoolRequired
                        : null
                    }
                    label={t.adminAiKeys.schoolLabel}
                  >
                    {(control) => (
                      <select
                        {...control}
                        value={assignedSchoolId}
                        onChange={(e) => setAssignedSchoolId(e.target.value)}
                      >
                        <option value="">{t.adminAiKeys.schoolPlaceholder}</option>
                        {schools
                          .filter((s) => s.active)
                          .map((school) => (
                            <option key={school.schoolId} value={school.schoolId}>
                              {school.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </Field>

                  <div className="space-y-3 rounded-control border border-line bg-page p-3.5 text-xs text-content">
                    <p>{t.adminAiKeys.schoolProjectNotice}</p>
                    <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={confirmSchoolProject}
                        onChange={(e) => {
                          setConfirmSchoolProject(e.target.checked);
                          if (keyFieldError === "confirm") setKeyFieldError(null);
                        }}
                        className="mt-1 h-4 w-4 shrink-0"
                      />
                      <span>{t.adminAiKeys.schoolProjectConfirm}</span>
                    </label>
                    {keyFieldError === "confirm" && (
                      <p role="alert" className="font-semibold text-danger">
                        {t.adminAiKeys.errProjectConfirmRequired}
                      </p>
                    )}
                  </div>
                </>
              )}

              {keyScope === "teacher" && (
                <Field
                  id="ai-key-teacher"
                  error={
                    keyFieldError === "teacher"
                      ? t.adminAiKeys.errTeacherRequired
                      : null
                  }
                  label={t.adminAiKeys.teacherLabel}
                >
                  {(control) => (
                    <select
                      {...control}
                      value={assignedTeacherUid}
                      onChange={(e) => setAssignedTeacherUid(e.target.value)}
                    >
                      <option value="">{t.adminAiKeys.teacherPlaceholder}</option>
                      {teachers.map((item) => (
                        <option key={item.uid} value={item.uid}>
                          {item.displayName} ({item.email})
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              )}

              {shouldUseServerAiProxy() && (
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={keyIsFallback}
                    onChange={(e) => setKeyIsFallback(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                  />
                  <span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {t.adminAiKeys.isFallbackLabel}
                    </span>
                    <span className="block text-slate-600 dark:text-slate-400">
                      {t.adminAiKeys.isFallbackHint}
                    </span>
                  </span>
                </label>
              )}

              <GameButton
                variant="primary"
                loading={creatingKey}
                type="submit"
                disabled={creatingKey}
                className="w-full"
              >
                {creatingKey ? t.common.saving : t.adminAiKeys.submitIdle}
              </GameButton>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.adminAiKeys.listTitle}
            </h2>

            {loadingData ? (
                  <LoadingState layout="inline" label={t.common.loading} />
            ) : loadFailed ? (
              loadErrorState
            ) : aiKeys.length === 0 ? (
              <EmptyState
                layout="inline"
                heading="h3"
                title={t.adminAiKeys.empty}
                description={t.adminAiKeys.emptyHint}
              />
            ) : (
              <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {aiKeys.map((item) => {
                  const revealed = Boolean(revealedKeys[item.keyId]);
                  const assignedTeacher = item.assignedToUid
                    ? teachers.find((other) => other.uid === item.assignedToUid)
                    : null;
                  const assignedSchool = item.schoolId
                    ? schools.find((s) => s.schoolId === item.schoolId)
                    : null;
                  return (
                    <li
                      key={item.keyId}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.label}
                          </p>
                          <span className="inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                            {item.provider === "nvidia_nim"
                              ? "NVIDIA NIM"
                              : "Gemini"}
                          </span>
                          {item.isFallback && (
                            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                              {t.adminAiKeys.fallbackBadge}
                            </span>
                          )}
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              item.active
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {item.active
                              ? t.adminAiKeys.active
                              : t.adminAiKeys.inactive}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {t.adminAiKeys.modelMeta} <code>{item.model}</code> ·{" "}
                          {item.scope === "all_teachers"
                            ? t.adminAiKeys.scopeAll
                            : item.scope === "school"
                              ? formatMessage(t.adminAiKeys.schoolMeta, {
                                  name: assignedSchool?.name ?? item.schoolId ?? "",
                                })
                              : formatMessage(t.adminAiKeys.teacherMeta, {
                                  name: assignedTeacher?.displayName ?? item.assignedToUid ?? "",
                                })}
                        </p>
                        <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {revealed ? item.apiKey : maskApiKey(item.apiKey)}
                        </p>
                      </div>
                      <div className="flex flex-wrap shrink-0 items-center gap-2">
                        {item.scope === "school" && item.active && (
                          <GameButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setReplaceTarget(item);
                              setReplaceLabel(item.label);
                              setReplaceSecret("");
                              setReplaceConfirm(false);
                              setReplaceError(null);
                            }}
                          >
                            {t.adminAiKeys.replaceBtn}
                          </GameButton>
                        )}
                        <GameButton
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setRevealedKeys((prev) => ({
                              ...prev,
                              [item.keyId]: !revealed,
                            }))
                          }
                        >
                          {revealed
                              ? t.adminAiKeys.hideBtn
                              : t.adminAiKeys.showBtn}
                        </GameButton>
                        <GameButton
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleToggleKey(item)}
                        >
                          {item.active
                              ? t.adminInvite.deactivateBtn
                              : t.adminInvite.activateBtn}
                        </GameButton>
                        <GameButton
                          variant="danger"
                          size="sm"
                          onClick={() => setKeyToDelete(item)}
                        >
                          {t.adminInvite.deleteBtn}
                        </GameButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
      <ConfirmDialog
        open={teacherToDelete !== null}
        title={formatMessage(t.confirm.deleteTeacherTitle, {
          name: teacherToDelete?.displayName || teacherToDelete?.email || "",
        })}
        confirmLabel={
          deletingUid ? t.adminInvite.deletingBtn : t.confirm.deleteTeacherAction
        }
        cancelLabel={t.confirm.keepTeacher}
        busy={deletingUid !== null}
        onCancel={() => setTeacherToDelete(null)}
        onConfirm={() => {
          if (teacherToDelete) void handleDeleteTeacher(teacherToDelete);
        }}
      >
        {formatMessage(t.confirm.deleteTeacherBody, {
          email: teacherToDelete?.email ?? "",
        })}
      </ConfirmDialog>
      <Dialog
        open={replaceTarget !== null}
        onClose={() => {
          if (!replacingKey) setReplaceTarget(null);
        }}
        busy={replacingKey}
        title={formatMessage(t.adminAiKeys.replaceTitle, {
          school:
            schools.find((s) => s.schoolId === replaceTarget?.schoolId)?.name ??
            replaceTarget?.schoolId ??
            "",
        })}
        subtitle={t.adminAiKeys.replaceDescription}
      >
        <form onSubmit={handleReplaceSchoolKey} className="space-y-4">
          {replaceError && (
            <p
              role="alert"
              className="rounded-control border border-danger bg-surface p-3 text-xs font-semibold text-danger"
            >
              {replaceError}
            </p>
          )}
          <Field id="replace-key-label" label={t.adminAiKeys.labelLabel}>
            {(control) => (
              <input
                {...control}
                type="text"
                required
                maxLength={120}
                value={replaceLabel}
                onChange={(e) => setReplaceLabel(e.target.value)}
              />
            )}
          </Field>
          <Field
            id="replace-key-secret"
            label={
              replaceTarget?.provider === "nvidia_nim"
                ? t.adminAiKeys.secretLabelNvidia
                : t.adminAiKeys.secretLabelGemini
            }
          >
            {(control) => (
              <input
                {...control}
                type="password"
                required
                minLength={10}
                autoFocus
                value={replaceSecret}
                onChange={(e) => setReplaceSecret(e.target.value)}
                placeholder={
                  replaceTarget?.provider === "nvidia_nim"
                    ? "nvapi-..."
                    : t.adminAiKeys.secretPlaceholderGemini
                }
              />
            )}
          </Field>
          <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-control border border-line bg-page p-3 text-xs text-content">
            <input
              type="checkbox"
              checked={replaceConfirm}
              onChange={(e) => setReplaceConfirm(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0"
            />
            <span>{t.adminAiKeys.schoolProjectConfirm}</span>
          </label>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <GameButton
              variant="secondary"
              disabled={replacingKey}
              onClick={() => setReplaceTarget(null)}
            >
              {t.common.cancel}
            </GameButton>
            <GameButton
              variant="primary"
              type="submit"
              loading={replacingKey}
              disabled={replacingKey}
            >
              {t.adminAiKeys.replaceSubmit}
            </GameButton>
          </div>
        </form>
      </Dialog>
      <ConfirmDialog
        open={keyToDelete !== null}
        title={formatMessage(t.confirm.deleteKeyTitle, {
          label: keyToDelete?.label ?? "",
        })}
        confirmLabel={t.confirm.deleteKeyAction}
        cancelLabel={t.confirm.keepKey}
        onCancel={() => setKeyToDelete(null)}
        onConfirm={() => {
          if (keyToDelete) void handleDeleteKey(keyToDelete.keyId);
          setKeyToDelete(null);
        }}
      >
        {t.confirm.deleteKeyBody}
      </ConfirmDialog>
    </PageShell>
  );
}
