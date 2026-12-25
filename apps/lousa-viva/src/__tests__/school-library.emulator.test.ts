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
  listPublications,
  loadPublicationDeck,
  loadLibraryContext,
  publishDeck,
  hasLiked,
  setLiked,
  recordUse,
  pickSchool,
  retirePublication,
} from "@/lib/school-library";
import {
  listReports,
  removeAuthorName,
  reportProblem,
  retireReported,
} from "@/lib/library-moderation";
import { matchesFilters, NO_FILTERS } from "@/lib/library-filters";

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
    await setDoc(doc(seed, "admins", "admin1"), { uid: "admin1" });
    for (const id of ["s1", "s2", "off"]) {
      await setDoc(doc(seed, "schools", id), { nameKey: id }, { merge: true });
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

  it("lista 20 por vez, sem repetir, e abre as perguntas", async () => {
    const db = dbAs({ sub: "ana" });
    for (let i = 0; i < 21; i += 1) {
      await publishDeck(
        {
          uid: "ana",
          authorName: "Ana",
          deck: { ...deck, title: `Jogo ${i}` },
          deckId: `p${i}`,
          deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
          schoolIds: ["s2"],
        },
        db,
      );
    }
    const first = await listPublications("s2", null, {}, db);
    const second = await listPublications("s2", first.cursor, {}, db);
    const ids = [...first.items, ...second.items].map((c) => c.publicationId);
    expect(first.items).toHaveLength(20);
    expect(first.items[0]!.title).toBe("Jogo 20");
    expect(new Set(ids).size).toBe(ids.length);
    expect(second.cursor).toBeNull();
    expect(first.items[0]).not.toHaveProperty("gameDeckJson");
    const opened = await loadPublicationDeck("s2", "ana_p0", db);
    expect(opened.questions).toEqual(deck.questions);
  }, 60_000);

  it("conta um uso por colega, nunca o autor, e recomeça ao republicar", async () => {
    const seed = dbAs("owner");
    await setDoc(doc(seed, "teachers", "bia"), { displayName: "Bia", schoolIds: ["s1"] });
    const ana = dbAs({ sub: "ana" });
    const bia = dbAs({ sub: "bia" });
    const input = {
      uid: "ana",
      authorName: "Ana",
      deck,
      deckId: "uso",
      deckUpdatedAtIso: "2026-12-25T12:00:00.000Z",
      schoolIds: ["s1"],
    };
    await publishDeck(input, ana);
    const card = doc(ana, "schools", "s1", "publications", "ana_uso");
    expect(await recordUse("s1", "ana_uso", "ana", ana)).toBe(false);
    expect(await recordUse("s1", "ana_uso", "bia", bia)).toBe(true);
    expect(await recordUse("s1", "ana_uso", "bia", bia)).toBe(false);
    expect((await getDoc(card)).data()!.useCount).toBe(1);

    await retirePublication("s1", "ana_uso", ana);
    await publishDeck(input, ana);
    expect(await recordUse("s1", "ana_uso", "bia", bia)).toBe(true);
    expect((await getDoc(card)).data()!.useCount).toBe(1);
  });

  it("curtir conta uma vez, mesmo em dois aparelhos, e ordena", async () => {
    const first = dbAs({ sub: "bia" });
    const second = dbAs({ sub: "bia" });
    const totals = await Promise.all([
      setLiked("s1", "ana_uso", "bia", true, first),
      setLiked("s1", "ana_uso", "bia", true, second),
    ]);
    expect(totals).toEqual([1, 1]);
    const top = await listPublications("s1", null, { sort: "liked" }, first);
    expect(top.items[0]!.publicationId).toBe("ana_uso");
    expect(await hasLiked("s1", top.items[0]!, "bia", first)).toBe(true);
    expect(await setLiked("s1", "ana_uso", "bia", false, first)).toBe(0);
    expect(await setLiked("s1", "ana_uso", "bia", false, second)).toBe(0);
    expect(await setLiked("s1", "ana_uso", "bia", true, second)).toBe(1);
    const used = await listPublications("s1", null, { sort: "used" }, first);
    expect(used.items[0]!.publicationId).toBe("ana_uso");
  }, 30_000);

  it("avisa, atualiza após troca de título e o administrador retira o jogo e encerra os avisos", async () => {
    const ana = dbAs({ sub: "ana" });
    const bia = dbAs({ sub: "bia" });
    const report = { uid: "bia", schoolId: "s1", publicationId: "ana_uso", title: "Soma" } as const;
    await reportProblem({ ...report, reason: "wrong" }, bia);
    await publishDeck(
      {
        uid: "ana",
        authorName: "Ana",
        deck: { ...deck, title: "Soma renomeada" },
        deckId: "uso",
        deckUpdatedAtIso: "2026-12-25T14:00:00.000Z",
        schoolIds: ["s1"],
      },
      ana,
    );
    // Client still holds the old title; reportProblem reads the current card.
    await reportProblem({ ...report, reason: "other" }, bia);
    const admin = dbAs({ sub: "admin1" });
    const open = await listReports(null, admin);
    expect(open.items.map((r) => [r.reason, r.title])).toEqual([
      ["other", "Soma renomeada"],
    ]);
    await retireReported("s1", "ana_uso", admin);
    expect((await listReports(null, admin)).items).toEqual([]);
    await expect(reportProblem({ ...report, reason: "wrong" }, bia)).rejects.toThrow();
  });

  it("com 200 publicações, pagina em cada ordenação sem repetir e acha o mais antigo com filtros combinados", async () => {
    const seed = dbAs("owner");
    const schoolId = "s200";
    await setDoc(doc(seed, "schools", schoolId), {
      name: "Escola 200",
      nameKey: "escola 200",
      active: true,
    });
    await setDoc(doc(seed, "teachers", "bia200"), {
      displayName: "Bia",
      schoolIds: [schoolId],
      createdAt: serverTimestamp(),
    });
    const baseMs = Date.parse("2026-12-01T00:00:00.000Z");
    const writes = [];
    for (let i = 0; i < 200; i += 1) {
      const id = `bia200_d${String(i).padStart(3, "0")}`;
      const isTarget = i === 0;
      const publishedAt = new Date(baseMs + i * 60_000);
      writes.push(
        setDoc(doc(seed, "schools", schoolId, "publications", id), {
          publicationId: id,
          authorUid: "bia200",
          authorName: "Bia",
          originalAuthorUid: null,
          originalAuthorName: null,
          sourceDeckId: `d${String(i).padStart(3, "0")}`,
          title: isTarget ? "Máquinas Simples Antigo" : `Jogo de revisão ${i}`,
          subject: isTarget ? "Ciências" : "Matemática",
          grade: isTarget ? "7º ano" : "8º ano",
          bnccCodes: isTarget ? ["EF07CI01"] : ["EF08MA01"],
          questionCount: 1,
          sourceUpdatedAt: publishedAt,
          likeCount: i % 10,
          useCount: (i * 3) % 15,
          publishedAt,
          updatedAt: publishedAt,
        }),
      );
    }
    await Promise.all(writes);

    const db = dbAs({ sub: "bia200" });
    for (const sort of ["recent", "used", "liked"] as const) {
      const seen: string[] = [];
      let cursor = null;
      do {
        const page = await listPublications(schoolId, cursor, { sort, size: 20 }, db);
        for (const card of page.items) {
          expect(card).not.toHaveProperty("gameDeckJson");
          seen.push(card.publicationId);
        }
        cursor = page.cursor;
      } while (cursor);
      expect(seen).toHaveLength(200);
      expect(new Set(seen).size).toBe(200);
    }

    // Search scanning pages of 50 (like LibraryClient) finds item 0 even with "ciencias".
    const scanned = [];
    let cursor = null;
    const first = await listPublications(schoolId, null, { sort: "recent", size: 20 }, db);
    scanned.push(...first.items);
    cursor = first.cursor;
    while (cursor) {
      const page = await listPublications(schoolId, cursor, { sort: "recent", size: 50 }, db);
      scanned.push(...page.items);
      cursor = page.cursor;
    }
    const found = scanned.filter((card) =>
      matchesFilters(card, {
        ...NO_FILTERS,
        title: "maquinas",
        subject: "ciencias",
        gradeId: "ef7",
        bncc: "ef07ci01",
      }),
    );
    expect(found.map((card) => card.publicationId)).toEqual(["bia200_d000"]);
  }, 60_000);

  it("tira o nome do autor de todas as escolas, e devolve se a exclusão falhar", async () => {
    const admin = dbAs({ sub: "admin1" });
    const name = async () =>
      (await getDoc(doc(admin, "schools", "s2", "publications", "ana_p0"))).data()!.authorName;
    const restore = await removeAuthorName("ana", admin);
    expect(await name()).toBeNull();
    await restore();
    expect(await name()).toBe("Ana");
  }, 60_000);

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

describe("escola lembrada no aparelho", () => {
  const schools = [
    { schoolId: "s1", name: "Um", active: true },
    { schoolId: "s2", name: "Dois", active: true },
  ];
  it("volta à última, ou à primeira se ela saiu da lista", () => {
    expect(pickSchool("ana", schools, { getItem: () => "s2" })).toBe("s2");
    expect(pickSchool("ana", schools, { getItem: () => "antiga" })).toBe("s1");
    expect(pickSchool("ana", [], { getItem: () => "s2" })).toBeNull();
  });
});
