// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/login",
}));

import { AuthProvider } from "@/components/AuthProvider";
import { LocaleProvider } from "@/components/LocaleProvider";
import { LoginClient } from "@/components/LoginClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import { EN_US_MESSAGES, PT_BR_MESSAGES } from "@/lib/i18n";

function renderLogin() {
  return createElement(
    ThemeProvider,
    null,
    createElement(
      LocaleProvider,
      null,
      createElement(AuthProvider, null, createElement(LoginClient, {})),
    ),
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.classList.remove("dark");
});

describe("Seletor de idioma exclusivo na tela de login (SDD 2026-12-27)", () => {
  it("CT01: remove Preferências do /login e exibe seletor exclusivo de idioma", () => {
    const html = renderToString(renderLogin());

    expect(html).not.toContain(PT_BR_MESSAGES.preferences.openBtn);
    expect(html).toContain('aria-controls="language-selector-menu"');
    expect(html).toContain(PT_BR_MESSAGES.lang.ptBr);
    expect(html).toContain(PT_BR_MESSAGES.lang.enUs);
    expect(html).toContain(PT_BR_MESSAGES.login.title);
  });

  it("CT02: alterna idioma entre PT-BR e EN-US, fecha com Esc/clique fora e passa no axe-core", async () => {
    for (const darkMode of [false, true]) {
      document.documentElement.classList.toggle("dark", darkMode);
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);

      await act(async () => {
        root.render(renderLogin());
      });

      const trigger = host.querySelector(
        'button[aria-controls="language-selector-menu"]',
      ) as HTMLButtonElement | null;
      const menu = host.querySelector("#language-selector-menu");
      expect(trigger).not.toBeNull();
      expect(menu).not.toBeNull();
      expect(trigger!.getAttribute("aria-expanded")).toBe("false");
      expect(menu!.hasAttribute("hidden")).toBe(true);

      // Abre seletor e roda axe-core
      await act(async () => {
        trigger!.click();
      });
      expect(trigger!.getAttribute("aria-expanded")).toBe("true");
      expect(menu!.hasAttribute("hidden")).toBe(false);

      const results = await axe.run(host);
      expect(results.violations, darkMode ? "dark" : "light").toEqual([]);

      // Esc fecha e devolve foco ao botão gatilho
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });
      expect(trigger!.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(trigger);

      // Reabre e seleciona EN-US
      await act(async () => {
        trigger!.click();
      });
      const buttons = [...menu!.querySelectorAll("button")];
      const enButton = buttons.find((b) =>
        b.textContent?.includes(PT_BR_MESSAGES.lang.enUs),
      );
      expect(enButton).toBeDefined();

      await act(async () => {
        enButton!.click();
      });
      expect(host.textContent).toContain(EN_US_MESSAGES.login.title);
      expect(trigger!.getAttribute("aria-expanded")).toBe("false");

      // Reabre e fecha clicando fora
      await act(async () => {
        trigger!.click();
      });
      expect(trigger!.getAttribute("aria-expanded")).toBe("true");
      await act(async () => {
        document.body.dispatchEvent(
          new Event("pointerdown", { bubbles: true }),
        );
      });
      expect(trigger!.getAttribute("aria-expanded")).toBe("false");

      await act(async () => root.unmount());
      host.remove();
    }
  });
});
