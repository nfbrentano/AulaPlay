"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { Field, GameButton } from "@/components/ui";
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
    <main id="main" className="mobile-safe-shell mx-auto flex min-h-dvh max-w-page-focus flex-col items-center justify-center bg-arena-page">
      <div className="w-full rounded-2xl border border-line bg-arena-surface p-6 shadow-sm">
        <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
          {t.student.pinEntryBadge}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-content">
          {t.student.pinEntryTitle}
        </h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Field
            id="join-pin"
            label={t.student.pinFieldLabel}
            hint={t.student.pinFieldHint}
            error={error}
          >
            {(control) => (
              <input
                {...control}
                ref={inputRef}
                type="text"
                inputMode="numeric"
                enterKeyHint="go"
                pattern="[0-9]{6}"
                required
                value={pin}
                onChange={(e) => setPin(sanitizePinInput(e.target.value))}
                placeholder="000000"
                className={`${control.className} py-3 text-center font-mono text-3xl tracking-widest`}
              />
            )}
          </Field>

          <GameButton
            variant="primary"
            size="lg"
            type="submit"
            className="w-full"
          >
            {t.student.pinJoinButton}
          </GameButton>
        </form>

        <Link
          href="/"
          className="mt-5 block text-center text-xs font-semibold text-slate-600 underline dark:text-slate-300"
        >
          {t.student.pinBackHome}
        </Link>
      </div>
      <PreferencesButton appearance="discreet" className="mt-4 self-center" />
    </main>
  );
}
