"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { validatePin } from "@/lib/pin";

export function StudentPinEntryClient() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const valid = validatePin(pin);
    if (!valid) {
      setError("Digite exatamente 6 dígitos numéricos.");
      return;
    }
    setError(null);
    router.push(`/j/${valid}`);
  }

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-[#F3F6FC] dark:bg-[#0B1224]">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
        <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
          AulaPlay · Entrar na Sala
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
          Digite o PIN da Lousa
        </h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="join-pin"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              Código de 6 dígitos
            </label>
            <span
              id="join-pin-hint"
              className="block text-xs text-slate-500 dark:text-slate-400"
            >
              Sem cadastro e sem senha.
            </span>
            <input
              id="join-pin"
              type="text"
              inputMode="numeric"
              enterKeyHint="go"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              aria-describedby="join-pin-hint"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="000000"
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-3xl tracking-widest text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm font-semibold text-red-700 dark:text-red-400"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-4 py-3 text-base font-bold text-white hover:bg-indigo-500"
          >
            Entrar no Jogo
          </button>
        </form>

        <Link
          href="/"
          className="mt-5 block text-center text-xs font-semibold text-slate-600 underline dark:text-slate-300"
        >
          Voltar à tela inicial
        </Link>
      </div>
    </main>
  );
}
