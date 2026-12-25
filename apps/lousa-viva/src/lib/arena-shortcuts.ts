import { isSingleCharacterKey } from "@/lib/display-preferences";
import {
  mapArenaKeyToCommand,
  type ArenaKeyboardCommand,
  type MatchState,
} from "@/lib/game-engine";

/** Every key the game engine may answer to. */
const CANDIDATE_KEYS = [
  ..."1234567890qwerpfml",
  " ",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
];

export type ShortcutAction =
  | NonNullable<ArenaKeyboardCommand>["kind"]
  | "ANAGRAM_TYPE"
  | "ANAGRAM_REMOVE"
  | "ANAGRAM_CHECK"
  | "OPEN_HELP"
  | "CLOSE";

export interface ShortcutEntry {
  action: ShortcutAction;
  /** `KeyboardEvent.key` values; "A–Z" stands for any letter or number. */
  keys: string[];
  /** Tug of war: which side the keys answer for. */
  teamIndex?: 0 | 1;
}

/**
 * Shortcuts valid right now. They are read from the same mapping that handles
 * the keys, so the help panel cannot drift from the game. Only the anagram
 * keys, handled by its board, are listed by hand.
 */
export function listArenaShortcuts(
  state: MatchState,
  singleKeys: boolean,
): ShortcutEntry[] {
  const entries: ShortcutEntry[] = [];
  const add = (action: ShortcutAction, key: string, teamIndex?: 0 | 1) => {
    const found = entries.find(
      (e) => e.action === action && e.teamIndex === teamIndex,
    );
    if (found) found.keys.push(key);
    else entries.push({ action, keys: [key], teamIndex });
  };

  if (state.dynamic === "anagram" && state.phase === "QUESTION_ACTIVE") {
    add("ANAGRAM_TYPE", "A–Z");
    add("ANAGRAM_REMOVE", "Backspace");
    add("ANAGRAM_CHECK", "Enter");
  }
  for (const key of CANDIDATE_KEYS) {
    const command = mapArenaKeyToCommand(key, state);
    if (!command) continue;
    add(
      command.kind,
      key,
      command.kind === "SELECT_OPTION" ? command.teamIndex : undefined,
    );
  }
  add("OPEN_HELP", "?");
  add("CLOSE", "Escape");

  if (singleKeys) return entries;
  return entries
    .map((entry) => ({
      ...entry,
      keys: entry.keys.filter(
        (key) => !isSingleCharacterKey(key) && key !== "A–Z",
      ),
    }))
    .filter((entry) => entry.keys.length > 0);
}
