"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Field, GameButton } from "@/components/ui";
import {
  CompleteSignupDomainError,
  resolveCompleteSignupLink,
  submitCompleteSignup,
  type InvalidInviteLinkReason,
} from "@/lib/complete-signup";
import { translateFirebaseAuthError } from "@/lib/firebase-auth-shared";
import { isFirebaseClientConfigured } from "@/lib/firebase-client";
import { getTeacherOnboardingStatus } from "@/lib/teacher-firestore";

type PageStatus = "checking" | "ready" | "invalid_link" | "config_missing";

const FIELD_BY_ERROR: Record<string, string | undefined> = {
  invalid_email: "complete-signup-email",
  invalid_name: "complete-signup-name",
  weak_password: "complete-signup-password",
  password_mismatch: "complete-signup-confirm-password",
};

export function CompleteSignupClient() {
  const router = useRouter();
  const { user, loading, syncServerSession } = useAuth();
  const { t } = useLocale();
  const firebaseReady = isFirebaseClientConfigured();

  const [status, setStatus] = useState<PageStatus>(
    firebaseReady ? "checking" : "config_missing",
  );
  const [invalidReason, setInvalidReason] =
    useState<InvalidInviteLinkReason>("missing_link");
  const [linkHref, setLinkHref] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [profileOnlyMode, setProfileOnlyMode] = useState(false);

  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{
    field: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!firebaseReady) {
      setStatus("config_missing");
      return;
    }
    if (loading || typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    const currentHref = window.location.href;
    setLinkHref(currentHref);

    void (async () => {
      const linkResolution = await resolveCompleteSignupLink(currentHref);
      if (cancelled) return;

      if (linkResolution.status === "ready") {
        setProfileOnlyMode(false);
        setInviteToken(
          linkResolution.mode === "token_24h" ? linkResolution.token : "",
        );
        if (linkResolution.emailHint) {
          setEmail((prev) => prev || linkResolution.emailHint);
        }
        setStatus("ready");
        return;
      }

      if (linkResolution.reason === "missing_link" && user?.uid) {
        const completed = await getTeacherOnboardingStatus(user.uid);
        if (cancelled) return;
        if (!completed) {
          setProfileOnlyMode(true);
          setInviteToken("");
          setEmail(user.email ?? "");
          setDisplayName(user.displayName ?? "");
          setStatus("ready");
          return;
        }
      }

      setInviteToken("");
      setInvalidReason(linkResolution.reason);
      setStatus("invalid_link");
    })();

    return () => {
      cancelled = true;
    };
  }, [firebaseReady, loading, user]);

  /** Shows the error next to its field, or at the top when it has none. */
  function showValidationError(code: string) {
    const field = FIELD_BY_ERROR[code];
    const message = resolveValidationMessage(code);
    if (!field) {
      setErrorMessage(message);
      return;
    }
    setFieldError({ field, message });
    document.getElementById(field)?.focus();
  }

  function errorOf(field: string) {
    return fieldError?.field === field ? fieldError.message : null;
  }

  function resolveValidationMessage(code: string): string {
    switch (code) {
      case "invalid_email":
        return t.completeSignup.errInvalidEmail;
      case "invalid_name":
        return t.completeSignup.errInvalidName;
      case "weak_password":
        return t.completeSignup.errWeakPassword;
      case "password_mismatch":
        return t.completeSignup.errPasswordMismatch;
      case "invite_expired":
      case "invite_consumed":
        return t.completeSignup.errExpiredToken;
      case "invite_invalid":
        return t.completeSignup.errInvalidToken;
      case "teacher_disabled":
        return t.completeSignup.disabledAccountMessage;
      default:
        return t.completeSignup.errGeneric;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firebaseReady || submitting) return;

    setErrorMessage(null);
    setFieldError(null);
    setSubmitting(true);

    try {
      const signedInUser = await submitCompleteSignup({
        email,
        displayName,
        password,
        confirmPassword,
        href: linkHref,
        token: inviteToken || undefined,
        existingUser: profileOnlyMode ? user : null,
      });
      const synced = await syncServerSession(signedInUser);
      if (!synced) {
        setErrorMessage(t.login.serverSyncFailed);
        return;
      }
      router.replace("/");
    } catch (err) {
      if (err instanceof CompleteSignupDomainError) {
        showValidationError(err.reason);
      } else if (
        err instanceof Error &&
        err.name === "CompleteSignupValidationError"
      ) {
        showValidationError(err.message);
      } else if (
        err instanceof Error &&
        err.name === "TeacherAccountDisabledError"
      ) {
        setErrorMessage(t.completeSignup.disabledAccountMessage);
      } else {
        setErrorMessage(translateFirebaseAuthError(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const invalidDescription =
    invalidReason === "expired" || invalidReason === "consumed"
      ? t.completeSignup.expiredLinkMessage
      : invalidReason === "disabled"
        ? t.completeSignup.disabledAccountMessage
        : invalidReason === "network"
          ? t.completeSignup.networkErrorMessage
          : t.completeSignup.invalidLinkMessage;

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-center">
      <div className="mb-3 flex items-center justify-end gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <header className="text-center">
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            {t.completeSignup.badge}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-content">
            {t.completeSignup.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.completeSignup.subtitle}
          </p>
        </header>

        {status === "config_missing" && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            {t.login.firebaseMissingPrefix}{" "}
            <code>NEXT_PUBLIC_FIREBASE_*</code>{" "}
            {t.login.firebaseMissingMiddle}{" "}
            <code>apps/lousa-viva/.env.local</code>.
          </div>
        )}

        {status === "checking" && (
          <div
            role="status"
            aria-live="polite"
            className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
          >
            {t.completeSignup.checkingLink}
          </div>
        )}

        {status === "invalid_link" && (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <p className="font-semibold">{t.completeSignup.invalidLinkTitle}</p>
              <p className="mt-1">{invalidDescription}</p>
              <p className="mt-2 text-xs text-red-800 dark:text-red-300">
                {t.completeSignup.invalidLinkGuidance}
              </p>
            </div>
            <Link
              href="/login"
              className="touch-target flex min-h-[44px] w-full items-center justify-center rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {t.completeSignup.backToLoginBtn}
            </Link>
          </div>
        )}

        {status === "ready" && (
          <>
            {errorMessage && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <Field
                id="complete-signup-email"
                error={errorOf("complete-signup-email")}
                label={t.completeSignup.emailLabel}
                hint={profileOnlyMode ? undefined : t.completeSignup.emailHint}
              >
                {(control) => (
                  <input
                    {...control}
                    name="email"
                    type="email"
                    enterKeyHint="next"
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    readOnly={profileOnlyMode}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.completeSignup.emailPlaceholder}
                  />
                )}
              </Field>

              <Field
                id="complete-signup-name"
                error={errorOf("complete-signup-name")}
                label={t.completeSignup.nameLabel}
              >
                {(control) => (
                  <input
                    {...control}
                    name="displayName"
                    type="text"
                    enterKeyHint="next"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t.completeSignup.namePlaceholder}
                  />
                )}
              </Field>

              <Field
                id="complete-signup-password"
                error={errorOf("complete-signup-password")}
                label={t.completeSignup.passwordLabel}
              >
                {(control) => (
                  <input
                    {...control}
                    name="password"
                    type="password"
                    enterKeyHint="next"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.completeSignup.passwordPlaceholder}
                  />
                )}
              </Field>

              <Field
                id="complete-signup-confirm-password"
                error={errorOf("complete-signup-confirm-password")}
                label={t.completeSignup.confirmPasswordLabel}
              >
                {(control) => (
                  <input
                    {...control}
                    name="confirmPassword"
                    type="password"
                    enterKeyHint="done"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.completeSignup.confirmPasswordPlaceholder}
                  />
                )}
              </Field>

              <GameButton
                variant="primary"
                size="lg"
                loading={submitting}
                type="submit"
                disabled={submitting}
                className="w-full"
              >
                {submitting
                    ? t.completeSignup.submitBusy
                    : t.completeSignup.submitIdle}
              </GameButton>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
