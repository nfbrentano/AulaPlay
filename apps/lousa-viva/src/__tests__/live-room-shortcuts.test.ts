// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setSingleKeyShortcuts } from "@/lib/display-preferences";
import { resolveLiveRoomShortcut } from "@/lib/live-room-shortcuts";

function press(
  key: string,
  phase: Parameters<typeof resolveLiveRoomShortcut>[1] = "QUESTION_ACTIVE",
  init: KeyboardEventInit = {},
  target: HTMLElement = document.body,
) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return resolveLiveRoomShortcut(event, phase);
}

describe("live room shortcuts", () => {
  beforeEach(() => setSingleKeyShortcuts(true));
  afterEach(() => {
    setSingleKeyShortcuts(true);
    document.body.innerHTML = "";
  });

  it("CA02: maps each key to its action in each phase", () => {
    expect(press("f")).toBe("toggle_fullscreen");
    expect(press("L")).toBe("toggle_reading");
    expect(press(" ")).toBe("toggle_pause");
    expect(press("ArrowRight")).toBe("reveal");
    expect(press("PageDown")).toBe("reveal");
    expect(press(" ", "REVEAL_ANSWER")).toBe("next_step");
    expect(press("ArrowRight", "SCOREBOARD")).toBe("next_step");
    expect(press("l", "SCOREBOARD")).toBeNull();
    expect(press("x")).toBeNull();
  });

  it("CA02: holding a key acts only once", () => {
    expect(press("ArrowRight", "REVEAL_ANSWER", { repeat: true })).toBeNull();
  });

  it("CA01: with single-key shortcuts off only Space and arrows act", () => {
    setSingleKeyShortcuts(false);
    for (const key of ["f", "F", "l", "L"]) expect(press(key)).toBeNull();
    expect(press(" ")).toBe("toggle_pause");
    expect(press("ArrowRight")).toBe("reveal");
  });

  it("CA03: no key acts on the match behind an open window", () => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    expect(press("ArrowRight")).toBe("reveal");
    dialog.setAttribute("open", "");
    for (const key of ["f", "l", " ", "ArrowRight", "PageDown"]) {
      expect(press(key)).toBeNull();
    }
  });

  it("leaves typing, focused buttons and browser shortcuts alone", () => {
    const input = document.createElement("input");
    const button = document.createElement("button");
    document.body.append(input, button);
    expect(press("f", "QUESTION_ACTIVE", {}, input)).toBeNull();
    expect(press(" ", "QUESTION_ACTIVE", {}, button)).toBeNull();
    expect(press("f", "QUESTION_ACTIVE", { metaKey: true })).toBeNull();
  });
});
