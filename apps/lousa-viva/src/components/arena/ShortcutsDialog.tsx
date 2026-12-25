"use client";

import { useLocale } from "@/components/LocaleProvider";
import { useSingleKeyShortcuts } from "@/components/PreferencesProvider";
import { Dialog } from "@/components/ui";
import {
  listArenaShortcuts,
  type ShortcutEntry,
} from "@/lib/arena-shortcuts";
import type { MatchState } from "@/lib/game-engine";
import { formatMessage } from "@/lib/i18n";

export function ShortcutsDialog({
  open,
  state,
  onClose,
}: {
  open: boolean;
  state: MatchState;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const singleKeys = useSingleKeyShortcuts();

  const keyName = (key: string) =>
    ({
      " ": t.a11y.keySpace,
      ArrowLeft: t.a11y.keyLeft,
      ArrowRight: t.a11y.keyRight,
      Escape: "Esc",
      Backspace: "Backspace",
    })[key] ?? (key.length === 1 ? key.toUpperCase() : key);

  const describe = (entry: ShortcutEntry) => {
    const label = t.a11y.shortcutActions[entry.action];
    if (entry.teamIndex === undefined) return label;
    return formatMessage(t.a11y.shortcutForTeam, {
      action: label,
      team: state.teams[entry.teamIndex]?.name ?? entry.teamIndex + 1,
    });
  };

  return (
    <Dialog open={open} onClose={onClose} title={t.a11y.shortcutsTitle} size="sm">
      {open && (
        <>
          {!singleKeys && (
            <p className="mb-3 font-semibold">{t.a11y.singleKeysOffNote}</p>
          )}
          <dl className="divide-y divide-line">
            {listArenaShortcuts(state, singleKeys).map((entry) => (
              <div
                key={`${entry.action}-${entry.teamIndex ?? ""}`}
                className="flex items-center justify-between gap-4 py-2"
              >
                <dt>{describe(entry)}</dt>
                <dd className="flex flex-wrap justify-end gap-1">
                  {entry.keys.map((key) => (
                    <kbd
                      key={key}
                      className="min-w-8 rounded-md border border-line-control px-2 py-0.5 text-center font-mono text-xs font-bold"
                    >
                      {keyName(key)}
                    </kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Dialog>
  );
}
