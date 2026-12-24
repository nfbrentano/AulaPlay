"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { sanitizePinInput, validatePin } from "@/lib/pin";

export function StudentPinEntryClient() {
  const router = useRouter();
  const { t } = useLocale();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const valid = validatePin(pin);
    if (!valid) {
      setError(t.student.pinInvalidError);
      return;
    }
    setError(null);
    router.push(`/j/${valid}`);
  }

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-[#F3F6FC] dark:bg-[#0B1224]">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#162036]">
        <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
          {t.student.pinEntryBadge}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
          {t.student.pinEntryTitle}
        </h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="join-pin"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              {t.student.pinFieldLabel}
            </label>
            <span
              id="join-pin-hint"
              className="block text-xs text-slate-500 dark:text-slate-400"
            >
              {t.student.pinFieldHint}
            </span>
            <input
              ref={inputRef}
              id="join-pin"
              type="text"
              inputMode="numeric"
              enterKeyHint="go"
              pattern="[0-9]{6}"
              required
              aria-describedby="join-pin-hint"
              value={pin}
              onChange={(e) => setPin(sanitizePinInput(e.target.value))}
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
            {t.student.pinJoinButton}
          </button>
        </form>

        <Link
          href="/"
          className="mt-5 block text-center text-xs font-semibold text-slate-600 underline dark:text-slate-300"
        >
          {t.student.pinBackHome}
        </Link>
      </div>
    </main>
  );
}
