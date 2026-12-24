"use client";

import Link from "next/link";
import { useLocale } from "@/components/LocaleProvider";

export function StudentModeDisabledNotice() {
  const { t } = useLocale();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-slate-50 px-6 py-12 text-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
          {t.student.disabledBadge}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
          {t.student.disabledTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {t.student.disabledBody}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
        >
          {t.student.disabledHome}
        </Link>
      </div>
    </main>
  );
}
