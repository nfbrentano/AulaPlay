// Behaviour test of ../../../firestore.rules against a local Firestore emulator.
// Never talks to a real project: it only connects to the emulator host below.
//
//   java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-v*.jar \
//     --host 127.0.0.1 --port 8089 --rules firestore.rules     # repo root
//   node apps/lousa-viva/scripts/test-firestore-rules.mjs
//
// With the emulator running, the team transactions can be tested too:
//   (cd apps/lousa-viva && RULES_EMULATOR_PORT=8089 npx vitest run live-room-teams-emulator)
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

// Equipes na sala por QR Code
await setDoc(doc(seed, "teachers", "t4"), profile("t4", "t4@escola.test"));
await setDoc(doc(seed, "teachers", "t5"), profile("t5", "t5@escola.test"));
const host = dbAs("t4", "t4@escola.test");
const otherTeacher = dbAs("t5", "t5@escola.test");
const liveRoom = (pin, extra = {}) => ({
  pin,
  ownerUid: "t4",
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
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
  ...extra,
});
const teams = { teamCount: 4, teamSizes: [0, 0, 0, 0], teamStandingsJson: null };
const student = (id, extra = {}) => ({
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
  ...extra,
});
const roomRef = (db, pin) => doc(db, "liveRooms", pin);
const studentRef = (db, pin, id) => doc(db, "liveRooms", pin, "players", id);
const patchRoom = (db, pin, data) => () =>
  updateDoc(roomRef(db, pin), {
    ...data,
    updatedAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
  });

await expectRule("professor abre sala em equipes", true, () =>
  setDoc(roomRef(host, "500001"), liveRoom("500001", teams)));
await expectRule("professor abre sala individual", true, () =>
  setDoc(roomRef(host, "500002"), liveRoom("500002")));
await expectRule("sala com 7 equipes", false, () =>
  setDoc(roomRef(host, "500003"), liveRoom("500003", { teamCount: 7 })));
await expectRule("Crypto Hack com equipes", false, () =>
  setDoc(roomRef(host, "500004"),
    liveRoom("500004", { ...teams, dynamic: "crypto_hack", pacingMode: "self_paced" })));
await expectRule("classificação individual em sala de equipes", false,
  patchRoom(host, "500001", { rankingsJson: "[]" }));
await expectRule("placar das equipes", true,
  patchRoom(host, "500001", { teamStandingsJson: "[]" }));
await expectRule("mudar sala de equipes para individual", false,
  patchRoom(host, "500001", { teamCount: 3 }));
await expectRule("mudar sala individual para equipes", false,
  patchRoom(host, "500002", { teamCount: 4 }));
await expectRule("sala individual segue com classificação", true,
  patchRoom(host, "500002", { rankingsJson: "[]" }));

await expectRule("aluno entra escolhendo a equipe", false, () =>
  setDoc(studentRef(anonymous, "500001", "p1"), student("p1", { teamId: "team_1" })));
await expectRule("aluno entra na sala em equipes", true, () =>
  setDoc(studentRef(anonymous, "500001", "p1"), student("p1")));
await expectRule("aluno escolhe a equipe depois", false, () =>
  updateDoc(studentRef(anonymous, "500001", "p1"), { teamId: "team_2" }));
await expectRule("aluno escolhe a equipe ao sair", false, () =>
  updateDoc(studentRef(anonymous, "500001", "p1"), {
    teamId: "team_2", left: true, leftAt: serverTimestamp(), lastActiveAt: serverTimestamp(),
  }));
await expectRule("outro professor grava a equipe", false, () =>
  updateDoc(studentRef(otherTeacher, "500001", "p1"), { teamId: "team_2" }));
await expectRule("outro professor muda a contagem", false,
  patchRoom(otherTeacher, "500001", { teamSizes: [9, 0, 0, 0] }));
await expectRule("dono grava a equipe", true, () =>
  updateDoc(studentRef(host, "500001", "p1"), { teamId: "team_2", teamReleased: false }));
await expectRule("dono grava equipe que não existe", false, () =>
  updateDoc(studentRef(host, "500001", "p1"), { teamId: "team_9" }));
await expectRule("aluno sai mantendo a equipe", true, () =>
  updateDoc(studentRef(anonymous, "500001", "p1"), {
    left: true, leftAt: serverTimestamp(), lastActiveAt: serverTimestamp(),
  }));
await setDoc(studentRef(anonymous, "500002", "p1"), student("p1"));
await expectRule("equipe em sala individual", false, () =>
  updateDoc(studentRef(host, "500002", "p1"), { teamId: "team_1" }));

await Promise.all(apps.map((app) => deleteApp(app)));
console.log(failures ? `\n${failures} cenário(s) falharam` : "\nTodas as regras ok");
process.exit(failures ? 1 : 0);
