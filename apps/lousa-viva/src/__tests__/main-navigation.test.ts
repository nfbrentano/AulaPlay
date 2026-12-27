// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let mockPathname = "/";
let mockAuthState = {
  user: null as {
    uid: string;
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null,
  loading: false,
  isConfigured: false,
  syncServerSession: vi.fn(async () => true),
  signOutTeacher: vi.fn(async () => {}),
};
let mockIsAdmin = false;
let mockLibraryEnabled = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => mockPathname,
}));

vi.mock("@/components/AuthProvider", () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => mockAuthState,
}));

vi.mock("@/lib/admin-firestore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin-firestore")>();
  return {
    ...actual,
    checkIsAdmin: vi.fn(async () => mockIsAdmin),
  };
});

vi.mock("@/lib/school-library", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/school-library")>();
  return {
    ...actual,
    isLibraryEnabled: () => mockLibraryEnabled,
  };
});

import { CompleteSignupClient } from "@/components/CompleteSignupClient";
import { LauncherClient } from "@/components/LauncherClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import { LoginClient } from "@/components/LoginClient";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { StudentPinEntryClient } from "@/components/StudentPinEntryClient";
import { TeacherPageHeader } from "@/components/TeacherPageHeader";
import { ThemeProvider } from "@/components/ThemeProvider";
import { UserMenu } from "@/components/UserMenu";
import { EN_US_MESSAGES, PT_BR_MESSAGES } from "@/lib/i18n";

function wrap(node: React.ReactNode) {
  return createElement(
    ThemeProvider,
    null,
    createElement(
      LocaleProvider,
      null,
      createElement(PreferencesProvider, null, node),
    ),
  );
}

beforeEach(() => {
  mockPathname = "/";
  mockIsAdmin = false;
  mockLibraryEnabled = true;
  mockAuthState = {
    user: {
      uid: "teacher-1",
      displayName: "Prof. Ana Silva",
      email: "ana@escola.edu.br",
    },
    loading: false,
    isConfigured: true,
    syncServerSession: vi.fn(async () => true),
    signOutTeacher: vi.fn(async () => {}),
  };
});

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.classList.remove("dark");
});

