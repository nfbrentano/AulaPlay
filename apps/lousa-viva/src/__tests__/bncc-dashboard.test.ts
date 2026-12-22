import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameSessionSummary, PublicGameSession } from "@lousa-viva/contracts";
import { BnccEvolutionChart } from "@/components/BnccEvolutionChart";
import { DashboardClient } from "@/components/DashboardClient";
import { isProtectedTeacherPage } from "@/lib/firebase-auth-shared";
import {
  aggregateBnccHistorySummary,
  buildBnccEvolutionSeries,
  filterHistorySessions,
  filterSessionsByPeriod,
} from "@/lib/pedagogical-report";
import type { SavedTeacherSessionEntry } from "@/lib/teacher-firestore";

(globalThis as { React?: typeof React }).React = React;

const replaceSpy = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: replaceSpy,
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/dashboard",
}));

let mockedAuthState = {
  user: null as { uid: string; email?: string } | null,
  loading: false,
  isConfigured: false,
  syncServerSession: vi.fn(async () => true),
  signOutTeacher: vi.fn(async () => {}),
};

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => mockedAuthState,
}));

function makeSessionEntry(options: {
  sessionId: string;
  title: string;
  completedAt: string;
  questionStats: GameSessionSummary["questionStats"];
  deckBnccCodes?: string[];
}): SavedTeacherSessionEntry {
  const bnccCodes =
    options.deckBnccCodes ??
    Array.from(
      new Set(
        options.questionStats
          .map((q) => q.bnccCode)
          .filter((code): code is string => Boolean(code)),
      ),
    );

  const avg =
    options.questionStats.length > 0
      ? Math.round(
          options.questionStats.reduce((sum, q) => sum + q.accuracyPercent, 0) /
            options.questionStats.length,
        )
      : 0;

  const session: PublicGameSession = {
    sessionId: options.sessionId,
    source: "manual_import",
    createdAt: options.completedAt,
    expiresAt: options.completedAt,
    gameDeck: {
      deckId: `deck_${options.sessionId}`,
      lessonId: `lsn_${options.sessionId}`,
      contentHash: `hash_${options.sessionId}`,
      title: options.title,
      metadata: {
        subject: "Ciências",
        grade: "7º Ano",
        bnccCodes,
        extractionMode: "deterministic",
      },
      createdAt: options.completedAt,
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Pergunta 1?",
          options: [
            { id: "A", text: "Sim" },
            { id: "B", text: "Não" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
      ],
    },
  };

  const summary: GameSessionSummary = {
    sessionId: options.sessionId,
    deckId: session.gameDeck.deckId,
    lessonId: session.gameDeck.lessonId,
    lessonTitle: options.title,
    subject: "Ciências",
    grade: "7º Ano",
    bnccCodes,
    mode: "teams_board",
    dynamic: "team_battle",
    totalParticipants: 4,
    overallAccuracy: avg,
    questionStats: options.questionStats,
    completedAt: options.completedAt,
    durationSeconds: 180,
  };

  return {
    sessionId: options.sessionId,
    deckId: session.gameDeck.deckId,
    title: options.title,
    status: "finished",
    session,
    summary,
    updatedAtIso: options.completedAt,
  };
}

describe("Dashboard de Progresso BNCC (SDD 2026-12-22)", () => {
  afterEach(() => {
    replaceSpy.mockReset();
    mockedAuthState = {
      user: null,
      loading: false,
      isConfigured: false,
      syncServerSession: vi.fn(async () => true),
      signOutTeacher: vi.fn(async () => {}),
    };
  });

  it("CT01: aggregates chronological per-session BNCC evolution and consolidated stats", () => {
    const entries: SavedTeacherSessionEntry[] = [
      makeSessionEntry({
        sessionId: "sess_3",
        title: "Sessão 3 (mais recente)",
        completedAt: "2026-12-20T14:00:00.000Z",
        questionStats: [
          {
            questionId: "q1",
            prompt: "Q1",
            correctOptionId: "A",
            bnccCode: "EF07CI01",
            totalAnswers: 10,
            correctAnswers: 9,
            accuracyPercent: 90,
          },
          {
            questionId: "q2",
            prompt: "Q2",
            correctOptionId: "B",
            bnccCode: "EF07CI02",
            totalAnswers: 10,
            correctAnswers: 7,
            accuracyPercent: 70,
          },
        ],
      }),
      makeSessionEntry({
        sessionId: "sess_1",
        title: "Sessão 1 (mais antiga)",
        completedAt: "2026-12-01T14:00:00.000Z",
        questionStats: [
          {
            questionId: "q1",
            prompt: "Q1",
            correctOptionId: "A",
            bnccCode: "EF07CI01",
            totalAnswers: 10,
            correctAnswers: 5,
            accuracyPercent: 50,
          },
        ],
      }),
      makeSessionEntry({
        sessionId: "sess_2",
        title: "Sessão 2 (intermediária)",
        completedAt: "2026-12-10T14:00:00.000Z",
        questionStats: [
          {
            questionId: "q1",
            prompt: "Q1",
            correctOptionId: "A",
            bnccCode: "EF07CI01",
            totalAnswers: 10,
            correctAnswers: 7,
            accuracyPercent: 70,
          },
          {
            questionId: "q2",
            prompt: "Q2",
            correctOptionId: "B",
            bnccCode: "EF07CI02",
            totalAnswers: 10,
            correctAnswers: 4,
            accuracyPercent: 40,
          },
        ],
      }),
    ];

    const evolution = buildBnccEvolutionSeries(entries);
    expect(evolution.sessions.map((s) => s.sessionId)).toEqual([
      "sess_1",
      "sess_2",
      "sess_3",
    ]);

    const ci01 = evolution.series.find((s) => s.bnccCode === "EF07CI01");
    const ci02 = evolution.series.find((s) => s.bnccCode === "EF07CI02");
    expect(ci01?.points.map((p) => p.accuracyPercent)).toEqual([50, 70, 90]);
    expect(ci01?.deltaPercent).toBe(40);
    expect(ci02?.points.map((p) => p.accuracyPercent)).toEqual([40, 70]);
    expect(ci02?.deltaPercent).toBe(30);

    const summary = aggregateBnccHistorySummary(
      entries.map((e) => e.summary!),
    );
    expect(summary.map((item) => item.bnccCode)).toEqual([
      "EF07CI02",
      "EF07CI01",
    ]);
  });

  it("CT02: filters sessions by period (7d, 30d, 90d, all) via filterSessionsByPeriod and filterHistorySessions", () => {
    const now = new Date("2026-12-22T12:00:00.000Z");
    const entries = [
      makeSessionEntry({
        sessionId: "old_120d",
        title: "Sessão antiga",
        completedAt: "2026-08-15T12:00:00.000Z",
        questionStats: [],
      }),
      makeSessionEntry({
        sessionId: "mid_45d",
        title: "Sessão 45 dias",
        completedAt: "2026-11-07T12:00:00.000Z",
        questionStats: [],
      }),
      makeSessionEntry({
        sessionId: "recent_10d",
        title: "Sessão 10 dias",
        completedAt: "2026-12-12T12:00:00.000Z",
        questionStats: [],
      }),
      makeSessionEntry({
        sessionId: "recent_2d",
        title: "Sessão 2 dias",
        completedAt: "2026-12-20T12:00:00.000Z",
        questionStats: [],
      }),
    ];

    expect(
      filterSessionsByPeriod(entries, "7d", now).map((e) => e.sessionId),
    ).toEqual(["recent_2d"]);

    expect(
      filterSessionsByPeriod(entries, "30d", now).map((e) => e.sessionId),
    ).toEqual(["recent_10d", "recent_2d"]);

    expect(
      filterHistorySessions(entries, "", { period: "30d", now }).map(
        (e) => e.sessionId,
      ),
    ).toEqual(["recent_10d", "recent_2d"]);

    expect(
      filterSessionsByPeriod(entries, "90d", now).map((e) => e.sessionId),
    ).toEqual(["mid_45d", "recent_10d", "recent_2d"]);

    expect(filterSessionsByPeriod(entries, "all", now)).toHaveLength(4);
  });

  it("CT03 & CT04: guards unauthenticated /dashboard access and renders empty state when no BNCC data exists", () => {
    expect(isProtectedTeacherPage("/dashboard")).toBe(true);

    // Unauthenticated when Firebase is configured -> returns empty without rendering DashboardClient
    mockedAuthState = {
      user: null,
      loading: false,
      isConfigured: true,
      syncServerSession: vi.fn(async () => true),
      signOutTeacher: vi.fn(async () => {}),
    };
    const blockedHtml = renderToString(createElement(DashboardClient));
    expect(blockedHtml).toBe("");

    // Authenticated teacher with no BNCC sessions -> renders empty message safely
    mockedAuthState = {
      user: { uid: "teacher_1", email: "prof@escola.br" },
      loading: false,
      isConfigured: false,
      syncServerSession: vi.fn(async () => true),
      signOutTeacher: vi.fn(async () => {}),
    };
    const emptyHtml = renderToString(
      createElement(DashboardClient, { initialSessions: [] }),
    );
    expect(emptyHtml).toContain("Dashboard de Progresso");
    expect(emptyHtml).toContain("Nenhuma competência BNCC registrada ainda");
  });

  it("CT06: BnccEvolutionChart renders inline responsive SVG with polylines, points and legend", () => {
    const evolution = buildBnccEvolutionSeries([
      makeSessionEntry({
        sessionId: "s1",
        title: "Aula 1",
        completedAt: "2026-12-01T12:00:00.000Z",
        questionStats: [
          {
            questionId: "q1",
            prompt: "Q1",
            correctOptionId: "A",
            bnccCode: "EF06CI01",
            totalAnswers: 10,
            correctAnswers: 6,
            accuracyPercent: 60,
          },
        ],
      }),
      makeSessionEntry({
        sessionId: "s2",
        title: "Aula 2",
        completedAt: "2026-12-15T12:00:00.000Z",
        questionStats: [
          {
            questionId: "q1",
            prompt: "Q1",
            correctOptionId: "A",
            bnccCode: "EF06CI01",
            totalAnswers: 10,
            correctAnswers: 9,
            accuracyPercent: 90,
          },
        ],
      }),
    ]);

    const chartHtml = renderToString(
      createElement(BnccEvolutionChart, {
        sessions: evolution.sessions,
        series: evolution.series,
      }),
    );

    expect(chartHtml).toContain('viewBox="0 0 800 340"');
    expect(chartHtml).toContain("<polyline");
    expect(chartHtml).toContain("<circle");
    expect(chartHtml).toContain("EF06CI01");
    expect(chartHtml).toContain("+30%");
    expect(chartHtml).toContain("Meta 70%");
  });
});
