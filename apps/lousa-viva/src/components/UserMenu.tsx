"use client";

import { PreferencesButton } from "./PreferencesButton";
import { useEffect, useRef, useState } from "react";
import { GameButton, MenuIcon } from "@/components/ui";
import { checkIsAdmin } from "@/lib/admin-firestore";
import { formatMessage } from "@/lib/i18n";
import { isLibraryEnabled } from "@/lib/school-library";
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
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      // Esc that closes the preferences dialog must not close the menu too.
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      setOpen(false);
      rootRef.current?.querySelector("button")?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Element;
      if (target.closest?.("dialog")) return;
      if (!rootRef.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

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

  // Preferences stay reachable even without a signed-in teacher.
  const teacher = isConfigured && !loading ? user : null;
  const label =
    teacher?.displayName?.trim() ||
    teacher?.email?.trim() ||
    t.common.teacherFallback;
  const email = teacher?.email?.trim() || "";
  const initials = getInitials(label);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOutTeacher();
    } finally {
      setSigningOut(false);
    }
  }

  const avatar = teacher?.photoURL ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={teacher.photoURL}
      alt={formatMessage(t.userMenu.photoAlt, { name: label })}
      referrerPolicy="no-referrer"
      className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
    />
  ) : (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
    >
      {teacher ? initials : <MenuIcon />}
    </span>
  );

  return (
    <div ref={rootRef} className="relative inline-flex">
      <GameButton
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={t.userMenu.openMenuAria}
        leftIcon={avatar}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="hidden sm:inline">{t.userMenu.menuBtn}</span>
      </GameButton>

      <div
        id="account-menu"
        hidden={!open}
        className="absolute right-0 top-full z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900"
      >
        {teacher && (
          <>
            <div className="flex max-w-full flex-wrap items-center gap-2.5 border-b border-slate-200 pb-3 dark:border-slate-700">
              <div className="min-w-0 leading-tight">
                <p className="max-w-[220px] truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {label}
                </p>
                {email && email !== label && (
                  <p className="max-w-[220px] truncate text-xs text-slate-500 dark:text-slate-400">
                    {email}
                  </p>
                )}
              </div>
            </div>
            <nav className="mt-3 flex flex-col gap-2">
              {isLibraryEnabled() && (
                <GameButton variant="secondary" size="sm" href="/library">
                  {t.library.title}
                </GameButton>
              )}
              <GameButton variant="secondary" size="sm" href="/dashboard">
                {t.userMenu.dashboard}
              </GameButton>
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
            </nav>
          </>
        )}
        <div
          className={`flex flex-wrap items-center gap-2 ${
            teacher
              ? "mt-3 border-t border-slate-200 pt-3 dark:border-slate-700"
              : ""
          }`}
        >
          <PreferencesButton />
        </div>
        {teacher && (
          <GameButton
            variant="secondary"
            size="sm"
            disabled={signingOut}
            loading={signingOut}
            onClick={() => void handleSignOut()}
            className="mt-3 w-full"
          >
            {signingOut ? t.userMenu.signingOut : t.userMenu.signOut}
          </GameButton>
        )}
      </div>
    </div>
  );
}
