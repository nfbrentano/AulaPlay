// Behaviour test of ../../../firestore.rules against a local Firestore emulator.
// Never talks to a real project: it only connects to the emulator host below.
//
//   java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-v*.jar \
//     --host 127.0.0.1 --port 8089 --rules firestore.rules     # repo root
//   node apps/lousa-viva/scripts/test-firestore-rules.mjs
import { deleteApp, initializeApp } from "firebase/app";
import {
  arrayRemove,
  arrayUnion,
  collection,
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
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";

const HOST = "127.0.0.1";
const PORT = Number(process.env.RULES_EMULATOR_PORT || 8089);
const PROJECT = "demo-aulaplay-rules";

setLogLevel("silent");

const apps = [];
function dbAs(uid, email) {
  const app = initializeApp({ projectId: PROJECT }, `app-${apps.length}`);
  apps.push(app);
  const db = initializeFirestore(app, {});
  const token =
    uid === "owner" ? "owner" : uid ? { sub: uid, email } : undefined;
  connectFirestoreEmulator(db, HOST, PORT, { mockUserToken: token });
  return db;
}

const profile = (uid, email, extra = {}) => ({
  uid,
  email,
  displayName: "Professor",
  photoURL: null,
  provider: "password",
  createdAt: serverTimestamp(),
  lastLoginAt: serverTimestamp(),
  ...extra,
});

const deck = () => ({
  deckId: "d1",
  title: "Aula",
  questionCount: 1,
  source: "text",
  gameDeckJson: "{}",
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const room = (uid, pin) => ({
  pin,
  ownerUid: uid,
  realtimeWsUrl: "ws://localhost:1999",
  deckTitle: "Aula",
  createdAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
});

let failures = 0;
async function expectRule(name, allowed, operation) {
  let outcome = "allowed";
  try {
    await operation();
  } catch (err) {
    if (err?.code !== "permission-denied") throw err;
    outcome = "denied";
  }
  const ok = outcome === (allowed ? "allowed" : "denied");
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} (${outcome})`);
}

const readKey = (db) => () => getDoc(doc(db, "aiKeys", "k1"));
const listKeys = (db) => () =>
  getDocs(
    query(
      collection(db, "aiKeys"),
      where("active", "==", true),
      where("scope", "==", "all_teachers"),
      limit(10),
    ),
  );
const saveDeck = (db, uid) => () =>
  setDoc(doc(db, "teachers", uid, "decks", "d1"), deck());
const openRoom = (db, uid, pin) => () =>
  setDoc(doc(db, "publicRooms", pin), room(uid, pin));

await fetch(
  `http://${HOST}:${PORT}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
  { method: "DELETE" },
);

const seed = dbAs("owner");
await setDoc(doc(seed, "admins", "admin1"), { uid: "admin1" });
await setDoc(doc(seed, "teachers", "t1"), profile("t1", "t1@escola.test"));
await setDoc(
  doc(seed, "teachers", "t2"),
  profile("t2", "t2@escola.test", { active: false }),
);
await setDoc(doc(seed, "aiKeys", "k1"), {
  active: true,
  scope: "all_teachers",
  apiKey: "fake-test-key",
});

const intruder = dbAs("x1", "x1@fora.test");
await expectRule("intruso lê chave de IA", false, readKey(intruder));
await expectRule("intruso lista chaves de IA", false, listKeys(intruder));
await expectRule("intruso grava baralho", false, saveDeck(intruder, "x1"));
await expectRule("intruso cria sala", false, openRoom(intruder, "x1", "111111"));
await expectRule("intruso cria o próprio perfil", false, () =>
  setDoc(doc(intruder, "teachers", "x1"), profile("x1", "x1@fora.test")),
);
await expectRule("intruso cria perfil com e-mail alheio", false, () =>
  setDoc(doc(intruder, "teachers", "x1"), profile("x1", "vitima@escola.test")),
);

const anonymous = dbAs(null);
await expectRule("anônimo lê chave de IA", false, readKey(anonymous));

const admin = dbAs("admin1", "admin@escola.test");
await expectRule("admin sem perfil lê chave", true, readKey(admin));
await expectRule("admin sem perfil grava baralho", true, saveDeck(admin, "admin1"));
await expectRule("admin sem perfil cria sala", true, openRoom(admin, "admin1", "222222"));
await expectRule("admin cria perfil de professor", true, () =>
  setDoc(
    doc(admin, "teachers", "t3"),
    profile("t3", "t3@escola.test", {
      active: true,
      onboardingCompleted: false,
      createdBy: "admin1",
      invitedAt: serverTimestamp(),
    }),
  ),
);

const teacher = dbAs("t1", "t1@escola.test");
await expectRule("professor ativo lê chave", true, readKey(teacher));
await expectRule("professor ativo lista chaves", true, listKeys(teacher));
await expectRule("professor ativo grava baralho", true, saveDeck(teacher, "t1"));
await expectRule("professor ativo cria sala", true, openRoom(teacher, "t1", "333333"));
await expectRule("professor atualiza o próprio perfil", true, () =>
  updateDoc(doc(teacher, "teachers", "t1"), {
    email: "t1@escola.test",
    displayName: "Novo nome",
    lastLoginAt: serverTimestamp(),
  }),
);
await expectRule("professor troca e-mail por outro", false, () =>
  updateDoc(doc(teacher, "teachers", "t1"), {
    email: "vitima@escola.test",
    lastLoginAt: serverTimestamp(),
  }),
);

const disabled = dbAs("t2", "t2@escola.test");
await expectRule("professor desativado lê chave", false, readKey(disabled));
await expectRule("professor desativado grava baralho", false, saveDeck(disabled, "t2"));

// Escolas: cadastro e ligação só pelo administrador
const school = (id, uid, extra = {}) => ({
  schoolId: id,
  name: "Escola Um",
  nameKey: "escola um",
  active: true,
  createdBy: uid,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});
const createSchool = (db, id, uid, extra) => () =>
  setDoc(doc(db, "schools", id), school(id, uid, extra));
const readSchool = (db) => () => getDoc(doc(db, "schools", "s1"));
const listSchools = (db, max = 50) => () =>
  getDocs(query(collection(db, "schools"), limit(max)));
const setSchools = (db, uid, schoolIds) => () =>
  updateDoc(doc(db, "teachers", uid), { schoolIds });

await expectRule("admin cria escola", true, createSchool(admin, "s1", "admin1"));
await expectRule("admin cria escola em nome de outro", false, createSchool(admin, "s2", "t1"));
await expectRule("admin cria escola sem nome", false, createSchool(admin, "s2", "admin1", { name: "" }));
await expectRule("admin cria escola com campo extra", false, createSchool(admin, "s2", "admin1", { x: 1 }));
await expectRule("admin lista escolas", true, listSchools(admin));
await expectRule("admin lista escolas sem limite válido", false, listSchools(admin, 51));
await expectRule("admin renomeia e desativa escola", true, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    name: "Escola 1",
    nameKey: "escola 1",
    active: false,
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin troca o autor da escola", false, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    createdBy: "outro",
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin exclui escola", false, () => deleteDoc(doc(admin, "schools", "s1")));
await expectRule("admin liga professor a escola", true, () =>
  updateDoc(doc(admin, "teachers", "t1"), { schoolIds: arrayUnion("s1") }),
);
const many = Array.from({ length: 11 }, (_, i) => `s${i}`);
await expectRule("admin liga a 10 escolas", true, setSchools(admin, "t3", many.slice(0, 10)));
await expectRule("admin liga à 11ª escola", false, () =>
  updateDoc(doc(admin, "teachers", "t3"), { schoolIds: arrayUnion("s10") }),
);
await expectRule("admin grava escola repetida", false, setSchools(admin, "t3", ["s1", "s1"]));
await expectRule("professor com escola entra no app", true, () =>
  updateDoc(doc(teacher, "teachers", "t1"), {
    email: "t1@escola.test",
    displayName: "Novo nome",
    lastLoginAt: serverTimestamp(),
  }),
);
await expectRule("professor com escola cria sala", true, openRoom(teacher, "t1", "444444"));
for (const [who, db] of [
  ["professor", teacher],
  ["professor desativado", disabled],
  ["intruso", intruder],
  ["anônimo", anonymous],
]) {
  await expectRule(`${who} lê escola`, false, readSchool(db));
  await expectRule(`${who} lista escolas`, false, listSchools(db));
  await expectRule(`${who} cria escola`, false, createSchool(db, "s9", "t1"));
}
await expectRule("professor muda as próprias escolas", false, () =>
  updateDoc(doc(teacher, "teachers", "t1"), {
    schoolIds: ["s1", "s2"],
    lastLoginAt: serverTimestamp(),
  }),
);
await expectRule("professor remove a própria escola", false, () =>
  updateDoc(doc(teacher, "teachers", "t1"), {
    schoolIds: arrayRemove("s1"),
    lastLoginAt: serverTimestamp(),
  }),
);
await expectRule("admin desativa professor com escola", true, () =>
  updateDoc(doc(admin, "teachers", "t1"), {
    active: false,
    lastLoginAt: serverTimestamp(),
  }),
);
await expectRule("admin desfaz a ligação", true, () =>
  updateDoc(doc(admin, "teachers", "t1"), { schoolIds: arrayRemove("s1") }),
);

await Promise.all(apps.map((app) => deleteApp(app)));
console.log(failures ? `\n${failures} cenário(s) falharam` : "\nTodas as regras ok");
process.exit(failures ? 1 : 0);
