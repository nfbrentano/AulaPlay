import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameSessionSummary, PublicGameSession } from "@lousa-viva/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/lobby/demo",
}));

import {
  APP_LOCALE_STORAGE_KEY,
  auditDictionaryKeyParity,
  DEFAULT_APP_LOCALE,
  EN_US_MESSAGES,
  formatAppDate,
  formatAppNumber,
  formatMessage,
  getMessages,
  normalizeAppLocale,
  PT_BR_MESSAGES,
  resolveInitialAppLocale,
  resolveLocaleFromSearch,
  saveAppLocalePreference,
} from "@/lib/i18n";
import { getExitFlowMessages } from "@/lib/exit-flow-i18n";
import { analyzeThermometer, buildSummaryCsv } from "@/lib/pedagogical-report";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LocaleProvider } from "@/components/LocaleProvider";
import { LobbyClient } from "@/components/LobbyClient";
import { StudentModeDisabledNotice } from "@/components/StudentModeDisabledNotice";
import { StudentPinEntryClient } from "@/components/StudentPinEntryClient";
import { ThemeProvider } from "@/components/ThemeProvider";

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function makeSampleSession(): PublicGameSession {
  return {
    sessionId: "sess_i18n_test",
    source: "demo",
    createdAt: "2026-12-22T12:00:00.000Z",
    expiresAt: "2026-12-22T16:00:00.000Z",
    gameDeck: {
      deckId: "deck_i18n",
      lessonId: "lesson_i18n",
      contentHash: "hash_i18n",
      title: "Ciclo da Água na Natureza",
      metadata: {
        subject: "Ciências",
        grade: "6º Ano",
        bnccCodes: ["EF06CI03"],
        extractionMode: "deterministic",
      },
      createdAt: "2026-12-22T12:00:00.000Z",
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual mudança de estado transforma água líquida em vapor?",
          options: [
            { id: "A", text: "Evaporação" },
            { id: "B", text: "Condensação" },
            { id: "C", text: "Solidificação" },
            { id: "D", text: "Sublimação" },
          ],
          correctOptionId: "A",
          explanation: "Evaporação passa do estado líquido para o gasoso.",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
      ],
    },
  };
}

function makeSampleSummary(): GameSessionSummary {
  return {
    sessionId: "sess_i18n_summary",
    deckId: "deck_i18n",
    lessonId: "lesson_i18n",
    lessonTitle: "Ciclo da Água na Natureza",
    subject: "Ciências",
    grade: "6º Ano EF",
    bnccCodes: ["EF06CI03"],
    mode: "teams_board",
    dynamic: "team_battle",
    totalParticipants: 2,
    completedAt: "2026-12-22T14:30:00.000Z",
    durationSeconds: 180,
    overallAccuracy: 50,
    teamRankings: [
      { rank: 1, teamName: "Equipe Azul", score: 1250, correctCount: 1 },
    ],
    questionStats: [
      {
        questionId: "q1",
        prompt: "Qual mudança transforma líquido em vapor?",
        bnccCode: "EF06CI03",
        correctOptionId: "A",
        explanation: "Evaporação ocorre com aquecimento gradual.",
        totalAnswers: 2,
        correctAnswers: 2,
        accuracyPercent: 100,
      },
      {
        questionId: "q2",
        prompt: "Como se chama a formação das nuvens?",
        bnccCode: "EF06CI04",
        correctOptionId: "B",
        totalAnswers: 2,
        correctAnswers: 0,
        accuracyPercent: 0,
      },
    ],
  };
}

