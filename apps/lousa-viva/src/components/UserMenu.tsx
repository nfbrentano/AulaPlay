"use client";

import { useState } from "react";
import { useAuth } from "./AuthProvider";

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
  const [signingOut, setSigningOut] = useState(false);

  if (!isConfigured || loading || !user) {
    return null;
  }

  const label = user.displayName?.trim() || user.email?.trim() || "Professor";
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
    <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      {user.photoURL ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={user.photoURL}
          alt={`Foto de ${label}`}
          referrerPolicy="no-referrer"
          className="h-8 w-8 rounded-full border border-slate-200 object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800"
        >
          {initials}
        </span>
      )}
      <div className="min-w-0 leading-tight">
        <p className="max-w-[160px] truncate text-xs font-bold text-slate-900">
          {label}
        </p>
        {email && email !== label && (
          <p className="max-w-[160px] truncate text-[11px] text-slate-500">
            {email}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={signingOut}
        onClick={() => void handleSignOut()}
        className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
      >
        {signingOut ? "Saindo..." : "Sair"}
      </button>
    </div>
  );
}
