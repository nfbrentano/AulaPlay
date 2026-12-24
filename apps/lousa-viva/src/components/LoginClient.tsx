"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { useAuth } from "@/components/AuthProvider";
import { LanguageToggle } from "@/components/LanguageToggle";
import { GameButton } from "@/components/ui";
import { useLocale } from "@/components/LocaleProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  getFirebaseAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase-client";
import {
  sanitizeNextPath,
  translateFirebaseAuthError,
} from "@/lib/firebase-auth-shared";
import { formatMessage } from "@/lib/i18n";
import {
  checkTeacherAccountActive,
  getTeacherOnboardingStatus,
  syncTeacherProfile,
  TeacherAccountDisabledError,
} from "@/lib/teacher-firestore";

interface LoginClientProps {
  rawNext?: string;
}

export function LoginClient({ rawNext }: LoginClientProps) {
  const router = useRouter();
  const { user, loading, syncServerSession } = useAuth();
  const { t } = useLocale();
  const [resolvedRawNext, setResolvedRawNext] = useState<string | undefined>(
    rawNext,
  );
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (rawNext === undefined) {
        const nextParam = sp.get("next");
        if (nextParam) {
          setResolvedRawNext(nextParam);
        }
      }
      if (sp.get("disabled") === "1") {
        setErrorMessage(t.login.accountDisabled);
      }
    }
  }, [rawNext, t.login.accountDisabled]);
  const safeNext = sanitizeNextPath(resolvedRawNext);
  const firebaseReady = isFirebaseClientConfigured();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && !busy) {
      void (async () => {
        const active = await checkTeacherAccountActive(user.uid);
        if (!active) {
          await signOut(getFirebaseAuth()).catch(() => {});
          setErrorMessage(t.login.accountDisabled);
          return;
        }
        const synced = await syncServerSession(user);
        if (synced) {
          const onboardingCompleted = await getTeacherOnboardingStatus(user.uid);
          router.replace(onboardingCompleted ? safeNext : "/concluir-cadastro");
        }
      })();
    }
  }, [busy, loading, router, safeNext, syncServerSession, t.login.accountDisabled, user]);

  async function finalizeTeacherLogin(signedInUser: User) {
    try {
      await syncTeacherProfile(signedInUser);
    } catch (profileErr) {
      if (profileErr instanceof TeacherAccountDisabledError) {
        await signOut(getFirebaseAuth()).catch(() => {});
        setErrorMessage(t.login.accountDisabled);
        return;
      }
      console.warn("[aulaplay] Could not sync teacher profile in Firestore:", profileErr);
    }

    // AuthProvider may have signed this account out while the profile was syncing.
    if (!getFirebaseAuth().currentUser) {
      setErrorMessage(t.login.accountDisabled);
      return;
    }

    const synced = await syncServerSession(signedInUser);
    if (!synced) {
      setErrorMessage(t.login.serverSyncFailed);
      return;
    }

    const onboardingCompleted = await getTeacherOnboardingStatus(
      signedInUser.uid,
    );
    router.replace(onboardingCompleted ? safeNext : "/concluir-cadastro");
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firebaseReady || busy) return;

    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage(t.login.invalidEmail);
      return;
    }
    if (!password) {
      setErrorMessage(t.login.missingPassword);
      return;
    }

    setBusy(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password,
      );
      await finalizeTeacherLogin(cred.user);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      const baseMsg = translateFirebaseAuthError(err);
      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        setErrorMessage(`${baseMsg} ${t.login.pendingInviteHint}`);
      } else {
        setErrorMessage(baseMsg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset() {
    if (!firebaseReady || busy) return;
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage(t.login.resetRequiresEmail);
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), trimmedEmail);
      setInfoMessage(
        formatMessage(t.login.resetSent, { email: trimmedEmail }),
      );
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      const baseMsg = translateFirebaseAuthError(err);
      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        setErrorMessage(`${baseMsg} ${t.login.pendingInviteHint}`);
      } else {
        setErrorMessage(baseMsg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-center">
      <div className="mb-3 flex items-center justify-end gap-2">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <header className="text-center">
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            {t.login.badge}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.login.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.login.subtitle}
          </p>
        </header>

        {!firebaseReady && (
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

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            {infoMessage}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="teacher-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {t.login.emailLabel}
            </label>
            <input
              id="teacher-email"
              name="email"
              type="email"
              enterKeyHint="next"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.login.emailPlaceholder}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="teacher-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.login.passwordLabel}
              </label>
              <button
                type="button"
                disabled={!firebaseReady || busy}
                onClick={() => void handlePasswordReset()}
                className="text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-60 dark:text-indigo-400"
              >
                {t.login.forgotPassword}
              </button>
            </div>
            <input
              id="teacher-password"
              name="password"
              type="password"
              enterKeyHint="done"
              autoComplete="current-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={!firebaseReady || busy}
            className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
          >
            {busy ? t.login.submitBusy : t.login.submitIdle}
          </button>
        </form>

        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          {t.login.pendingInviteHint}
        </p>
      </div>

      <GameButton
        variant="secondary"
        accent="indigo"
        href="/j"
        className="mt-3 w-full"
      >
        {t.login.studentPinLink}
      </GameButton>
    </main>
  );
}