describe("Navegação principal e menu de conta (SDD 2026-12-27)", () => {
  it("CT01: exibe links sem duplicação com UserMenu e respeita visibilidade por perfil/ambiente", () => {
    const htmlWithLib = renderToString(
      wrap(
        createElement(TeacherPageHeader, {
          title: PT_BR_MESSAGES.launcher.heroTitle,
        }),
      ),
    );
    expect(htmlWithLib).toContain(`aria-label="${PT_BR_MESSAGES.nav.ariaLabel}"`);
    expect(htmlWithLib).toContain('href="/library"');
    expect(htmlWithLib).toContain('href="/dashboard"');
    expect(htmlWithLib).toContain('href="/history"');
    expect(htmlWithLib).toContain('href="/j"');
    expect(htmlWithLib).not.toContain('href="/admin"');

    // UserMenu contém apenas identidade, Preferências e Sair (sem links de página)
    const accountMenuMatch = htmlWithLib.match(
      /<div id="account-menu"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/,
    );
    expect(accountMenuMatch?.[0]).toContain(PT_BR_MESSAGES.preferences.openBtn);
    expect(accountMenuMatch?.[0]).toContain(PT_BR_MESSAGES.userMenu.signOut);
    expect(accountMenuMatch?.[0]).not.toContain('href="/library"');
    expect(accountMenuMatch?.[0]).not.toContain('href="/dashboard"');
    expect(accountMenuMatch?.[0]).not.toContain('href="/history"');
    expect(accountMenuMatch?.[0]).not.toContain('href="/admin"');

    // Sem biblioteca habilitada -> oculta /library
    mockLibraryEnabled = false;
    const htmlNoLib = renderToString(
      wrap(createElement(TeacherPageHeader, { title: "Início" })),
    );
    expect(htmlNoLib).not.toContain('href="/library"');

    // Deslogado com Firebase configurado -> Preferências + Entrar (/login), sem Sair nem rotas restritas
    mockLibraryEnabled = true;
    mockAuthState.user = null;
    const loggedOutHtml = renderToString(
      wrap(createElement(TeacherPageHeader, { title: "Início" })),
    );
    expect(loggedOutHtml).toContain('href="/login"');
    expect(loggedOutHtml).toContain(PT_BR_MESSAGES.userMenu.signIn);
    expect(loggedOutHtml).not.toContain(PT_BR_MESSAGES.userMenu.signOut);
    expect(loggedOutHtml).not.toContain('href="/admin"');
    expect(loggedOutHtml).not.toContain('href="/dashboard"');
  });

  it("CT02: marca exatamente a rota ativa com aria-current=\"page\" e oculta nav em fluxos fechados", () => {
    for (const route of ["/", "/library", "/dashboard", "/history"]) {
      mockPathname = route;
      const html = renderToString(
        wrap(createElement(TeacherPageHeader, { title: "Título" })),
      );
      const currentMatches = html.match(/aria-current="page"/g) ?? [];
      expect(currentMatches, route).toHaveLength(1);
      const navHtml = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
      const activeAnchor = navHtml
        .match(/<a\b[^>]*>/g)
        ?.find((tag) => tag.includes('aria-current="page"'));
      expect(activeAnchor, route).toContain(`href="${route}"`);
    }

    // Telas de fluxo fechado não exibem navegação global
    for (const closed of [
      createElement(LoginClient, {}),
      createElement(CompleteSignupClient),
      createElement(StudentPinEntryClient),
    ]) {
      const html = renderToString(wrap(closed));
      expect(html).not.toContain(`aria-label="${PT_BR_MESSAGES.nav.ariaLabel}"`);
    }

    // Simulador continua fora de <header>
    const homeHtml = renderToString(
      wrap(createElement(LauncherClient, { simulatorEnabled: true })),
    );
    const headerEnd = homeHtml.indexOf("</header>");
    expect(homeHtml.indexOf('href="/dev/stacy-simulator"')).toBeGreaterThan(
      headerEnd,
    );
  });

  it("CT03: usa HTML semântico (sem role=menu/menubar), ícones decorativos, design tokens e passa no axe-core", async () => {
    const headerSrc = readFileSync(
      resolve(process.cwd(), "src/components/TeacherPageHeader.tsx"),
      "utf8",
    );
    const userMenuSrc = readFileSync(
      resolve(process.cwd(), "src/components/UserMenu.tsx"),
      "utf8",
    );

    for (const src of [headerSrc, userMenuSrc]) {
      expect(src).not.toMatch(/role="menu(?:bar|item)?"/);
      expect(src).not.toMatch(/\b(?:bg-white|slate-|dark:)\b/);
    }

    for (const darkMode of [false, true]) {
      document.documentElement.classList.toggle("dark", darkMode);
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);

      await act(async () => {
        root.render(
          wrap(
            createElement(
              "main",
              { id: "main" },
              createElement(TeacherPageHeader, {
                title: PT_BR_MESSAGES.dashboard.title,
              }),
            ),
          ),
        );
      });

      const nav = host.querySelector("nav");
      expect(nav).not.toBeNull();
      expect(host.querySelectorAll("nav")).toHaveLength(1);
      for (const svg of nav!.querySelectorAll("svg")) {
        expect(svg.getAttribute("aria-hidden")).toBe("true");
      }

      const results = await axe.run(host);
      expect(results.violations, darkMode ? "dark" : "light").toEqual([]);

      await act(async () => root.unmount());
      host.remove();
    }
  });

  it("CT04: alterna menu mobile com aria-expanded, fecha ao clicar fora ou pressionar Esc devolvendo foco", async () => {
    mockIsAdmin = true;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        wrap(
          createElement(
            "main",
            { id: "main" },
            createElement(TeacherPageHeader, {
              title: PT_BR_MESSAGES.history.title,
            }),
          ),
        ),
      );
    });

    // Admin link aparece quando checkIsAdmin resolve true
    const adminLink = host.querySelector('a[href="/admin"]');
    expect(adminLink).not.toBeNull();

    const toggle = host.querySelector(
      `button[aria-controls="main-navigation-panel"]`,
    ) as HTMLButtonElement | null;
    const panel = host.querySelector("#main-navigation-panel");
    expect(toggle).not.toBeNull();
    expect(panel).not.toBeNull();
    expect(toggle!.getAttribute("aria-expanded")).toBe("false");
    expect(panel!.className).toContain("hidden");

    await act(async () => {
      toggle!.click();
    });
    expect(toggle!.getAttribute("aria-expanded")).toBe("true");
    expect(panel!.className).not.toContain("hidden");

    // Esc fecha e devolve o foco ao botão gatilho
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(toggle!.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);

    // Reabre e fecha ao clicar fora
    await act(async () => {
      toggle!.click();
    });
    expect(toggle!.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      document.body.dispatchEvent(
        new Event("pointerdown", { bubbles: true }),
      );
    });
    expect(toggle!.getAttribute("aria-expanded")).toBe("false");

    await act(async () => root.unmount());
    host.remove();
  });

  it("RF07: mantém consistência de rótulos entre pt-BR e en-US", () => {
    expect(PT_BR_MESSAGES.nav.dashboard).toBe("Progresso BNCC");
    expect(PT_BR_MESSAGES.pageTitles.dashboard).toBe("Progresso BNCC");
    expect(PT_BR_MESSAGES.dashboard.title).toBe("Progresso BNCC");
    expect(EN_US_MESSAGES.nav.dashboard).toBe("BNCC Progress");
    expect(EN_US_MESSAGES.pageTitles.dashboard).toBe("BNCC Progress");
    expect(EN_US_MESSAGES.dashboard.title).toBe("BNCC Progress");
    expect(renderToString(wrap(createElement(UserMenu)))).toContain(
      PT_BR_MESSAGES.userMenu.menuBtn,
    );
  });
});
