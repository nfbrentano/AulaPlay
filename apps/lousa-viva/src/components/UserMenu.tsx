"use client";

import { PreferencesButton } from "./PreferencesButton";
import { useEffect, useRef, useState } from "react";
import {
  GameButton,
  LogInIcon,
  LogOutIcon,
  UserIcon,
} from "@/components/ui";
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

  // Preferences stay reachable even without a signed-in teacher.
  const teacher = isConfigured && !loading ? user : null;
  const showSignIn = isConfigured && !loading && !user;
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
      setOpen(false);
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
      className="h-7 w-7 shrink-0 rounded-pill border border-line object-cover"
    />
  ) : teacher ? (
    <span
      aria-hidden="true"
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-primary text-xs font-bold text-on-primary"
    >
      {initials}
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-pill border border-line bg-page text-content"
    >
      <UserIcon />
    </span>
  );

  return (
    <div ref={rootRef} className="relative inline-flex">
      <GameButton
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={open ? t.userMenu.closeMenuAria : t.userMenu.openMenuAria}
        leftIcon={avatar}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="hidden sm:inline">{t.userMenu.menuBtn}</span>
      </GameButton>

      <div
        id="account-menu"
        hidden={!open}
        className="absolute right-0 top-full z-popover mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface p-3 text-left shadow-raised"
      >
        {teacher && (
          <div className="flex max-w-full flex-wrap items-center gap-2.5 border-b border-line pb-3">
            <div className="min-w-0 leading-tight">
              <p className="max-w-[220px] truncate text-sm font-bold text-content">
                {label}
              </p>
              {email && email !== label && (
                <p className="max-w-[220px] truncate text-xs text-content-muted">
                  {email}
                </p>
              )}
            </div>
          </div>
        )}
        <div
          className={`flex flex-col gap-2 ${teacher ? "mt-3" : ""}`}
        >
          <PreferencesButton className="w-full justify-start" />
          {showSignIn && (
            <GameButton
              variant="secondary"
              accent="indigo"
              size="sm"
              href="/login"
              leftIcon={<LogInIcon />}
              onClick={() => setOpen(false)}
              className="w-full justify-start"
            >
              {t.userMenu.signIn}
            </GameButton>
          )}
          {teacher && (
            <GameButton
              variant="secondary"
              size="sm"
              leftIcon={<LogOutIcon />}
              disabled={signingOut}
              loading={signingOut}
              onClick={() => void handleSignOut()}
              className="w-full justify-start"
            >
              {signingOut ? t.userMenu.signingOut : t.userMenu.signOut}
            </GameButton>
          )}
        </div>
      </div>
    </div>
  );
}
