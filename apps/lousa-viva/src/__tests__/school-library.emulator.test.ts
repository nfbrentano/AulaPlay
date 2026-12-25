// Needs the Firestore emulator with ../../firestore.rules; skipped otherwise:
//   RULES_EMULATOR_PORT=8089 pnpm vitest run school-library.emulator
import type { GameDeck } from "@lousa-viva/contracts/schemas";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  setLogLevel,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DeckNotPublishableError,
  listMyPublications,
  loadLibraryContext,
  publishDeck,
  retirePublication,
} from "@/lib/school-library";

const PORT = Number(process.env.RULES_EMULATOR_PORT);
const PROJECT = "demo-aulaplay-library";

const deck: GameDeck = {
  deckId: "d1",
  lessonId: "l1",
  contentHash: "h1",
  title: "Soma",
  metadata: { bnccCodes: ["EF01MA01"], extractionMode: "deterministic" },
  questions: [
    {
      id: "q1",
      type: "multiple_choice",
      prompt: "Quanto é 2 + 2?",
      options: [
        { id: "A", text: "4" },
        { id: "B", text: "5" },
      ],
      correctOptionId: "A",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    },
  ],
  createdAt: "2026-12-25T12:00:00.000Z",
};

describe.skipIf(!PORT)("biblioteca no emulador", () => {
  const apps: FirebaseApp[] = [];
  const dbAs = (token: "owner" | { sub: string }) => {
    const app = initializeApp({ projectId: PROJECT }, `lib-${apps.length}`);
    apps.push(app);
    const db = initializeFirestore(app, {});
    connectFirestoreEmulator(db, "127.0.0.1", PORT, { mockUserToken: token });
    return db;
  };

  beforeAll(async () => {
    setLogLevel("silent");
    await fetch(
      `http://127.0.0.1:${PORT}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
      { method: "DELETE" },
    );
    const seed = dbAs("owner");
    for (const [id, active] of [["s1", true], ["s2", true], ["off", false]] as const) {
      await setDoc(doc(seed, "schools", id), { name: `Escola ${id}`, active });
    }
    await setDoc(doc(seed, "teachers", "ana"), {
      displayName: "Ana",
      schoolIds: ["s1", "s2", "off"],
      createdAt: serverTimestamp(),
    });
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
  });

  it("publica, atualiza e retira, escola por escola", async () => {
    const db = dbAs({ sub: "ana" });
    const context = await loadLibraryContext("ana", db);
    expect(context.authorName).toBe("Ana");
    expect(context.schools.map((s) => s.schoolId)).toEqual(["s1", "s2"]);

    const input = {
      uid: "ana",
      authorName: "Ana",
      deck,
      deckId: "d1",
      deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
      schoolIds: ["s1", "s2"],
    };
    expect(await publishDeck(input, db)).toEqual({ published: ["s1", "s2"], failed: [] });

    const card = () => getDoc(doc(db, "schools", "s1", "publications", "ana_d1"));
    const first = (await card()).data()!;
    expect(
      await publishDeck(
        { ...input, deck: { ...deck, title: "Soma 2" }, deckUpdatedAtIso: "2026-12-25T13:00:00.000Z" },
        db,
      ),
    ).toEqual({ published: ["s1", "s2"], failed: [] });
    const second = (await card()).data()!;
    expect(second.title).toBe("Soma 2");
    expect(second.publishedAt).toEqual(first.publishedAt);
    expect(await listMyPublications("ana", ["s1", "s2"], db)).toHaveLength(2);

    await retirePublication("s1", "ana_d1", db);
    expect((await card()).exists()).toBe(false);
    expect(await listMyPublications("ana", ["s1", "s2"], db)).toHaveLength(1);
  });

  it("informa a escola que falhou e não grava nada nela", async () => {
    const db = dbAs({ sub: "ana" });
    const result = await publishDeck(
      {
        uid: "ana",
        authorName: "Ana",
        deck,
        deckId: "d2",
        deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
        schoolIds: ["off", "s1"],
      },
      db,
    );
    expect(result).toEqual({ published: ["s1"], failed: ["off"] });
  });

  it("sem rede, informa a falha em vez de deixar na fila", async () => {
    const app = initializeApp({ projectId: PROJECT }, "lib-offline");
    apps.push(app);
    const offline = initializeFirestore(app, {});
    connectFirestoreEmulator(offline, "127.0.0.1", 1); // nothing listens here
    const result = await publishDeck(
      {
        uid: "ana",
        authorName: "Ana",
        deck,
        deckId: "d3",
        deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
        schoolIds: ["s1"],
      },
      offline,
    );
    expect(result).toEqual({ published: [], failed: ["s1"] });
  }, 90_000);

  it("recusa jogo incompleto antes de gravar", async () => {
    await expect(
      publishDeck({
        uid: "ana",
        authorName: "Ana",
        deck: { ...deck, questions: [{ ...deck.questions[0]!, prompt: "" }] },
        deckId: "d4",
        deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
        schoolIds: ["s1"],
      }, dbAs({ sub: "ana" })),
    ).rejects.toBeInstanceOf(DeckNotPublishableError);
  });
});
