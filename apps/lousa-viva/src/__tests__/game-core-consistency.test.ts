import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { describe, expect, it, vi } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ArenaFooter } from "@/components/arena/ArenaFooter";
import { ArenaStageContent } from "@/components/arena/ArenaStageContent";
import {
  GameBoardGrid,
  GameFeedbackBanner,
  GameScoreBoard,
  GameStatusBar,
} from "@/components/game";
import { computeArenaViewModel } from "@/lib/arena-view-model";
import {
  createInitialMatchState,
  gameReducer,
  getCurrentQuestion,
  type GameDynamic,
} from "@/lib/game-engine";
import {
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
  auditDictionaryKeyParity,
} from "@/lib/i18n";

describe("Game Core Visual Consistency (SDD 2026-12-22)", () => {
  it("CT01 & CA01: shared GameStatusBar, GameScoreBoard and GameBoardGrid exist in components/game/ without dynamic-specific logic", () => {
    const gameDir = path.resolve(process.cwd(), "src/components/game");
    const requiredFiles = [
      "GameStatusBar.tsx",
      "GameScoreBoard.tsx",
      "GameBoardGrid.tsx",
      "GameFeedbackBanner.tsx",
      "GameIcons.tsx",
      "index.ts",
    ];
    for (const file of requiredFiles) {
      const full = path.join(gameDir, file);
      expect(fs.existsSync(full), `Missing ${file} in components/game/`).toBe(
        true,
      );
    }

    for (const file of [
      "GameStatusBar.tsx",
      "GameScoreBoard.tsx",
      "GameBoardGrid.tsx",
    ]) {
      const src = fs.readFileSync(path.join(gameDir, file), "utf8");
      expect(src).not.toMatch(
        /tug_of_war|memory_game|open_the_box|gameshow_quiz|collective_challenge|team_battle/,
      );
      expect(src).toContain("/**");
    }

    const html = renderToString(
      createElement(
        "div",
        null,
        createElement(GameStatusBar, {
          label: "Progresso",
          value: "2/6",
          turnLabel: "Equipe Azul",
          turnColor: "#0369A1",
          statusBadge: { label: "Aguardando", tone: "warning" },
        }),
        createElement(GameScoreBoard, {
          variant: "chips",
          onSelectTeam: vi.fn(),
          teams: [
            {
              id: "t1",
              name: "Equipe Azul",
              color: "#0369A1",
              scoreText: "200",
              isActive: true,
            },
          ],
        }),
        createElement(
          GameBoardGrid,
          { columnsClass: "grid-cols-2" },
          createElement("div", null, "Cell 1"),
        ),
      ),
    );
    expect(html).toContain("Progresso");
    expect(html).toContain("2/6");
    expect(html).toContain("Equipe Azul");
    expect(html).toContain("min-h-[44px]");
  });

  it("CT02 & CT10: all delivered stages consume @/components/game and ArenaClient.tsx is <= 600 lines", () => {
    const componentsDir = path.resolve(process.cwd(), "src/components");
    const consumers = [
      "TugOfWarStage.tsx",
      "GameshowBonusStage.tsx",
      "OpenTheBoxBoard.tsx",
      "MemoryBoardClient.tsx",
      "arena/ArenaScoreboardView.tsx",
      "arena/ArenaStageContent.tsx",
    ];
    for (const rel of consumers) {
      const src = fs.readFileSync(path.join(componentsDir, rel), "utf8");
      expect(src, `${rel} must import from @/components/game`).toContain(
        "@/components/game",
      );
    }

    const arenaLines = fs
      .readFileSync(path.join(componentsDir, "ArenaClient.tsx"), "utf8")
      .split("\n").length;
    expect(arenaLines).toBeLessThanOrEqual(600);
  });

  it("CT03 & CT08: GameFeedbackBanner renders all 4 semantic tones and components/game/ uses only theme tokens", () => {
    for (const tone of ["success", "warning", "error", "info"] as const) {
      const html = renderToString(
        createElement(GameFeedbackBanner, {
          tone,
          title: `Feedback ${tone}`,
          detail: "Detalhe",
        }),
      );
      expect(html).toContain(`Feedback ${tone}`);
      expect(html).toContain('role="status"');
    }

    const gameDir = path.resolve(process.cwd(), "src/components/game");
    for (const file of fs.readdirSync(gameDir)) {
      const src = fs.readFileSync(path.join(gameDir, file), "utf8");
      expect(src).not.toMatch(/style=\{\{[^}]*#[0-9a-fA-F]{3,8}/);
      expect(src).not.toContain("rgb(");
      expect(src).not.toContain("rgba(");
    }
  });

  it("CT04 & CT05: game components and arena/boards i18n dictionaries contain zero UI emojis and pass 1:1 key parity", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );

    const componentsDir = path.resolve(process.cwd(), "src/components");
    const gameFiles = [
      "ArenaClient.tsx",
      "TugOfWarStage.tsx",
      "GameshowBonusStage.tsx",
      "OpenTheBoxBoard.tsx",
      "MemoryBoardClient.tsx",
      ...fs
        .readdirSync(path.join(componentsDir, "arena"))
        .map((f) => path.join("arena", f)),
      ...fs
        .readdirSync(path.join(componentsDir, "game"))
        .map((f) => path.join("game", f)),
    ];

    const uiEmojiPattern = /[🃏🎁🎉🎡⚡🔥🏆]/u;

    for (const rel of gameFiles) {
      const src = fs.readFileSync(path.join(componentsDir, rel), "utf8");
      expect(
        src,
        `Found pictographic emoji in ${rel}`,
      ).not.toMatch(uiEmojiPattern);
    }

    for (const dict of [PT_BR_MESSAGES, EN_US_MESSAGES]) {
      for (const section of [dict.arena, dict.boards]) {
        for (const [key, value] of Object.entries(section)) {
          expect(
            value,
            `Found pictographic emoji in i18n key ${key}`,
          ).not.toMatch(uiEmojiPattern);
        }
      }
    }
  });

  it("CT12-auto: runs complete match lifecycle and renders stage/footer cleanly across all 6 delivered dynamics", () => {
    const sampleSession: PublicGameSession = {
      sessionId: "sess_consistency_e2e",
      source: "demo",
      createdAt: "2026-12-22T12:00:00.000Z",
      expiresAt: "2026-12-22T16:00:00.000Z",
      gameDeck: {
        deckId: "deck_consistency",
        lessonId: "lesson_consistency",
        contentHash: "hash_consistency",
        title: "Sistema Solar",
        metadata: {
          subject: "Ciências",
          grade: "6º Ano",
          bnccCodes: ["EF06CI01"],
          extractionMode: "deterministic",
        },
        createdAt: "2026-12-22T12:00:00.000Z",
        questions: [
          {
            id: "q1",
            type: "multiple_choice",
            prompt: "Qual é o planeta mais próximo do Sol?",
            options: [
              { id: "A", text: "Mercúrio" },
              { id: "B", text: "Vênus" },
              { id: "C", text: "Terra" },
              { id: "D", text: "Marte" },
            ],
            correctOptionId: "A",
            timeLimitSeconds: 30,
            points: 100,
            confidence: "high",
          },
          {
            id: "q2",
            type: "multiple_choice",
            prompt: "Qual planeta é conhecido pelos anéis visíveis?",
            options: [
              { id: "A", text: "Júpiter" },
              { id: "B", text: "Saturno" },
              { id: "C", text: "Urano" },
              { id: "D", text: "Netuno" },
            ],
            correctOptionId: "B",
            timeLimitSeconds: 30,
            points: 100,
            confidence: "high",
          },
        ],
      },
    };

    const deliveredDynamics: GameDynamic[] = [
      "team_battle",
      "classic",
      "collective_challenge",
      "tug_of_war",
      "open_the_box",
      "memory_game",
    ];

    for (const dynamic of deliveredDynamics) {
      let state = createInitialMatchState(sampleSession);
      state = gameReducer(state, { type: "SET_DYNAMIC", dynamic });
      state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

      const vm = computeArenaViewModel(state, false);
      const q = getCurrentQuestion(state)!;
      const html = renderToString(
        createElement(
          LocaleProvider,
          null,
          createElement(
            "div",
            null,
            createElement(ArenaStageContent, {
              state,
              currentQuestion: q,
              activeQuestions: vm.activeQuestions,
              activeTeam: vm.activeTeam,
              isRevealed: vm.isRevealed,
              isOpenBoxGrid: vm.isOpenBoxGrid,
              isWheelSpinScreen: vm.isWheelSpinScreen,
              hideUnjumbleLiteralPrompt: vm.hideUnjumbleLiteralPrompt,
              showImage: vm.showImage,
              theme: "light",
              gameshowTimerPercent: vm.gameshowTimerPercent,
              gameshowActiveMultiplier: vm.gameshowActiveMultiplier,
              collectiveSelectedOption: vm.collectiveSelectedOption,
              onOpenZoom: vi.fn(),
              onImageError: vi.fn(),
              onOpenEndConfirm: vi.fn(),
              dispatchAction: vi.fn(),
            }),
            createElement(ArenaFooter, {
              state,
              activeTeam: vm.activeTeam,
              totalActiveQuestions: vm.activeQuestions.length,
              isOpenBoxGrid: vm.isOpenBoxGrid,
              isWheelSpinScreen: vm.isWheelSpinScreen,
              isLastWheelTurn: vm.isLastWheelTurn,
              tugKnockoutReached: vm.tugKnockoutReached,
              openBoxRemainingClosed: vm.openBoxRemainingClosed,
              gameshowBonusInterval: vm.gameshowState?.bonusInterval ?? 0,
              collectiveSelectedOption: vm.collectiveSelectedOption,
              theme: "light",
              dispatchAction: vi.fn(),
            }),
          ),
        ),
      );

      expect(html).not.toMatch(/[🃏🎁🎉🎡⚡🔥🏆]/u);
      expect(html).toContain("min-h-[44px]");

      if (dynamic === "memory_game") {
        const board = state.memoryBoard!;
        for (const qCard of board.cards.filter((c) => c.face === "question")) {
          const matchCard = board.cards.find(
            (c) => c.face === "answer" && c.pairId === qCard.pairId,
          )!;
          state = gameReducer(state, { type: "MEMORY_FLIP_CARD", cardId: qCard.id });
          state = gameReducer(state, { type: "MEMORY_FLIP_CARD", cardId: matchCard.id });
        }
      } else if (dynamic === "open_the_box") {
        for (const box of state.openBoxBoard!.boxes) {
          state = gameReducer(state, { type: "OPEN_BOX_SELECT", boxNumber: box.boxNumber });
          const activeQ = getCurrentQuestion(state)!;
          state = gameReducer(state, {
            type: "SELECT_TEAM_OPTION",
            teamId: state.activeTeamId,
            optionId: activeQ.correctOptionId,
          });
          state = gameReducer(state, { type: "REVEAL_ANSWER" });
          state = gameReducer(state, { type: "ADVANCE_STEP" });
        }
      } else if (dynamic === "tug_of_war") {
        for (let i = 0; i < 2; i += 1) {
          const activeQ = getCurrentQuestion(state)!;
          state = gameReducer(state, {
            type: "TUG_OF_WAR_ANSWER",
            teamId: state.teams[0]!.id,
            optionId: activeQ.correctOptionId,
          });
          state = gameReducer(state, { type: "ADVANCE_STEP" });
          if (state.phase === "FINISHED") break;
        }
      } else {
        for (let i = 0; i < 2; i += 1) {
          const activeQ = getCurrentQuestion(state)!;
          state = gameReducer(state, {
            type: "SELECT_TEAM_OPTION",
            teamId: state.activeTeamId,
            optionId: activeQ.correctOptionId,
          });
          state = gameReducer(state, { type: "REVEAL_ANSWER" });
          state = gameReducer(state, { type: "ADVANCE_STEP" });
          if (state.phase === "SCOREBOARD") {
            state = gameReducer(state, { type: "ADVANCE_STEP" });
          }
          if (state.phase === "FINISHED") break;
        }
      }

      expect(state.phase, `Expected FINISHED for ${dynamic}`).toBe("FINISHED");
    }
  });
});
