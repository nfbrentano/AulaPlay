// Test accounts, schools and decks for the local Firebase emulators.
// Never talks to a real project: every request goes to 127.0.0.1.
//
//   node apps/lousa-viva/scripts/seed-emulator.mjs
//
// Needs Auth on 9099 and Firestore on 8080 (see the manual test plan in SDD/).
const PROJECT = process.env.EMULATOR_PROJECT || "aulaplay-web";
const AUTH = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`;
const DOCS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const HEADERS = { "Content-Type": "application/json", Authorization: "Bearer owner" };

// Emulator-only values: they do not exist in any real project.
const PASSWORD = "teste-local-123";
const SCHOOLS = [
  { schoolId: "escola-a", name: "[TESTE] Escola A" },
  { schoolId: "escola-b", name: "[TESTE] Escola B" },
];
const USERS = [
  { uid: "admin-teste", email: "admin@teste.local", name: "Admin Teste", admin: true, schoolIds: ["escola-a"] },
  { uid: "prof-a", email: "prof.a@teste.local", name: "Professor A", schoolIds: ["escola-a"], decks: 55 },
  { uid: "prof-b", email: "prof.b@teste.local", name: "Professor B", schoolIds: ["escola-a"], decks: 3 },
  { uid: "prof-c", email: "prof.c@teste.local", name: "Professor C", schoolIds: ["escola-b"], decks: 1 },
  { uid: "prof-sem-escola", email: "sem.escola@teste.local", name: "Professor Sem Escola", schoolIds: [], decks: 1 },
];

const now = Date.now();
const ts = (ms = now) => ({ timestampValue: new Date(ms).toISOString() });

function toValue(value) {
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === "object") return value; // already a Firestore value
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { integerValue: String(value) };
  return { stringValue: value };
}

async function request(url, method, body) {
  const res = await fetch(url, { method, headers: HEADERS, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
}

const setDoc = (path, data) =>
  request(`${DOCS}/${path}`, "PATCH", {
    fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toValue(v)])),
  });

const SUBJECTS = ["Ciências", "Matemática", "História"];

function buildDeck(uid, n) {
  const id = `${uid}-deck-${String(n).padStart(2, "0")}`;
  const options = (texts) => texts.map((text, i) => ({ id: "ABCD"[i], text }));
  const base = { timeLimitSeconds: 60, points: 1000, confidence: "high" };
  return {
    deckId: id,
    lessonId: `lsn-${id}`,
    contentHash: `hash-${id}`,
    title: `[TESTE] Aula ${String(n).padStart(2, "0")}`,
    metadata: {
      language: "pt",
      subject: SUBJECTS[n % SUBJECTS.length],
      grade: "6º Ano EF",
      bnccCodes: ["EF06CI05"],
      extractionMode: "deterministic",
    },
    questions: [
      { ...base, id: "q1", type: "multiple_choice", prompt: "Qual planeta é conhecido como planeta vermelho?", options: options(["Vênus", "Marte", "Júpiter", "Saturno"]), correctOptionId: "B", bnccCode: "EF06CI05" },
      { ...base, id: "q2", type: "true_false", prompt: "A água ferve a 100 °C ao nível do mar.", options: options(["Verdadeiro", "Falso"]), correctOptionId: "A" },
      { ...base, id: "q3", type: "multiple_choice", prompt: "Quantos lados tem um hexágono?", options: options(["Quatro", "Cinco", "Seis", "Oito"]), correctOptionId: "C" },
      { ...base, id: "q4", type: "multiple_choice", prompt: "Qual é o maior oceano da Terra?", options: options(["Pacífico", "Atlântico", "Índico", "Ártico"]), correctOptionId: "A" },
    ],
    createdAt: new Date(now).toISOString(),
  };
}

for (const school of SCHOOLS) {
  await setDoc(`schools/${school.schoolId}`, {
    ...school,
    nameKey: school.name.toLowerCase(),
    active: true,
    createdBy: "admin-teste",
    createdAt: ts(),
    updatedAt: ts(),
  });
}

for (const user of USERS) {
  await request(`${AUTH}:delete`, "POST", { localId: user.uid }).catch(() => {});
  await request(AUTH, "POST", {
    localId: user.uid,
    email: user.email,
    password: PASSWORD,
    displayName: user.name,
    emailVerified: true,
  });
  await setDoc(`teachers/${user.uid}`, {
    uid: user.uid,
    email: user.email,
    displayName: user.name,
    photoURL: null,
    provider: "password",
    active: true,
    onboardingCompleted: true,
    schoolIds: user.schoolIds,
    createdAt: ts(),
    lastLoginAt: ts(),
  });
  if (user.admin) await setDoc(`admins/${user.uid}`, { email: user.email, createdAt: ts() });
  for (let n = 1; n <= (user.decks ?? 0); n += 1) {
    const deck = buildDeck(user.uid, n);
    await setDoc(`teachers/${user.uid}/decks/${deck.deckId}`, {
      deckId: deck.deckId,
      title: deck.title,
      subject: deck.metadata.subject,
      grade: deck.metadata.grade,
      questionCount: deck.questions.length,
      source: "manual_import",
      gameDeckJson: JSON.stringify(deck),
      createdAt: ts(now - n * 60_000),
      updatedAt: ts(now - n * 60_000),
    });
  }
}

console.log(`Emulador pronto: ${SCHOOLS.length} escolas e ${USERS.length} contas de teste.`);
