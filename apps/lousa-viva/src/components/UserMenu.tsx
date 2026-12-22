"use client";

import { useEffect, useState } from "react";
import { GameButton } from "@/components/ui";
import { checkIsAdmin } from "@/lib/admin-firestore";
import { formatMessage } from "@/lib/i18n";
import { useAuth } from "./AuthProvider";
import { useLocale } from "./LocaleProvider";

function getInitials(nameOrEmail: string): string {
  const cleaned = nameOrEmail.trim();
  if (!cleaned) return "PR";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function UserMenu() {
  const { user, loading, isConfigured, signOutTeacher } = useAuth();
  const { t } = useLocale();
  const [signingOut, setSigningOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isConfigured || !user?.uid) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    void checkIsAdmin(user.uid)
      .then((ok) => {
        if (!cancelled) setIsAdmin(ok);
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isConfigured, user?.uid]);

  if (!isConfigured || loading || !user) {
    return null;
  }

  const label =
    user.displayName?.trim() ||
    user.email?.trim() ||
    t.common.teacherFallback;
  const email = user.email?.trim() || "";
  const initials = getInitials(label);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOutTeacher();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-2 sm:gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex min-w-0 items-center gap-2.5">
        {user.photoURL ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={user.photoURL}
            alt={formatMessage(t.userMenu.photoAlt, { name: label })}
            referrerPolicy="no-referrer"
            className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
          />
        ) : (
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
          >
            {initials}
          </span>
        )}
        <div className="min-w-0 leading-tight">
          <p className="max-w-[140px] sm:max-w-[160px] truncate text-xs font-bold text-slate-900 dark:text-slate-100">
            {label}
          </p>
          {email && email !== label && (
            <p className="max-w-[140px] sm:max-w-[160px] truncate text-[11px] text-slate-500 dark:text-slate-400">
              {email}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <GameButton variant="secondary" size="sm" href="/history">
          {t.userMenu.history}
        </GameButton>
        {isAdmin && (
          <GameButton
            variant="secondary"
            accent="indigo"
            size="sm"
            href="/admin"
          >
            {t.userMenu.admin}
          </GameButton>
        )}
        <GameButton
          variant="secondary"
          size="sm"
          disabled={signingOut}
          loading={signingOut}
          onClick={() => void handleSignOut()}
        >
          {signingOut ? t.userMenu.signingOut : t.userMenu.signOut}
        </GameButton>
      </div>
    </div>
  );
}