describe("i18n bilingual architecture (PT-BR / EN-US)", () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  beforeEach(() => {
    const localStorageMock = makeMemoryStorage();
    const docMock = {
      documentElement: { lang: "pt-BR" },
    };
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: { search: "", origin: "https://lousaviva.test", pathname: "/" },
        localStorage: localStorageMock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: docMock,
    });
  });

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: origWindow,
      });
    }
    if (origDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: origDocument,
      });
    }
  });

  it("CT07: verifies strict 1:1 key parity and non-empty strings between pt-BR and en-US", () => {
    const issues = auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES);
    expect(issues).toEqual([]);

    const brokenEn = {
      ...EN_US_MESSAGES,
      lobby: { ...EN_US_MESSAGES.lobby },
      common: { ...EN_US_MESSAGES.common, loading: "   ", extraKey: "Extra" },
    };
    delete (brokenEn.lobby as Record<string, unknown>).startGameBtn;

    const brokenIssues = auditDictionaryKeyParity(PT_BR_MESSAGES, brokenEn);
    expect(brokenIssues).toEqual(
      expect.arrayContaining([
        { kind: "missing_in_target", keyPath: "lobby.startGameBtn" },
        { kind: "empty_value", keyPath: "common.loading" },
        { kind: "extra_in_target", keyPath: "common.extraKey" },
      ]),
    );
  });

  it("CT05 & CT02: defaults to pt-BR cleanly and persists lousa:locale + ?lang= overrides", () => {
    expect(DEFAULT_APP_LOCALE).toBe("pt-BR");
    expect(resolveInitialAppLocale()).toBe("pt-BR");
    expect(normalizeAppLocale("fr-FR")).toBeNull();
    expect(normalizeAppLocale("en_US")).toBeNull();
    expect(normalizeAppLocale("en-US")).toBe("en-US");
    expect(normalizeAppLocale("en")).toBe("en-US");
    expect(normalizeAppLocale("pt")).toBe("pt-BR");

    saveAppLocalePreference("en-US");
    expect(window.localStorage.getItem(APP_LOCALE_STORAGE_KEY)).toBe("en-US");
    expect(document.documentElement.lang).toBe("en-US");
    expect(resolveInitialAppLocale()).toBe("en-US");

    // Query parameter wins over saved preference
    expect(resolveLocaleFromSearch("?pin=123456&lang=pt-BR")).toBe("pt-BR");
    window.location.search = "?lang=en-US";
    saveAppLocalePreference("pt-BR");
    expect(resolveInitialAppLocale()).toBe("en-US");
  });

  it("CT06: formats numbers and dates differently according to pt-BR vs en-US", () => {
    const ptNum = formatAppNumber(1250, "pt-BR");
    const enNum = formatAppNumber(1250, "en-US");
    expect(ptNum).not.toBe(enNum);
    expect(enNum).toBe("1,250");
    expect(ptNum).toBe("1.250");

    const sampleIso = "2026-12-22T15:00:00.000Z";
    const ptDate = formatAppDate(sampleIso, "pt-BR", { timeZone: "UTC" });
    const enDate = formatAppDate(sampleIso, "en-US", { timeZone: "UTC" });
    expect(ptDate).not.toBe(enDate);
    expect(enDate).toMatch(/Dec.*22.*2026/);
  });

  it("formats date and time styles without mixing in the default date fields", () => {
    const sampleIso = "2026-12-22T15:30:00.000Z";
    const style = {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "UTC",
    } as const;

    expect(formatAppDate(sampleIso, "pt-BR", style)).toMatch(
      /22\/12\/2026.*15:30/,
    );
    expect(formatAppDate(sampleIso, "en-US", style)).toMatch(/12\/22\/26.*3:30/);
    expect(formatAppDate("sem data", "pt-BR", style)).toBe("sem data");
  });

  it("CT01 & CT04: renders Lobby & LanguageToggle cleanly while keeping question content untranslated", () => {
    const session = makeSampleSession();
    const html = renderToString(
      createElement(
        ThemeProvider,
        null,
        createElement(
          LocaleProvider,
          null,
          createElement(LobbyClient, {
            sessionId: session.sessionId,
            initialSession: session,
          }),
        ),
      ),
    );

    // Language toggle rendered on teacher view with PT-BR active on SSR
    expect(html).toContain("PT-BR");
    expect(html).toContain("EN-US");
    expect(html).toContain("Iniciar Jogo");

    // Original deck content remains verbatim even under en-US lookup helpers
    const enDict = getMessages("en-US");
    expect(enDict.lobby.startGameBtn).toBe("Start Game");
    expect(session.gameDeck.questions[0]?.prompt).toBe(
      "Qual mudança de estado transforma água líquida em vapor?",
    );
    expect(session.gameDeck.questions[0]?.options[0]?.text).toBe("Evaporação");

    const toggleHtml = renderToString(
      createElement(LocaleProvider, null, createElement(LanguageToggle)),
    );
    expect(toggleHtml).toContain('aria-pressed="true"');
    expect(toggleHtml).toContain('aria-pressed="false"');

    // Placeholder interpolation test
    expect(
      formatMessage(enDict.lobby.reviewQuestionsBtn, { count: 12 }),
    ).toBe("Review Questions (12)");
  });

  it("CT03: guarantees student views never expose a LanguageToggle and inherit room locale", () => {
    const pinHtml = renderToString(
      createElement(LocaleProvider, null, createElement(StudentPinEntryClient)),
    );
    expect(pinHtml).toContain("AulaPlay · Entrar na Sala");
    expect(pinHtml).not.toContain("PT-BR");
    expect(pinHtml).not.toContain("EN-US");

    const disabledHtml = renderToString(
      createElement(LocaleProvider, null, createElement(StudentModeDisabledNotice)),
    );
    expect(disabledHtml).toContain("Modo por celular indisponível");
    expect(disabledHtml).not.toContain("PT-BR");
    expect(disabledHtml).not.toContain("EN-US");

    // Verify source guards across student entry & controller files
    const componentsDir = path.resolve(__dirname, "../components");
    for (const file of [
      "StudentPinEntryClient.tsx",
      "StudentControllerClient.tsx",
      "StudentModeDisabledNotice.tsx",
      "CryptoHackStudentPanels.tsx",
    ]) {
      const content = fs.readFileSync(path.join(componentsDir, file), "utf8");
      expect(content).not.toContain("LanguageToggle");
    }

    const sharePanelSrc = fs.readFileSync(
      path.join(componentsDir, "LobbyShareDevicesPanel.tsx"),
      "utf8",
    );
    expect(sharePanelSrc).toContain("locale");
    expect(sharePanelSrc).toContain("lang=");

    const studentCtrlSrc = fs.readFileSync(
      path.join(componentsDir, "StudentControllerClient.tsx"),
      "utf8",
    );
    expect(studentCtrlSrc).toContain("setRoomLocale");
    expect(studentCtrlSrc).toContain("room?.locale");
  });

  it("CT08 & CT09: localizes exit flow, pedagogical thermometer, and CSV report cleanly", () => {
    expect(getExitFlowMessages("pt-BR").studentConfirmTitle).toBe(
      "Sair da partida?",
    );
    expect(getExitFlowMessages("en-US").studentConfirmTitle).toBe(
      "Leave this match?",
    );

    const summary = makeSampleSummary();
    const ptReport = analyzeThermometer(summary, "pt-BR");
    const enReport = analyzeThermometer(summary, "en-US");
    expect(ptReport.isAllMastered).toBe(false);
    expect(enReport.isAllMastered).toBe(false);
    expect(ptReport.statusMessage).not.toBe(enReport.statusMessage);
    expect(ptReport.achievements.at(-1)?.label).toBe("Revisão Concluída");
    expect(enReport.achievements.at(-1)?.label).toBe("Review Complete");

    const ptCsv = buildSummaryCsv(summary, "pt-BR");
    const enCsv = buildSummaryCsv(summary, "en-US");
    expect(ptCsv).not.toBe(enCsv);
    // Original deck question prompt stays untouched in CSV!
    expect(enCsv).toContain("Como se chama a formação das nuvens?");
  });
});
