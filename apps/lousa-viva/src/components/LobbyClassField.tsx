"use client";

import { useRef, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { Field } from "@/components/ui";
import { MAX_CLASS_GROUP_CHARS } from "@/lib/match-filters";
import { listRecentClassGroups } from "@/lib/teacher-firestore";

interface LobbyClassFieldProps {
  uid: string;
  value: string;
  onChange: (value: string) => void;
}

/** Optional class name, kept on the teacher's side only. */
export function LobbyClassField({ uid, value, onChange }: LobbyClassFieldProps) {
  const { t } = useLocale();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const requested = useRef(false);

  // Read only when the teacher reaches the field.
  function loadSuggestions() {
    if (requested.current) return;
    requested.current = true;
    void listRecentClassGroups(uid)
      .then(setSuggestions)
      .catch(() => {
        requested.current = false;
      });
  }

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <Field
        label={t.lobby.classGroupLabel}
        hint={t.lobby.classGroupHint}
        id="lobby-class-group"
        className="max-w-sm"
      >
        {(control) => (
          <input
            {...control}
            type="text"
            list="lobby-class-suggestions"
            maxLength={MAX_CLASS_GROUP_CHARS}
            autoComplete="off"
            value={value}
            onFocus={loadSuggestions}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </Field>
      <datalist id="lobby-class-suggestions">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </section>
  );
}
