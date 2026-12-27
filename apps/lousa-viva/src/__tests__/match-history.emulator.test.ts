/**
 * Runs only against a Firestore emulator started with this repo's rules:
 *   MATCH_EMULATOR_PORT=8181 pnpm test match-history.emulator
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  Timestamp,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { initializeApp } from "firebase/app";

const port = Number(process.env.MATCH_EMULATOR_PORT ?? 0);
const state = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => state.db,
  getFirebaseAuth: () => ({ currentUser: null }),
  assertListReachedServer: () => {},
}));

const PROJECT = "demo-historico";

function connect(uid: string | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: "x" }, `${uid}-${Math.random()}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", port, uid ? { mockUserToken: { sub: uid } } : {});
  return db;
}

/** Writes bypassing the rules, to seed what clients cannot create. */
async function seed(path: string, fields: Record<string, unknown>) {
  const value = (v: unknown): unknown =>
    typeof v === "boolean" ? { booleanValue: v } : { stringValue: String(v) };
  const res = await fetch(
    `http://127.0.0.1:${port}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`,
    {
      method: "PATCH",
      headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
      body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, value(v)])) }),
    },
  );
  expect(res.ok).toBe(true);
}

const summary = (n: number) => ({
  sessionId: "sess_lobby",
  deckId: "deck_1",
  lessonTitle: `Aula ${n}`,
  completedAt: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
  bnccCodes: [],
  questionStats: [],
});
const session = (n: number) => ({
  sessionId: "sess_lobby",
  source: "manual_import",
  createdAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2026-01-02T00:00:00.000Z",
  gameDeck: { deckId: "deck_1", title: `Aula ${n}`, metadata: { bnccCodes: [] }, questions: [] },
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const input = (n: number, extra: Record<string, unknown> = {}): any => ({
  matchId: `m-${n}`,
  session: session(n),
  summary: summary(n),
  ...extra,
});

describe.skipIf(!port)("histórico no emulador", () => {
  let owner: Firestore;
  beforeAll(async () => {
    await fetch(`http://127.0.0.1:${port}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
    await seed("teachers/ana", { active: true });
    await seed("teachers/bia", { active: true });
    owner = connect("ana");
    state.db = owner;
  });

  it("CA01/CA04: um registro por partida, só as terminadas, 20 por página", async () => {
    const store = await import("@/lib/teacher-firestore");
    for (let n = 0; n < 45; n += 1) {
      expect(await store.createMatchRecord("ana", input(n))).toEqual({ ok: true });
    }
    for (let n = 0; n < 30; n += 1) {
      await store.saveTeacherSession("ana", { ...session(n), sessionId: `lobby_${n}` } as never, { status: "lobby" });
    }
    const first = await store.listFinishedMatches("ana", 20);
    expect(first.items).toHaveLength(20);
    expect(first.items[0]!.sessionId).toBe("m-44");
    const second = await store.listFinishedMatches("ana", 20, first.cursor);
    const third = await store.listFinishedMatches("ana", 20, second.cursor);
    expect(third.cursor).toBeNull();
    const ids = [...first.items, ...second.items, ...third.items].map((item) => item.sessionId);
    expect(new Set(ids).size).toBe(45);
  });

  it("CA03/CA07: gravar de novo ou editar a turma não muda a posição", async () => {
    const store = await import("@/lib/teacher-firestore");
    await store.createMatchRecord("ana", input(3));
    await store.updateMatchClassGroup("ana", "m-3", " 7º B ");
    expect((await store.loadTeacherMatch("ana", "m-3"))?.classGroup).toBe("7º B");
    const page = await store.listFinishedMatches("ana", 49);
    expect(page.items.findIndex((item) => item.sessionId === "m-3")).toBe(41);
    await store.updateMatchClassGroup("ana", "m-3", "");
    expect((await store.loadTeacherMatch("ana", "m-3"))?.classGroup).toBeUndefined();
  });

  it("CA18: partida grande demais avisa o motivo", async () => {
    const store = await import("@/lib/teacher-firestore");
    const big = input(900);
    big.summary.lessonTitle = "x".repeat(150_000);
    expect(await store.createMatchRecord("ana", big)).toEqual({ ok: false, reason: "too_large" });
  });

  it("CA20: outro professor, visitante e consulta sem limite são negados", async () => {
    for (const db of [connect("bia"), connect(null)]) {
      const ref = doc(db, "teachers", "ana", "sessions", "m-1");
      await expect(getDoc(ref)).rejects.toThrow();
      await expect(setDoc(ref, { classGroup: "x" }, { merge: true })).rejects.toThrow();
      const batch = writeBatch(db);
      batch.delete(ref);
      await expect(batch.commit()).rejects.toThrow();
    }
    const sessions = collection(owner, "teachers", "ana", "sessions");
    await expect(getDocs(sessions)).rejects.toThrow();
    await expect(getDocs(query(sessions, limit(51)))).rejects.toThrow();
  });

  async function openRoom(pin: string, answers: number) {
    await setDoc(doc(owner, "liveRooms", pin), {
      pin, ownerUid: "ana", sessionId: "sess_lobby", title: "Sala", dynamic: "classic",
      pacingMode: "live_sync", allowCustomName: true, phase: "QUESTION_ACTIVE",
      currentQuestionIndex: 0, totalQuestions: 1, totalGames: 1, activeGameTitle: "Sala",
      questionsPublicJson: "[]", currentQuestionJson: null, distributionJson: "{}",
      answeredCount: 0, playerCount: 0, rankingsJson: null,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
    });
    for (let n = 0; n < answers; n += 1) {
      await seed(`liveRooms/${pin}/answers/a${n}`, { playerId: "p1" });
    }
    await seed(`liveRooms/${pin}/players/p1`, { nickname: "Apelido" });
    await seed(`liveRooms/${pin}/secrets/p1`, { x: "1" });
    const data = (await getDoc(doc(owner, "liveRooms", pin))).data()!;
    return (data.createdAt as Timestamp).toMillis();
  }
  const exists = async (path: string) =>
    (await fetch(`http://127.0.0.1:${port}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: "Bearer owner" } })).ok;

  it("CA12/CA23/CA25: apagar leva a sala junto, sem tocar em sala mais nova", async () => {
    const store = await import("@/lib/teacher-firestore");
    const { deleteMatch } = await import("@/lib/finish-match");
    const createdAtMs = await openRoom("111111", 520);

    await store.createMatchRecord("ana", input(500, { room: { pin: "111111", createdAtMs: createdAtMs - 1 } }));
    await deleteMatch("ana", (await store.loadTeacherMatch("ana", "m-500"))!);
    expect(await exists("liveRooms/111111/players/p1")).toBe(true);
    expect(await store.loadTeacherMatch("ana", "m-500")).toBeNull();

    await store.createMatchRecord("ana", input(501, { room: { pin: "111111", createdAtMs } }));
    await deleteMatch("ana", (await store.loadTeacherMatch("ana", "m-501"))!);
    for (const path of ["", "/players/p1", "/secrets/p1", "/answers/a0", "/answers/a519"]) {
      expect(await exists(`liveRooms/111111${path}`)).toBe(false);
    }
    expect(await store.loadTeacherMatch("ana", "m-501")).toBeNull();
  }, 120_000);

  it("CA08 (CT05): turma nunca aparece no documento público da sala lido pelo aluno", async () => {
    const store = await import("@/lib/teacher-firestore");
    const createdAtMs = await openRoom("222222", 0);
    await store.createMatchRecord(
      "ana",
      input(700, { classGroup: "7º B", room: { pin: "222222", createdAtMs } }),
    );
    const anonDb = connect(null);
    const snap = await getDoc(doc(anonDb, "liveRooms", "222222"));
    expect(snap.exists()).toBe(true);
    expect(snap.data()).not.toHaveProperty("classGroup");
    expect((await store.loadTeacherMatch("ana", "m-700"))?.classGroup).toBe("7º B");
  });

  it("CA19 (CT11) / CA26 (CT18): registro legado sem classGroup/finishedAt carrega igual e entra pelo período de término", async () => {
    const store = await import("@/lib/teacher-firestore");
    const { filterMatches, EMPTY_MATCH_FILTERS } = await import("@/lib/match-filters");
    const sixMonthsAgo = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    const oneWeekAgoIso = new Date(Date.UTC(2026, 11, 19, 12, 0, 0)).toISOString();
    const legacySession = {
      sessionId: "legacy-1",
      source: "manual_import",
      createdAt: sixMonthsAgo.toISOString(),
      expiresAt: sixMonthsAgo.toISOString(),
      gameDeck: { deckId: "deck_old", title: "Aula Legada", metadata: { bnccCodes: [] }, questions: [] },
    };
    const legacySummary = {
      sessionId: "legacy-1",
      deckId: "deck_old",
      lessonTitle: "Aula Legada",
      completedAt: oneWeekAgoIso,
      bnccCodes: [],
      questionStats: [],
    };
    const res = await fetch(
      `http://127.0.0.1:${port}/v1/projects/${PROJECT}/databases/(default)/documents/teachers/ana/sessions/legacy-1`,
      {
        method: "PATCH",
        headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            sessionId: { stringValue: "legacy-1" },
            deckId: { stringValue: "deck_old" },
            title: { stringValue: "Aula Legada" },
            status: { stringValue: "finished" },
            gameSessionJson: { stringValue: JSON.stringify(legacySession) },
            summaryJson: { stringValue: JSON.stringify(legacySummary) },
            createdAt: { timestampValue: sixMonthsAgo.toISOString() },
            updatedAt: { timestampValue: oneWeekAgoIso },
          },
        }),
      },
    );
    expect(res.ok).toBe(true);

    const loaded = await store.loadTeacherMatch("ana", "legacy-1");
    expect(loaded).not.toBeNull();
    expect(loaded?.title).toBe("Aula Legada");
    expect(loaded?.classGroup).toBeUndefined();
    expect(loaded?.summary?.completedAt).toBe(oneWeekAgoIso);

    const in90d = filterMatches(
      [loaded!],
      { ...EMPTY_MATCH_FILTERS, period: "90d" },
      new Date(Date.UTC(2026, 11, 26, 12, 0, 0)),
    );
    expect(in90d).toHaveLength(1);
    expect(in90d[0]!.sessionId).toBe("legacy-1");
  });
});
