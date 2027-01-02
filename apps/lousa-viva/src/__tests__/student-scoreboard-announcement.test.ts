// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { getStudentScoreboardAnnouncement } from "@/lib/arena-announcement";
import { EN_US_MESSAGES, PT_BR_MESSAGES } from "@/lib/i18n";
import type { LiveRoomDoc, LiveRoomPlayerDoc } from "@/lib/live-room-firestore";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const mocks = vi.hoisted(() => ({
  room: null as LiveRoomDoc | null,
  player: null as LiveRoomPlayerDoc | null,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/j/482910",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/live-room-firestore", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/live-room-firestore")>();
  return {
    ...actual,
    getOrCreateStudentPlayerId: () => "player-secret-1",
    subscribeToLiveRoom: (_pin: string, onNext: (room: unknown) => void) => {
      onNext(mocks.room);
      return () => {};
    },
    subscribeToSinglePlayer: (
      _pin: string,
      _playerId: string,
      onNext: (player: unknown) => void,
    ) => {
      onNext(mocks.player);
      return () => {};
    },
  };
});

import { StudentControllerClient } from "@/components/StudentControllerClient";
import { toPublicPlayerId } from "@/lib/crypto-hack";

function makeRoom(overrides: Partial<LiveRoomDoc> = {}): LiveRoomDoc {
  return {
    pin: "482910",
    sessionId: "sess_1",
    title: "Aula de teste",
    locale: "pt-BR",
    dynamic: "classic",
    pacingMode: "live_sync",
    phase: "SCOREBOARD",
    allowCustomName: false,
    teamCount: null,
    teamStandings: [],
    currentQuestionIndex: 0,
    totalQuestions: 1,
    currentQuestion: null,
    questionsPublic: [],
    rankings: [],
    playerCount: 2,
    answeredCount: 2,
    answerCounts: {},
    startedAtMs: 1,
    updatedAtMs: 2,
    expiresAtMs: Date.now() + 60_000,
    ...overrides,
  } as LiveRoomDoc;
}

function makePlayer(overrides: Partial<LiveRoomPlayerDoc> = {}): LiveRoomPlayerDoc {
  return {
    playerId: "player-secret-1",
    nickname: "Coruja Azul",
    score: 1178,
    correctCount: 1,
    answeredCount: 1,
    streak: 1,
    totalResponseMs: 1200,
    teamId: "team_1",
    kicked: false,
    left: false,
    lastFeedback: null,
    joinedAtMs: 1,
    ...overrides,
  };
}

describe("student scoreboard screen-reader announcement", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    mocks.room = null;
    mocks.player = null;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderScoreboard(
    room: LiveRoomDoc,
    player: LiveRoomPlayerDoc,
  ): Promise<{ heading: string; announced: string }> {
    mocks.room = room;
    mocks.player = player;
    await act(async () => {
      root.unmount();
      root = createRoot(container);
      root.render(
        createElement(
          LocaleProvider,
          null,
          createElement(
            PreferencesProvider,
            null,
            createElement(StudentControllerClient, { pin: room.pin }),
          ),
        ),
      );
    });
    return {
      heading: container.querySelector("h1")?.textContent?.trim() ?? "",
      announced:
        container.querySelector('p[role="status"].visually-hidden')?.textContent?.trim() ??
        "",
    };
  }

  it("CT01 (CA01, RNF01): announces team rank matching the visible rank in pt-BR and en-US", async () => {
    const teamRoomBase = {
      teamCount: 2,
      teamStandings: [
        { teamId: "team_1", rank: 1, score: 1178, correctCount: 1, members: 1 },
        { teamId: "team_2", rank: 2, score: 500, correctCount: 1, members: 1 },
      ],
      // Simulates production bug: individual ranking entry absent while team rank is #1
      rankings: [],
    };

    const pt = await renderScoreboard(
      makeRoom({ ...teamRoomBase, locale: "pt-BR" }),
      makePlayer({ teamId: "team_1", score: 1178 }),
    );
    expect(pt.heading).toBe("#1");
    expect(pt.announced).toBe("Placar: posição 1. 1.178 pontos");

    const en = await renderScoreboard(
      makeRoom({
        ...teamRoomBase,
        locale: "en-US",
        // Even when an individual ranking exists with a different position, team rank wins
        rankings: [
          {
            playerId: toPublicPlayerId("player-secret-1"),
            nickname: "Coruja Azul",
            rank: 4,
            score: 1178,
            correctCount: 1,
            answeredCount: 1,
          },
        ],
      }),
      makePlayer({ teamId: "team_1", score: 1178 }),
    );
    expect(en.heading).toBe("#1");
    expect(en.announced).toBe("Scoreboard: position 1. 1,178 points");
  });

  it("CT02 (CA02): announces individual student rank in solo mode", async () => {
    const result = await renderScoreboard(
      makeRoom({
        locale: "pt-BR",
        teamCount: null,
        rankings: [
          {
            playerId: "other-player",
            nickname: "Lobo Verde",
            rank: 1,
            score: 1500,
            correctCount: 2,
            answeredCount: 2,
          },
          {
            playerId: toPublicPlayerId("player-secret-1"),
            nickname: "Coruja Azul",
            rank: 2,
            score: 1178,
            correctCount: 1,
            answeredCount: 1,
          },
        ],
      }),
      makePlayer({ teamId: null, score: 1178 }),
    );

    expect(result.heading).toBe("#2");
    expect(result.announced).toBe("Placar: posição 2. 1.178 pontos");
  });

  it("CT03 (CA03): does not announce a dash when no rank is calculated yet", async () => {
    const teamNoRank = await renderScoreboard(
      makeRoom({
        locale: "pt-BR",
        teamCount: 2,
        teamStandings: [],
        rankings: [],
      }),
      makePlayer({ teamId: "team_1", score: 1178 }),
    );
    expect(teamNoRank.announced).toBe("Placar: 1.178 pontos");
    expect(teamNoRank.announced).not.toContain("-");

    const soloNoRank = await renderScoreboard(
      makeRoom({
        locale: "en-US",
        teamCount: null,
        rankings: [],
      }),
      makePlayer({ teamId: null, score: 1178 }),
    );
    expect(soloNoRank.announced).toBe("Scoreboard: 1,178 points");
    expect(soloNoRank.announced).not.toContain("-");
  });

  it("formats helper output for missing, invalid, and valid ranks", () => {
    expect(getStudentScoreboardAnnouncement(1, "1.178 pontos", PT_BR_MESSAGES)).toBe(
      "Placar: posição 1. 1.178 pontos",
    );
    expect(getStudentScoreboardAnnouncement(undefined, "1.178 pontos", PT_BR_MESSAGES)).toBe(
      "Placar: 1.178 pontos",
    );
    expect(getStudentScoreboardAnnouncement(null, "1,178 points", EN_US_MESSAGES)).toBe(
      "Scoreboard: 1,178 points",
    );
    expect(getStudentScoreboardAnnouncement(0, "1.178 pontos", PT_BR_MESSAGES)).toBe(
      "Placar: 1.178 pontos",
    );
    expect(getStudentScoreboardAnnouncement(Number.NaN, "1,178 points", EN_US_MESSAGES)).toBe(
      "Scoreboard: 1,178 points",
    );
  });
});
