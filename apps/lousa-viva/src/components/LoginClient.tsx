"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from "firebase/auth";
import { useAuth } from "@/components/AuthProvider";
import {
  getFirebaseAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase-client";
import {
  sanitizeNextPath,
  translateFirebaseAuthError,
} from "@/lib/firebase-auth-shared";
import { syncTeacherProfile } from "@/lib/teacher-firestore";

interface LoginClientProps {
  rawNext?: string;
}

type AuthMode = "signin" | "signup";

export function LoginClient({ rawNext }: LoginClientProps) {
  const router = useRouter();
  const { user, loading, syncServerSession } = useAuth();
  const [resolvedRawNext, setResolvedRawNext] = useState<string | undefined>(
    rawNext,
  );
  useEffect(() => {
    if (rawNext === undefined && typeof window !== "undefined") {
      const nextParam = new URLSearchParams(window.location.search).get("next");
      if (nextParam) {
        setResolvedRawNext(nextParam);
      }
    }
  }, [rawNext]);
  const safeNext = sanitizeNextPath(resolvedRawNext);
  const firebaseReady = isFirebaseClientConfigured();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && !busy) {
      void (async () => {
        const synced = await syncServerSession(user);
        if (synced) {
          router.replace(safeNext);
        }
      })();
    }
  }, [busy, loading, router, safeNext, syncServerSession, user]);

  async function finalizeTeacherLogin(signedInUser: User) {
    try {
      await syncTeacherProfile(signedInUser);
    } catch (profileErr) {
      console.warn("[aulaplay] Could not sync teacher profile in Firestore:", profileErr);
    }

    const synced = await syncServerSession(signedInUser);
    if (!synced) {
      setErrorMessage(
        "Login confirmado no Firebase, mas não foi possível validar a sessão no servidor. Tente novamente.",
      );
      return;
    }

    router.replace(safeNext);
  }

  async function handleGoogleSignIn() {
    if (!firebaseReady || busy) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setBusy(true);

    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      await finalizeTeacherLogin(result.user);
    } catch (err) {
      setErrorMessage(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firebaseReady || busy) return;

    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Informe um endereço de e-mail válido.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setErrorMessage("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (!password) {
      setErrorMessage("Informe sua senha para continuar.");
      return;
    }

    setBusy(true);
    try {
      const auth = getFirebaseAuth();
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password,
        );
        const cleanName = displayName.trim();
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        await finalizeTeacherLogin(cred.user);
      } else {
        const cred = await signInWithEmailAndPassword(
          auth,
          trimmedEmail,
          password,
        );
        await finalizeTeacherLogin(cred.user);
      }
    } catch (err) {
      setErrorMessage(translateFirebaseAuthError(err));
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
      setErrorMessage(
        "Digite seu e-mail acima antes de clicar em 'Esqueci minha senha'.",
      );
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), trimmedEmail);
      setInfoMessage(
        `Enviamos um link de redefinição de senha para ${trimmedEmail}. Confira também sua caixa de spam.`,
      );
    } catch (err) {
      setErrorMessage(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <header className="text-center">
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800">
            AulaPlay · Área do Professor
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {mode === "signin" ? "Entrar na sua conta" : "Criar conta de professor"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acesse seus baralhos salvos e transforme qualquer aula em jogo em
            segundos.
          </p>
        </header>

        {!firebaseReady && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950"
          >
            Configuração do Firebase ausente. Preencha as variáveis{" "}
            <code>NEXT_PUBLIC_FIREBASE_*</code> em{" "}
            <code>apps/lousa-viva/.env.local</code>.
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
          >
            {infoMessage}
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            disabled={!firebaseReady || busy}
            onClick={() => void handleGoogleSignIn()}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
            >
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.12A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.12Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12c.95-2.84 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {busy ? "Autenticando..." : "Continuar com Google"}
            </span>
          </button>
        </div>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
            ou com e-mail
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <div
          role="group"
          aria-label="Alternar entre entrar e criar conta"
          className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
        >
          <button
            type="button"
            aria-pressed={mode === "signin"}
            onClick={() => {
              setMode("signin");
              setErrorMessage(null);
              setInfoMessage(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "signin"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Já tenho conta
          </button>
          <button
            type="button"
            aria-pressed={mode === "signup"}
            onClick={() => {
              setMode("signup");
              setErrorMessage(null);
              setInfoMessage(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "signup"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Criar conta grátis
          </button>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label
                htmlFor="teacher-name"
                className="block text-sm font-medium text-slate-700"
              >
                Seu nome
              </label>
              <input
                id="teacher-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Prof. Ana Silva"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="teacher-email"
              className="block text-sm font-medium text-slate-700"
            >
              E-mail
            </label>
            <input
              id="teacher-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="professor@escola.edu.br"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="teacher-password"
                className="block text-sm font-medium text-slate-700"
              >
                Senha
              </label>
              {mode === "signin" && (
                <button
                  type="button"
                  disabled={!firebaseReady || busy}
                  onClick={() => void handlePasswordReset()}
                  className="text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-60"
                >
                  Esqueci minha senha
                </button>
              )}
            </div>
            <input
              id="teacher-password"
              name="password"
              type="password"
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              required
              minLength={6}
              aria-describedby={
                mode === "signup" ? "password-hint" : undefined
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            {mode === "signup" && (
              <span
                id="password-hint"
                className="mt-1 block text-xs text-slate-500"
              >
                Mínimo de 6 caracteres.
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!firebaseReady || busy}
            className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
          >
            {busy
              ? "Processando..."
              : mode === "signin"
                ? "Entrar com e-mail"
                : "Criar conta e entrar"}
          </button>
        </form>

        <footer className="mt-6 border-t border-slate-200 pt-4 text-center">
          <p className="text-xs text-slate-600">
            É aluno e tem um PIN projetado na lousa?{" "}
            <Link
              href="/j"
              className="font-semibold text-indigo-700 underline hover:text-indigo-900"
            >
              Entrar na sala sem login →
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
