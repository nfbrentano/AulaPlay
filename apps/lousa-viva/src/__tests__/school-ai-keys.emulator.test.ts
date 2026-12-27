// Needs the Firestore emulator with ../../firestore.rules; skipped otherwise:
//   RULES_EMULATOR_PORT=8089 pnpm vitest run school-ai-keys.emulator
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveActiveAiKeyForTeacher } from "@/lib/admin-firestore";

const PORT = Number(process.env.RULES_EMULATOR_PORT);
const PROJECT = "demo-aulaplay-ai-keys";

describe.skipIf(!PORT)("regras de chaves de IA e consumo no emulador", () => {
  const apps: FirebaseApp[] = [];
  const dbAs = (token: "owner" | { sub: string } | null) => {
    const app = initializeApp({ projectId: PROJECT }, `ai-${apps.length}`);
    apps.push(app);
    const db = initializeFirestore(app, {});
    connectFirestoreEmulator(
      db,
      "127.0.0.1",
      PORT,
      token ? { mockUserToken: token } : undefined,
    );
    return db;
  };

  beforeAll(async () => {
    setLogLevel("silent");
    await fetch(
      `http://127.0.0.1:${PORT}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
      { method: "DELETE" },
    );
    const seed = dbAs("owner");
    await setDoc(doc(seed, "admins", "admin1"), { uid: "admin1" });
    await setDoc(doc(seed, "schools", "sA"), {
      schoolId: "sA",
      name: "Escola A",
      nameKey: "escola a",
      active: true,
      createdBy: "admin1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(seed, "schools", "sB"), {
      schoolId: "sB",
      name: "Escola B",
      nameKey: "escola b",
      active: true,
      createdBy: "admin1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(seed, "teachers", "profA"), {
      uid: "profA",
      email: "a@escola.test",
      displayName: "Prof A",
      provider: "password",
      active: true,
      schoolIds: ["sA"],
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    });
    await setDoc(doc(seed, "teachers", "profOff"), {
      uid: "profOff",
      email: "off@escola.test",
      displayName: "Prof Off",
      provider: "password",
      active: false,
      schoolIds: ["sA"],
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    });
    await setDoc(doc(seed, "aiKeys", "key_sA"), {
      keyId: "key_sA",
      label: "Chave A",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIzaSchoolASecret123",
      scope: "school",
      assignedToUid: null,
      schoolId: "sA",
      active: true,
      createdBy: "admin1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(seed, "aiKeys", "key_sB"), {
      keyId: "key_sB",
      label: "Chave B",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIzaSchoolBSecret123",
      scope: "school",
      assignedToUid: null,
      schoolId: "sB",
      active: true,
      createdBy: "admin1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
  });

  it("CT08: restringe leitura de chave da escola apenas a professores ativos da escola", async () => {
    const profADb = dbAs({ sub: "profA" });
    const profOffDb = dbAs({ sub: "profOff" });
    const anonDb = dbAs(null);

    const resA = await resolveActiveAiKeyForTeacher("profA", { db: profADb });
    expect(resA).toMatchObject({ status: "ok", key: { keyId: "key_sA" } });

    await expect(getDoc(doc(profADb, "aiKeys", "key_sB"))).rejects.toThrow();
    await expect(getDoc(doc(profOffDb, "aiKeys", "key_sA"))).rejects.toThrow();
    await expect(getDoc(doc(anonDb, "aiKeys", "key_sA"))).rejects.toThrow();
  });

  it("CT08: permite apenas soma ao próprio uso e bloqueia listagem/alteração por professores", async () => {
    const profADb = dbAs({ sub: "profA" });
    const adminDb = dbAs({ sub: "admin1" });

    await setDoc(doc(profADb, "aiUsage", "use_a_1"), {
      usageId: "use_a_1",
      month: "2026-12",
      schoolId: "sA",
      scopeType: "school",
      teacherUid: "profA",
      keyId: "key_sA",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      usageType: "import_text",
      uses: 1,
      inputTokens: 100,
      outputTokens: 50,
      createdAt: serverTimestamp(),
    });

    // Cannot update/decrease or delete.
    await expect(
      updateDoc(doc(profADb, "aiUsage", "use_a_1"), { uses: 0 }),
    ).rejects.toThrow();
    await expect(deleteDoc(doc(profADb, "aiUsage", "use_a_1"))).rejects.toThrow();

    // Cannot log in another teacher's name or for another school.
    await expect(
      setDoc(doc(profADb, "aiUsage", "use_fake"), {
        usageId: "use_fake",
        month: "2026-12",
        schoolId: "sA",
        scopeType: "school",
        teacherUid: "otherTeacher",
        keyId: "key_sA",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        usageType: "import_text",
        uses: 1,
        inputTokens: 10,
        outputTokens: 10,
        createdAt: serverTimestamp(),
      }),
    ).rejects.toThrow();

    await expect(
      setDoc(doc(profADb, "aiUsage", "use_other_school"), {
        usageId: "use_other_school",
        month: "2026-12",
        schoolId: "sB",
        scopeType: "school",
        teacherUid: "profA",
        keyId: "key_sB",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        usageType: "import_text",
        uses: 1,
        inputTokens: 10,
        outputTokens: 10,
        createdAt: serverTimestamp(),
      }),
    ).rejects.toThrow();

    // Teacher cannot list aiUsage; admin can.
    await expect(
      getDocs(query(doc(profADb, "aiUsage", "use_a_1").parent, where("month", "==", "2026-12"), limit(10))),
    ).rejects.toThrow();
    const adminList = await getDocs(
      query(doc(adminDb, "aiUsage", "use_a_1").parent, where("month", "==", "2026-12"), limit(10)),
    );
    expect(adminList.docs).toHaveLength(1);
  });
});
