import { describe, expect, it } from "vitest";
import type { GameSessionSummary } from "@lousa-viva/contracts";
import { aggregateBnccHistorySummary } from "@/lib/pedagogical-report";
import {
  EMPTY_MATCH_FILTERS,
  buildMatchesCsv,
  csvCell,
  filterMatches,
  normalizeClassGroup,
} from "@/lib/match-filters";
import { matchReportPath, roomMatchId } from "@/lib/finish-match";
import {
  loadDeviceRecord,
  loadMatchSummary,
  removeDeviceMatch,
  saveDeviceRecord,
  saveMatchSummary,
} from "@/lib/match-storage";
import type { SavedTeacherSessionEntry } from "@/lib/teacher-firestore";

const summary = (completedAt: string) =>
  ({
    sessionId: "sess_1",
    completedAt,
    mode: "qr_live",
    dynamic: "classic",
    bnccCodes: ["EF07MA01"],
    questionStats: [],
    playerRankings: [{ nickname: "Apelido Secreto" }],
  }) as unknown as GameSessionSummary;

function entry(patch: Partial<SavedTeacherSessionEntry> & { completedAt?: string }) {
  return {
    sessionId: "m-1",
    title: "Frações",
    updatedAtIso: "2026-12-01T00:00:00.000Z",
    summary: summary(patch.completedAt ?? "2026-12-20T12:00:00.000Z"),
    session: {
      sessionId: "sess_1",
      gameDeck: { metadata: { subject: "Matemática", bnccCodes: [] }, questions: [] },
    },
    ...patch,
  } as unknown as SavedTeacherSessionEntry;
}

const now = new Date("2026-12-25T00:00:00.000Z");

describe("turma", () => {
  it("apara os espaços e corta em 40 caracteres", () => {
    expect(normalizeClassGroup("  7º   B  ")).toBe("7º B");
    expect(normalizeClassGroup("   ")).toBe("");
    expect(normalizeClassGroup("x".repeat(41))).toHaveLength(40);
  });
});

describe("filtros do histórico", () => {
  const list = [
    entry({ sessionId: "a", classGroup: "7º B" }),
    // Prepared long ago, played inside the period.
    entry({ sessionId: "b", title: "Células", updatedAtIso: "2026-01-01T00:00:00.000Z" }),
    entry({ sessionId: "c", completedAt: "2026-06-01T00:00:00.000Z" }),
  ];
  const ids = (patch: Partial<typeof EMPTY_MATCH_FILTERS>) =>
    filterMatches(list, { ...EMPTY_MATCH_FILTERS, ...patch }, now).map((item) => item.sessionId);

  it("usa a data de término no período", () => {
    expect(ids({ period: "90d" })).toEqual(["a", "b"]);
  });

  it("combina turma, tipo, disciplina e texto sem diferenciar acento", () => {
    expect(ids({ classGroup: "7º b", gameType: "qr_classic", subject: "matematica", text: "fracoes" })).toEqual(["a"]);
    expect(ids({ text: "celulas" })).toEqual(["b"]);
    expect(ids({ gameType: "anagram" })).toEqual([]);
  });
});

describe("CSV", () => {
  it("neutraliza fórmulas e escapa aspas", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("-2")).toBe(`"'-2"`);
    expect(csvCell("Sim, não")).toBe('"Sim, não"');
    expect(csvCell(3)).toBe('"3"');
  });

  it("traz uma linha por partida, sem apelidos", () => {
    const csv = buildMatchesCsv([entry({}), entry({ title: "=1+1" })], {
      headers: ["Data", "Título"],
      gameType: () => "Clássico",
      date: (iso) => iso,
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(csv).toContain(`"'=1+1"`);
    expect(csv).not.toContain("Apelido Secreto");
  });
});

describe("endereço e identificador", () => {
  it("mantém o endereço antigo quando o id é o código do lobby", () => {
    expect(matchReportPath("sess_1", "sess_1")).toBe("/results/sess_1");
    expect(matchReportPath("sess_1", "m-2")).toBe("/results/sess_1?partida=m-2");
  });

  it("gera o mesmo id para a mesma sala e outro para um PIN reaproveitado", () => {
    expect(roomMatchId({ pin: "123456", createdAtMs: 1 })).toBe(roomMatchId({ pin: "123456", createdAtMs: 1 }));
    expect(roomMatchId({ pin: "123456", createdAtMs: 2 })).not.toBe(roomMatchId({ pin: "123456", createdAtMs: 1 }));
  });
});

describe("cópia no aparelho", () => {
  function memory(): Storage {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    } as Storage;
  }
  const storages = { local: memory(), session: memory() };

  it("apagar uma partida antiga do lobby não remove o resultado da mais nova", () => {
    for (const [matchId, completedAt] of [["m-1", "2026-12-01T00:00:00.000Z"], ["m-2", "2026-12-02T00:00:00.000Z"]]) {
      saveDeviceRecord({ matchId: matchId!, session: entry({}).session, summary: summary(completedAt!), save: "saved" }, storages);
      saveMatchSummary(summary(completedAt!), storages);
    }
    removeDeviceMatch("m-1", "sess_1", "2026-12-01T00:00:00.000Z", storages);
    expect(loadDeviceRecord("m-1", storages)).toBeNull();
    expect(loadDeviceRecord("m-2", storages)).not.toBeNull();
    expect(loadMatchSummary("sess_1", storages)?.completedAt).toBe("2026-12-02T00:00:00.000Z");

    removeDeviceMatch("m-2", "sess_1", "2026-12-02T00:00:00.000Z", storages);
    expect(loadMatchSummary("sess_1", storages)).toBeNull();
  });
});

describe("resumo BNCC", () => {
  it("conta duas partidas do mesmo lobby como duas", () => {
    const one = () => ({
      ...summary("2026-12-01T00:00:00.000Z"),
      questionStats: [{ questionId: "q1", prompt: "p", correctOptionId: "A" as const, totalAnswers: 2, correctAnswers: 1, accuracyPercent: 50, bnccCode: "EF07MA01" }],
    });
    expect(aggregateBnccHistorySummary([one(), one()])[0]!.sessionCount).toBe(2);
  });
});
