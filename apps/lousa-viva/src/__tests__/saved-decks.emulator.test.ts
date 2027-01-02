/**
 * Runs only against a Firestore emulator started with this repo's rules:
 *   DECKS_EMULATOR_PORT=8080 pnpm test saved-decks.emulator
 */
import { initializeApp } from "firebase/app";
import {
  collection,
  connectFirestoreEmulator,
  getDocs,
  getFirestore,
  limit,
  query,
  type Firestore,
} from "firebase/firestore";
import { describe, expect, it, vi } from "vitest";
import { listTeacherDecksPage } from "@/lib/teacher-firestore";

const port = Number(process.env.DECKS_EMULATOR_PORT ?? 0);
const state = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => state.db,
  getFirebaseAuth: () => ({ currentUser: null }),
  assertListReachedServer: () => {},
}));

const PROJECT = "demo-baralhos";

function connect(uid: string): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: "x" }, `${uid}-${Math.random()}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", port, { mockUserToken: { sub: uid } });
  return db;
}

/** Writes bypassing the rules. */
async function seed(path: string, fields: Record<string, unknown>) {
  const res = await fetch(
    `http://127.0.0.1:${port}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`,
    {
      method: "PATCH",
      headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    },
  );
  expect(res.ok).toBe(true);
}

async function teacherWithDecks(total: number) {
  const uid = `prof-${total}-${Date.now()}`;
  await seed(`teachers/${uid}`, { active: { booleanValue: true } });
  await Promise.all(
    Array.from({ length: total }, (_, n) =>
      seed(`teachers/${uid}/decks/deck-${n}`, {
        title: { stringValue: `Aula ${n}` },
        updatedAt: { timestampValue: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString() },
        createdAt: { timestampValue: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString() },
      }),
    ),
  );
  const db = connect(uid);
  state.db = db;
  return { uid, db };
}

describe.skipIf(!port)("baralhos salvos no emulador", () => {
  it.each([
    [0, 1],
    [3, 1],
    [50, 2],
    [51, 2],
    [55, 2],
  ])("CT01 (CA01, CA02): com %i baralhos lista todos em %i página(s)", async (total, pages) => {
    const { uid } = await teacherWithDecks(total);
    const last: string[] = [];
    let read = 0;
    let cursor: Awaited<ReturnType<typeof listTeacherDecksPage>>["lastDoc"] = null;
    for (;;) {
      const page = await listTeacherDecksPage(uid, { cursor });
      read += 1;
      if (page.lastDoc) last.push(page.lastDoc.id);
      if (!page.hasMore) break;
      cursor = page.lastDoc;
    }
    expect(read).toBe(pages);
    // Newest first, so the paging ends at the oldest deck and never repeats.
    expect(last).toEqual(
      total === 0 ? [] : pages === 1 ? ["deck-0"] : [`deck-${total - 49}`, "deck-0"],
    );
  }, 30_000);

  it("CT01 (CA05): as regras continuam recusando 51 por consulta", async () => {
    const { uid, db } = await teacherWithDecks(1);
    const decks = collection(db, "teachers", uid, "decks");
    await expect(getDocs(query(decks, limit(50)))).resolves.toBeDefined();
    await expect(getDocs(query(decks, limit(51)))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });
});
