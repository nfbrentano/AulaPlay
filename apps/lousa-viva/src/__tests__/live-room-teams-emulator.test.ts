/**
 * Team transactions against a local Firestore emulator, under the real rules.
 * Skipped unless RULES_EMULATOR_PORT is set (see scripts/test-firestore-rules.mjs).
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initializeApp } from "firebase/app";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Firestore,
} from "firebase/firestore";

const PORT = Number(process.env.RULES_EMULATOR_PORT || 0);
const PROJECT = "demo-aulaplay-teams";
const current = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("@/lib/firebase-client", () => ({
  getFirebaseDb: () => current.db,
  isFirebaseClientConfigured: () => true,
  assertListReachedServer: () => {},
}));

import {
  assignLiveRoomTeams,
  moveLiveRoomPlayer,
  releaseLiveRoomTeamPlaces,
  removeLiveRoomTeamPlayer,
  shuffleLiveRoomTeams,
} from "@/lib/live-room-teams-firestore";

function connect(name: string, token: "owner" | { sub: string; email: string }): Firestore {
  const db = initializeFirestore(initializeApp({ projectId: PROJECT }, name), {});
  connectFirestoreEmulator(db, "127.0.0.1", PORT, { mockUserToken: token });
  return db;
}

describe.skipIf(!PORT)("equipes no emulador", () => {
  let admin: Firestore;
  let host: Firestore;

  beforeAll(async () => {
    await fetch(
      `http://127.0.0.1:${PORT}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
      { method: "DELETE" },
    );
    admin = connect("admin", "owner");
    host = connect("host", { sub: "t1", email: "t1@escola.test" });
    current.db = host;
    await setDoc(doc(admin, "teachers", "t1"), {
      uid: "t1",
      email: "t1@escola.test",
      active: true,
    });
  });

  async function openRoom(pin: string, students: number) {
    await setDoc(doc(host, "liveRooms", pin), {
      pin,
      ownerUid: "t1",
      sessionId: "s1",
      title: "Aula",
      dynamic: "classic",
      pacingMode: "live_sync",
      allowCustomName: false,
      phase: "LOBBY",
      currentQuestionIndex: 0,
      totalQuestions: 1,
      totalGames: 1,
      activeGameTitle: "Aula",
      questionsPublicJson: "[]",
      currentQuestionJson: null,
      distributionJson: "{}",
      answeredCount: 0,
      playerCount: 0,
      rankingsJson: null,
      teamCount: 4,
      teamSizes: [0, 0, 0, 0],
      teamStandingsJson: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
    });
    const ids = Array.from({ length: students }, (_, i) => `p${i}`);
    await Promise.all(
      ids.map((id) =>
        setDoc(doc(admin, "liveRooms", pin, "players", id), {
          playerId: id,
          nickname: "Aluno",
          score: 0,
          correctCount: 0,
          answeredCount: 0,
          streak: 0,
          totalResponseMs: 0,
          kicked: false,
          left: false,
          joinedAt: serverTimestamp(),
          lastActiveAt: serverTimestamp(),
        }),
      ),
    );
    return ids;
  }

  async function read(pin: string) {
    const room = (await getDoc(doc(admin, "liveRooms", pin))).data()!;
    const players = (
      await getDocs(query(collection(admin, "liveRooms", pin, "players"), limit(500)))
    ).docs.map((d) => d.data());
    const actual = [1, 2, 3, 4].map(
      (n) =>
        players.filter((p) => p.teamId === `team_${n}` && p.teamReleased !== true)
          .length,
    );
    return { sizes: room.teamSizes as number[], actual, players };
  }

  const spread = (sizes: number[]) => Math.max(...sizes) - Math.min(...sizes);

  it.each([
    ["600030", 30],
    ["600200", 200],
  ])("CA03: duas abas sorteando ao mesmo tempo (%s, %i alunos)", async (pin, total) => {
    const ids = await openRoom(pin, total);
    await Promise.all([
      assignLiveRoomTeams(pin, ids),
      assignLiveRoomTeams(pin, [...ids].reverse()),
    ]);
    const { sizes, actual, players } = await read(pin);
    expect(players.every((p) => p.teamId)).toBe(true);
    expect(sizes).toEqual(actual);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(total);
    expect(spread(sizes)).toBeLessThanOrEqual(1);

    await shuffleLiveRoomTeams(pin, ids);
    const after = await read(pin);
    expect(after.sizes).toEqual(after.actual);
    expect(spread(after.sizes)).toBeLessThanOrEqual(1);
  }, 60_000);

  it("CA04, CA07, CA12, CA20: mover, remover e sair mantêm a contagem", async () => {
    const pin = "600008";
    const ids = await openRoom(pin, 8);
    await assignLiveRoomTeams(pin, ids);
    await moveLiveRoomPlayer(pin, "p0", "team_1");
    let state = await read(pin);
    expect(state.players.find((p) => p.playerId === "p0")?.teamId).toBe("team_1");
    expect(state.sizes).toEqual(state.actual);

    await updateDoc(doc(admin, "liveRooms", pin), { phase: "QUESTION_ACTIVE" });
    const before = (await read(pin)).players.map((p) => p.teamId);
    await moveLiveRoomPlayer(pin, "p1", "team_4");
    await shuffleLiveRoomTeams(pin, ids);
    expect((await read(pin)).players.map((p) => p.teamId)).toEqual(before);

    await removeLiveRoomTeamPlayer(pin, "p2");
    await removeLiveRoomTeamPlayer(pin, "p2");
    await updateDoc(doc(admin, "liveRooms", pin, "players", "p3"), { left: true });
    await releaseLiveRoomTeamPlaces(pin, ["p3"]);
    await releaseLiveRoomTeamPlaces(pin, ["p3"]);
    state = await read(pin);
    expect(state.sizes).toEqual(state.actual);
    expect(state.sizes.reduce((a, b) => a + b, 0)).toBe(6);
  }, 30_000);
});
