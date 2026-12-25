import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { describe, expect, it, vi } from "vitest";
import type { GameSessionSummary, PublicGameSession } from "@lousa-viva/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/lobby/sess_btn_test",
  useSearchParams: () => new URLSearchParams(),
}));

import { LocaleProvider } from "@/components/LocaleProvider";
import { LobbyClient, getDynamicCards } from "@/components/LobbyClient";
import { ResultsClient } from "@/components/ResultsClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import {
  ArrowRightIcon,
  CloseIcon,
  DownloadIcon,
  DynamicIcon,
  GameButton,
  PlayIcon,
} from "@/components/ui";
import type { GameDynamic } from "@/lib/game-engine";
import {
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
  auditDictionaryKeyParity,
} from "@/lib/i18n";

const ALL_12_DYNAMICS: readonly GameDynamic[] = [
  "team_battle",
  "classic",
  "collective_challenge",
  "tug_of_war",
  "memory_game",
  "gameshow_quiz",
  "open_the_box",
  "anagram",
  "speaking_cards",
  "unjumble",
  "flash_cards",
  "spin_the_wheel",
];

function makeSampleSession(): PublicGameSession {
  return {
    sessionId: "sess_btn_test",
    source: "demo",
    createdAt: "2026-12-22T12:00:00.000Z",
    expiresAt: "2026-12-22T16:00:00.000Z",
    gameDeck: {
      deckId: "deck_btn",
      lessonId: "lesson_btn",
      contentHash: "hash_btn",
      title: "Ecossistemas Brasileiros",
      metadata: {
        subject: "Ciências",
        grade: "7º Ano",
        bnccCodes: ["EF07CI07"],
        extractionMode: "deterministic",
      },
      createdAt: "2026-12-22T12:00:00.000Z",
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual bioma brasileiro possui maior biodiversidade?",
          options: [
            { id: "A", text: "Amazônia" },
            { id: "B", text: "Pampa" },
            { id: "C", text: "Caatinga" },
            { id: "D", text: "Pantanal" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
      ],
    },
  };
}

function makeSampleSummary(dynamic: GameDynamic = "tug_of_war"): GameSessionSummary {
  return {
    sessionId: "sess_btn_summary",
    deckId: "deck_btn",
    lessonId: "lesson_btn",
    lessonTitle: "Ecossistemas Brasileiros",
    subject: "Ciências",
    grade: "7º Ano",
    bnccCodes: ["EF07CI07"],
    mode: "teams_board",
    dynamic,
    totalParticipants: 2,
    completedAt: "2026-12-22T15:00:00.000Z",
    durationSeconds: 120,
    overallAccuracy: 100,
    teamRankings: [
      { rank: 1, teamName: "Equipe A", score: 500, correctCount: 1 },
      { rank: 2, teamName: "Equipe B", score: 300, correctCount: 0 },
    ],
    questionStats: [
      {
        questionId: "q1",
        prompt: "Qual bioma brasileiro possui maior biodiversidade?",
        bnccCode: "EF07CI07",
        correctOptionId: "A",
        totalAnswers: 2,
        correctAnswers: 2,
        accuracyPercent: 100,
      },
    ],
  };
}

describe("GameButton & 12 Dynamic SVG Icons (SDD 2026-12-22)", () => {
  it("CT01 & CA01: GameButton renders all variants, sizes, link mode, disabled, loading and 44px focus styles", () => {
    const variants = ["primary", "secondary", "ghost", "danger"] as const;
    const sizes = ["sm", "md", "lg"] as const;

    for (const variant of variants) {
      for (const size of sizes) {
        const html = renderToString(
          createElement(
            GameButton,
            {
              variant,
              size,
              leftIcon: createElement(PlayIcon),
              rightIcon: createElement(ArrowRightIcon),
            },
            `Ação ${variant} ${size}`,
          ),
        );
        expect(html).toContain(`Ação ${variant} ${size}`);
        expect(html).toContain("touch-target");
        expect(html).toContain("focus-visible:outline");
        expect(html).toContain(size === "lg" ? "min-h-[48px]" : "min-h-[44px]");
      }
    }

    const iconHtml = renderToString(
      createElement(
        GameButton,
        { variant: "icon", "aria-label": "Fechar modal" },
        createElement(CloseIcon),
      ),
    );
    expect(iconHtml).toContain('aria-label="Fechar modal"');
    expect(iconHtml).toContain("min-w-[44px]");

    const loadingHtml = renderToString(
      createElement(
        GameButton,
        {
          variant: "primary",
          loading: true,
          leftIcon: createElement(DownloadIcon),
        },
        "Exportando",
      ),
    );
    expect(loadingHtml).toContain('aria-busy="true"');
    expect(loadingHtml).toContain("disabled");
    expect(loadingHtml).toContain("loading-spinner");

    const linkHtml = renderToString(
      createElement(GameButton, { variant: "secondary", href: "/dashboard" }, "Dashboard"),
    );
    expect(linkHtml).toContain("<a ");
    expect(linkHtml).toContain('href="/dashboard"');
    expect(linkHtml).toContain("touch-target");
  });

  it("CT02 & CA02: removes duplicate manual button class pairs from all classroom flow screens", () => {
    const componentsDir = path.resolve(process.cwd(), "src/components");
    const targetFiles = [
      "LauncherClient.tsx",
      "LobbyClient.tsx",
      "ArenaClient.tsx",
      "ResultsClient.tsx",
      "DashboardClient.tsx",
      "HistoryClient.tsx",
      "SavedDecksOrganizer.tsx",
      "UserMenu.tsx",
      "DeckTranslationModal.tsx",
      "QuestionReviewDrawer.tsx",
      "ReviewMissedModal.tsx",
      "GameshowBonusStage.tsx",
      "FlashCardsStage.tsx",
      "SpinWheelStage.tsx",
      "LobbyShareDevicesPanel.tsx",
      ...fs
        .readdirSync(path.join(componentsDir, "arena"))
        .map((f) => path.join("arena", f)),
    ];

    const buttonTagPattern = /<(?:button|Link|a)\b[\s\S]*?>/g;
    for (const rel of targetFiles) {
      const src = fs.readFileSync(path.join(componentsDir, rel), "utf8");
      const matches = src.match(buttonTagPattern) ?? [];
      for (const tag of matches) {
        expect(
          tag,
          `Found manual secondary button pair in ${rel}: ${tag}`,
        ).not.toContain("rounded-lg border border-slate-300");
        expect(
          tag,
          `Found manual primary button pair in ${rel}: ${tag}`,
        ).not.toMatch(/rounded-(?:xl|control) bg-(?:indigo-600|primary)\b/);
      }
    }
  });

  it("CT03 & CA03: renders 12 unique outline SVG icons (1 per game dynamic) with zero duplicates", () => {
    const renderedPaths = new Set<string>();
    for (const dynamic of ALL_12_DYNAMICS) {
      const svgHtml = renderToString(
        createElement(DynamicIcon, { dynamic, className: "h-6 w-6" }),
      );
      expect(svgHtml).toContain(`data-dynamic-icon="${dynamic}"`);
      expect(svgHtml).toContain('aria-hidden="true"');
      expect(svgHtml).toContain('stroke="currentColor"');
      expect(svgHtml).toContain('stroke-width="2"');

      const innerGeometry = svgHtml
        .replace(/data-dynamic-icon="[^"]+"/, "")
        .trim();
      expect(
        renderedPaths.has(innerGeometry),
        `Duplicate SVG geometry detected for ${dynamic}`,
      ).toBe(false);
      renderedPaths.add(innerGeometry);
    }
    expect(renderedPaths.size).toBe(12);

    const cards = getDynamicCards(PT_BR_MESSAGES);
    expect(cards).toHaveLength(12);
    expect(new Set(cards.map((c) => c.id)).size).toBe(12);
    for (const card of cards) {
      const cardIconHtml = renderToString(card.icon as React.ReactElement);
      expect(cardIconHtml).toContain(`data-dynamic-icon="${card.id}"`);
    }
  });

  it("CT04 & CA04: displays the dynamic icon in Lobby cards, Lobby header badge, Results header badge and History entries", () => {
    const session = makeSampleSession();
    const lobbyHtml = renderToString(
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
    for (const dynamic of ALL_12_DYNAMICS) {
      expect(lobbyHtml).toContain(`data-dynamic-icon="${dynamic}"`);
    }

    const resultsHtml = renderToString(
      createElement(
        ThemeProvider,
        null,
        createElement(
          LocaleProvider,
          null,
          createElement(ResultsClient, {
            sessionId: "sess_btn_summary",
            initialSummary: makeSampleSummary("spin_the_wheel"),
            initialSession: session,
          }),
        ),
      ),
    );
    expect(resultsHtml).toContain('data-dynamic-icon="spin_the_wheel"');
    expect(resultsHtml).toContain("Resultado Roleta da Sorte");

    const historySource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/HistoryClient.tsx"),
      "utf8",
    );
    expect(historySource).toContain("<DynamicIcon");
    expect(historySource).toContain("dynamicIconId");
  });

  it("CT05 & CT10 (CA05, CA11): button labels contain zero inline decorative glyphs and preserve pt-BR/en-US parity", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );

    const buttonKeys: Array<[string, string, string]> = [
      ["common.backHome", PT_BR_MESSAGES.common.backHome, EN_US_MESSAGES.common.backHome],
      ["common.previous", PT_BR_MESSAGES.common.previous, EN_US_MESSAGES.common.previous],
      ["common.next", PT_BR_MESSAGES.common.next, EN_US_MESSAGES.common.next],
      ["common.nextQuestion", PT_BR_MESSAGES.common.nextQuestion, EN_US_MESSAGES.common.nextQuestion],
      ["common.finishGame", PT_BR_MESSAGES.common.finishGame, EN_US_MESSAGES.common.finishGame],
      ["dashboard.startNewLesson", PT_BR_MESSAGES.dashboard.startNewLesson, EN_US_MESSAGES.dashboard.startNewLesson],
      ["history.dashboardBtn", PT_BR_MESSAGES.history.dashboardBtn, EN_US_MESSAGES.history.dashboardBtn],
      ["history.startNewLesson", PT_BR_MESSAGES.history.startNewLesson, EN_US_MESSAGES.history.startNewLesson],
      ["launcher.dashboardBtn", PT_BR_MESSAGES.launcher.dashboardBtn, EN_US_MESSAGES.launcher.dashboardBtn],
      ["lobby.exportPptx", PT_BR_MESSAGES.lobby.exportPptx, EN_US_MESSAGES.lobby.exportPptx],
      ["lobby.exportPdf", PT_BR_MESSAGES.lobby.exportPdf, EN_US_MESSAGES.lobby.exportPdf],
      ["lobby.startGameBtn", PT_BR_MESSAGES.lobby.startGameBtn, EN_US_MESSAGES.lobby.startGameBtn],
      ["lobby.headerBackHomeBtn", PT_BR_MESSAGES.lobby.headerBackHomeBtn, EN_US_MESSAGES.lobby.headerBackHomeBtn],
      ["lobby.continueGameBtn", PT_BR_MESSAGES.lobby.continueGameBtn, EN_US_MESSAGES.lobby.continueGameBtn],
      ["lobby.continueCompactBtn", PT_BR_MESSAGES.lobby.continueCompactBtn, EN_US_MESSAGES.lobby.continueCompactBtn],
      ["arena.nextQuestionArrow", PT_BR_MESSAGES.arena.nextQuestionArrow, EN_US_MESSAGES.arena.nextQuestionArrow],
      ["arena.seeClassResultBtn", PT_BR_MESSAGES.arena.seeClassResultBtn, EN_US_MESSAGES.arena.seeClassResultBtn],
      ["arena.seeChampionBtn", PT_BR_MESSAGES.arena.seeChampionBtn, EN_US_MESSAGES.arena.seeChampionBtn],
      ["arena.seePodiumBtn", PT_BR_MESSAGES.arena.seePodiumBtn, EN_US_MESSAGES.arena.seePodiumBtn],
      ["arena.backToBoxesBtn", PT_BR_MESSAGES.arena.backToBoxesBtn, EN_US_MESSAGES.arena.backToBoxesBtn],
      ["arena.backToWheelBtn", PT_BR_MESSAGES.arena.backToWheelBtn, EN_US_MESSAGES.arena.backToWheelBtn],
      ["arena.openBonusRoundBtn", PT_BR_MESSAGES.arena.openBonusRoundBtn, EN_US_MESSAGES.arena.openBonusRoundBtn],
      ["arena.seeScoreboardBtn", PT_BR_MESSAGES.arena.seeScoreboardBtn, EN_US_MESSAGES.arena.seeScoreboardBtn],
      ["boards.flashUndoBtn", PT_BR_MESSAGES.boards.flashUndoBtn, EN_US_MESSAGES.boards.flashUndoBtn],
      ["boards.gameshowContinueBtn", PT_BR_MESSAGES.boards.gameshowContinueBtn, EN_US_MESSAGES.boards.gameshowContinueBtn],
    ];

    const glyphPattern = /[→←⬇📊]/u;
    for (const [keyPath, ptVal, enVal] of buttonKeys) {
      expect(ptVal, `Inline glyph in pt-BR ${keyPath}`).not.toMatch(glyphPattern);
      expect(enVal, `Inline glyph in en-US ${keyPath}`).not.toMatch(glyphPattern);
    }
  });

  it("CT06 & CT08 (CA06, CA08, CA09): enforces >= 44px --target-size on all devices and token-only UI components", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("--target-size: 44px;");
    expect(css).not.toContain("--target-size: 24px;");
    expect(css).toContain("min-block-size: var(--target-size);");
    expect(css).toContain("min-inline-size: var(--target-size);");

    const uiDir = path.resolve(process.cwd(), "src/components/ui");
    for (const file of fs.readdirSync(uiDir)) {
      const src = fs.readFileSync(path.join(uiDir, file), "utf8");
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(src).not.toContain("rgb(");
      expect(src).not.toContain("rgba(");
    }

    const arenaHeaderSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/arena/ArenaHeader.tsx"),
      "utf8",
    );
    expect(arenaHeaderSource).toContain(
      "w-full sm:w-auto sm:min-w-[220px] sm:flex-1",
    );
  });
});
