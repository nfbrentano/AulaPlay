import type { RealtimeRoomPhase } from "@lousa-viva/contracts/schemas";
import {
  areSingleKeyShortcutsEnabled,
  isSingleCharacterKey,
} from "@/lib/display-preferences";

export type LiveRoomShortcut =
  | "toggle_fullscreen"
  | "toggle_reading"
  | "toggle_pause"
  | "reveal"
  | "next_step";

/** Any open modal window: keys must act on it, never on the match behind it. */
export function isDialogOpen(): boolean {
  return document.querySelector("dialog[open]") !== null;
}

/** What a key does for the teacher in a live room, or null when it does nothing. */
export function resolveLiveRoomShortcut(
  event: KeyboardEvent,
  phase: RealtimeRoomPhase,
): LiveRoomShortcut | null {
  if (event.defaultPrevented || event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isDialogOpen()) return null;

  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  ) {
    return null;
  }
  if (isSingleCharacterKey(event.key) && !areSingleKeyShortcutsEnabled()) {
    return null;
  }

  const questionActive = phase === "QUESTION_ACTIVE";
  const canAdvance = phase === "REVEAL_ANSWER" || phase === "SCOREBOARD";

  switch (event.key) {
    case "f":
    case "F":
      return "toggle_fullscreen";
    case "l":
    case "L":
      return questionActive || phase === "REVEAL_ANSWER" ? "toggle_reading" : null;
    case " ":
      // A focused button keeps its own Space activation.
      if (target?.tagName === "BUTTON") return null;
      return questionActive ? "toggle_pause" : canAdvance ? "next_step" : null;
    case "ArrowRight":
    case "PageDown":
      return questionActive ? "reveal" : canAdvance ? "next_step" : null;
    default:
      return null;
  }
}
