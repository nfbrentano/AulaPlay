// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider, useLocale } from "@/components/LocaleProvider";
import { APP_LOCALE_STORAGE_KEY, PT_BR_MESSAGES, EN_US_MESSAGES } from "@/lib/i18n";

describe("student locale precedence (Preferências CT04 / CA04)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("CA04: inherits the room en-US locale until the student chooses pt-BR, without changing deck content", async () => {
    const deckPrompt = "What is the capital of France?";
    let api!: ReturnType<typeof useLocale>;

    function Probe() {
      api = useLocale();
      return createElement("div", { "data-testid": "deck-prompt" }, deckPrompt);
    }

    await act(async () => {
      root.render(createElement(LocaleProvider, null, createElement(Probe)));
    });

    // Room is in en-US and student has no saved preference -> inherits en-US
    await act(async () => {
      api.setRoomLocale("en-US");
    });
    expect(api.locale).toBe("en-US");
    expect(api.t.common.loading).toBe(EN_US_MESSAGES.common.loading);
    expect(container.querySelector("[data-testid='deck-prompt']")?.textContent).toBe(deckPrompt);

    // Student explicitly chooses pt-BR -> UI switches to pt-BR, room stays en-US, deck text unchanged
    await act(async () => {
      api.setLocale("pt-BR");
    });
    expect(api.locale).toBe("pt-BR");
    expect(api.t.common.loading).toBe(PT_BR_MESSAGES.common.loading);
    expect(window.localStorage.getItem(APP_LOCALE_STORAGE_KEY)).toBe("pt-BR");
    expect(container.querySelector("[data-testid='deck-prompt']")?.textContent).toBe(deckPrompt);

    // Re-applying room en-US update must not override the student's explicit pt-BR choice
    await act(async () => {
      api.setRoomLocale("en-US");
    });
    expect(api.locale).toBe("pt-BR");
    expect(container.querySelector("[data-testid='deck-prompt']")?.textContent).toBe(deckPrompt);
  });
});
