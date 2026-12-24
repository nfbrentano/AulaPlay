import { afterEach, describe, expect, it, vi } from "vitest";
import { handleArenaKeyPress } from "@/lib/arena-view-model";
import { keyBelongsToFocusedControl, trackClickedControl } from "@/lib/focused-control";
import type { MatchState } from "@/lib/game-engine";

/** Node has no DOM: a button is any target whose closest() returns itself. */
class FakeButton extends EventTarget {
  tagName = "BUTTON";
  closest() {
    return this;
  }
}

const state = {
  dynamic: "team_battle",
  phase: "QUESTION_ACTIVE",
  selections: {},
} as unknown as MatchState;

function press(key: string, target: EventTarget, defaultPrevented = false) {
  const handlers = {
    dispatchAction: vi.fn(),
    toggleMute: vi.fn(),
    toggleFullscreen: vi.fn(),
  };
  const preventDefault = vi.fn();
  handleArenaKeyPress(
    { key, target, defaultPrevented, preventDefault } as unknown as KeyboardEvent,
    state,
    handlers,
  );
  return { handlers, preventDefault };
}

function pointerDown(root: EventTarget, target: EventTarget) {
  const event = new Event("pointerdown");
  Object.defineProperty(event, "target", { value: target });
  root.dispatchEvent(event);
}

describe("Espaço e Enter em controle focado", () => {
  let stop = () => {};
  afterEach(() => stop());

  it("deixa o botão focado pelo teclado agir", () => {
    const { handlers, preventDefault } = press(" ", new FakeButton());
    expect(handlers.dispatchAction).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
    expect(keyBelongsToFocusedControl({ key: "Enter", target: new FakeButton() })).toBe(true);
  });

  it("mantém o atalho depois de um clique no botão", () => {
    const root = new EventTarget();
    const button = new FakeButton();
    stop = trackClickedControl(root);
    pointerDown(root, button);

    const { handlers, preventDefault } = press(" ", button);
    expect(handlers.dispatchAction).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalled();
  });

  it("devolve a tecla ao botão depois que o usuário usa Tab", () => {
    const root = new EventTarget();
    const button = new FakeButton();
    stop = trackClickedControl(root);
    pointerDown(root, button);
    const tab = new Event("keydown");
    Object.defineProperty(tab, "key", { value: "Tab" });
    root.dispatchEvent(tab);

    expect(press(" ", button).handlers.dispatchAction).not.toHaveBeenCalled();
  });

  it("não repete uma tecla já tratada pelo próprio controle", () => {
    const body = new EventTarget();
    expect(press(" ", body, true).handlers.dispatchAction).not.toHaveBeenCalled();
  });

  it("mantém os demais atalhos com um botão em foco", () => {
    expect(press("m", new FakeButton()).handlers.toggleMute).toHaveBeenCalled();
  });
});
