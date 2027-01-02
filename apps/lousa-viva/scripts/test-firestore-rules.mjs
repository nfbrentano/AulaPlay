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
  writeBatch,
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
const listDecks = (db, uid, max) => () =>
  getDocs(query(collection(db, "teachers", uid, "decks"), limit(max)));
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

const deckOwner = dbAs("t1", "t1@escola.test");
await expectRule("professor lista 50 baralhos", true, listDecks(deckOwner, "t1", 50));
await expectRule("professor lista 51 baralhos", false, listDecks(deckOwner, "t1", 51));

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
await expectRule("admin habilita imagens raster e limite na escola", true, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    allowAiRasterImages: true,
    monthlyAiImageLimit: 200,
    aiRasterModel: "gemini-3.1-flash-lite-image",
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin informa modelo raster inválido na escola", false, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    aiRasterModel: "modelo-invalido",
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin ativa enforceMonthlyAiHardLimit na escola", true, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    enforceMonthlyAiHardLimit: true,
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin informa enforceMonthlyAiHardLimit inválido na escola", false, () =>
  updateDoc(doc(admin, "schools", "s1"), {
    enforceMonthlyAiHardLimit: "sim",
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("professor registra uso generate_diagram_svg", true, () =>
  setDoc(doc(teacher, "aiUsage", "use_svg_test_1"), {
    usageId: "use_svg_test_1",
    month: "2026-12",
    schoolId: null,
    scopeType: "all_teachers",
    teacherUid: "t1",
    keyId: "k1",
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    usageType: "generate_diagram_svg",
    uses: 1,
    inputTokens: 350,
    outputTokens: 980,
    createdAt: serverTimestamp(),
  }),
);
await expectRule("professor registra uso generate_image_raster", true, () =>
  setDoc(doc(teacher, "aiUsage", "use_img_test_1"), {
    usageId: "use_img_test_1",
    month: "2026-12",
    schoolId: null,
    scopeType: "teacher",
    teacherUid: "t1",
    keyId: "k1",
    provider: "gemini",
    model: "gemini-3.1-flash-lite-image",
    usageType: "generate_image_raster",
    uses: 1,
    inputTokens: 150,
    outputTokens: 1120,
    createdAt: serverTimestamp(),
  }),
);
await expectRule("admin cria chave reserva com isFallback boolean", true, () =>
  setDoc(doc(admin, "aiKeys", "k_fallback_test"), {
    keyId: "k_fallback_test",
    label: "Reserva NVIDIA",
    provider: "nvidia_nim",
    model: "meta/llama-3.3-70b-instruct",
    apiKey: "nvapi-FallbackSecretTest1234",
    scope: "all_teachers",
    assignedToUid: null,
    schoolId: null,
    active: true,
    isFallback: true,
    createdBy: "admin1",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }),
);
await expectRule("admin cria chave com isFallback inválido", false, () =>
  setDoc(doc(admin, "aiKeys", "k_fallback_bad"), {
    keyId: "k_fallback_bad",
    label: "Reserva Inválida",
    provider: "nvidia_nim",
    model: "meta/llama-3.3-70b-instruct",
    apiKey: "nvapi-FallbackSecretTest5678",
    scope: "all_teachers",
    assignedToUid: null,
    schoolId: null,
    active: true,
    isFallback: "yes",
    createdBy: "admin1",
    createdAt: serverTimestamp(),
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
  // t1 está ligado a s1, então passa a ler essa escola (biblioteca)
  await expectRule(`${who} lê escola`, db === teacher, readSchool(db));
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

// Biblioteca da escola: publicações por escola, só para quem é dela
const link = (uid, schoolIds, extra = {}) =>
  setDoc(doc(seed, "teachers", uid), profile(uid, `${uid}@escola.test`, { schoolIds, ...extra }));
for (const [id, active] of [["lib1", true], ["lib2", true], ["off", false]]) {
  await setDoc(doc(seed, "schools", id), { ...school(id, "admin1"), name: id, nameKey: id, active });
}
await link("ana", ["lib1", "off"]);
await link("bia", ["lib1"]);
await link("caio", ["lib2"]);
await link("duda", ["lib1"], { active: false });

const [ana, bia, caio, duda] = ["ana", "bia", "caio", "duda"].map((uid) =>
  dbAs(uid, `${uid}@escola.test`),
);

const pubRef = (db, schoolId, id) => doc(db, "schools", schoolId, "publications", id);
const contentRef = (db, schoolId, id) => doc(pubRef(db, schoolId, id), "content", "deck");
const card = (uid, extra = {}) => ({
  publicationId: `${uid}_d1`,
  authorUid: uid,
  authorName: "Professor",
  originalAuthorUid: null,
  originalAuthorName: null,
  sourceDeckId: "d1",
  title: "Aula",
  subject: null,
  grade: null,
  bnccCodes: [],
  questionCount: 1,
  sourceUpdatedAt: Timestamp.now(),
  likeCount: 0,
  useCount: 0,
  publishedAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});
const content = () => ({ gameDeckJson: "{}", updatedAt: serverTimestamp() });
const publish = (db, schoolId, uid, extra = {}) => () => {
  const data = card(uid, extra);
  const batch = writeBatch(db);
  batch.set(pubRef(db, schoolId, data.publicationId), data);
  batch.set(contentRef(db, schoolId, data.publicationId), content());
  return batch.commit();
};
const republish = (db, schoolId, id, patch = {}) => () => {
  const batch = writeBatch(db);
  batch.update(pubRef(db, schoolId, id), { ...patch, updatedAt: serverTimestamp() });
  batch.set(contentRef(db, schoolId, id), content());
  return batch.commit();
};
const retire = (db, schoolId, id) => () => {
  const batch = writeBatch(db);
  batch.delete(pubRef(db, schoolId, id));
  batch.delete(contentRef(db, schoolId, id));
  return batch.commit();
};
const listPubs = (db, schoolId, max = 20) => () =>
  getDocs(query(collection(db, "schools", schoolId, "publications"), limit(max)));

await expectRule("professor lê a própria escola", true, () => getDoc(doc(ana, "schools", "lib1")));
await expectRule("professor lê a própria escola desativada", true, () => getDoc(doc(ana, "schools", "off")));
await expectRule("professor lê escola alheia", false, () => getDoc(doc(ana, "schools", "lib2")));
await expectRule("professor vinculado lista escolas", false, listSchools(ana));

await expectRule("professor publica na própria escola", true, publish(ana, "lib1", "ana"));
await expectRule("professor publica em escola alheia", false, publish(ana, "lib2", "ana"));
await expectRule("professor publica em escola desativada", false, publish(ana, "off", "ana"));
await expectRule("professor desativado publica", false, publish(duda, "lib1", "duda"));
await expectRule("publica em nome de outro", false, publish(bia, "lib1", "ana"));
await expectRule("publica com nome de autor falso", false, publish(bia, "lib1", "bia", { authorName: "Outra" }));
await expectRule("publica com contador adulterado", false, publish(bia, "lib1", "bia", { useCount: 9 }));
await expectRule("publica com campo a mais", false, publish(bia, "lib1", "bia", { email: "bia@escola.test" }));
await expectRule("publica cartão sem conteúdo", false, () =>
  setDoc(pubRef(bia, "lib1", "bia_d1"), card("bia")),
);
await expectRule("publica conteúdo sem cartão", false, () =>
  setDoc(contentRef(bia, "lib1", "bia_d1"), content()),
);

await expectRule("colega lê o cartão", true, () => getDoc(pubRef(bia, "lib1", "ana_d1")));
await expectRule("colega lê o conteúdo", true, () => getDoc(contentRef(bia, "lib1", "ana_d1")));
await expectRule("colega lista a biblioteca", true, listPubs(bia, "lib1"));
await expectRule("lista com mais de 50", false, listPubs(bia, "lib1", 51));
await expectRule("lista conteúdos", false, () =>
  getDocs(query(collection(pubRef(bia, "lib1", "ana_d1"), "content"), limit(1))),
);
await expectRule("admin lê a biblioteca", true, listPubs(admin, "lib1"));
for (const [who, db] of [
  ["professor de outra escola", caio],
  ["professor desativado", duda],
  ["intruso", intruder],
  ["anônimo (aluno ou visitante)", anonymous],
]) {
  await expectRule(`${who} lista a biblioteca`, false, listPubs(db, "lib1"));
  await expectRule(`${who} lê o cartão`, false, () => getDoc(pubRef(db, "lib1", "ana_d1")));
  await expectRule(`${who} lê o conteúdo`, false, () => getDoc(contentRef(db, "lib1", "ana_d1")));
  await expectRule(`${who} publica`, false, publish(db, "lib1", "zz"));
  await expectRule(`${who} atualiza`, false, republish(db, "lib1", "ana_d1"));
  await expectRule(`${who} retira`, false, retire(db, "lib1", "ana_d1"));
}

await expectRule("autor atualiza", true, republish(ana, "lib1", "ana_d1", { title: "Nova" }));
await expectRule("colega atualiza", false, republish(bia, "lib1", "ana_d1"));
await expectRule("autor muda curtidas", false, republish(ana, "lib1", "ana_d1", { likeCount: 5 }));
await expectRule("autor muda usos direto", false, () =>
  updateDoc(pubRef(ana, "lib1", "ana_d1"), { useCount: 5 }),
);
await expectRule("colega troca só o conteúdo", false, () =>
  setDoc(contentRef(bia, "lib1", "ana_d1"), content()),
);
await expectRule("autor apaga só o cartão", false, () => deleteDoc(pubRef(ana, "lib1", "ana_d1")));
await expectRule("autor apaga só o conteúdo", false, () => deleteDoc(contentRef(ana, "lib1", "ana_d1")));
await expectRule("colega retira", false, retire(bia, "lib1", "ana_d1"));

// Usos: um por colega, sempre junto do total
const useRef = (db, uid, id = "ana_d1") => doc(pubRef(db, "lib1", id), "uses", uid);
const publishedAtOf = async (id) => (await getDoc(pubRef(seed, "lib1", id))).data().publishedAt;
const stamp = await publishedAtOf("ana_d1");
const countUse = (db, uid, total, at = stamp) => () => {
  const batch = writeBatch(db);
  batch.set(useRef(db, uid), { publishedAt: at });
  batch.update(pubRef(db, "lib1", "ana_d1"), { useCount: total });
  return batch.commit();
};
await expectRule("colega grava o total direto", false, () =>
  updateDoc(pubRef(bia, "lib1", "ana_d1"), { useCount: 1 }),
);
await expectRule("colega grava o uso sem o total", false, () =>
  setDoc(useRef(bia, "bia"), { publishedAt: stamp }),
);
await expectRule("colega soma 5 usos", false, countUse(bia, "bia", 5));
await expectRule("uso em nome de outro", false, countUse(bia, "eva", 1));
await expectRule("autor conta o próprio uso", false, countUse(ana, "ana", 1));
await expectRule("professor de outra escola conta uso", false, countUse(caio, "caio", 1));
await expectRule("colega conta o primeiro uso", true, countUse(bia, "bia", 1));
await expectRule("colega conta de novo", false, countUse(bia, "bia", 2));

// Curtidas: entram e saem junto do total
const likeDoc = (db, uid) => doc(pubRef(db, "lib1", "ana_d1"), "likes", uid);
const like = (db, uid, total) => () => {
  const batch = writeBatch(db);
  batch.set(likeDoc(db, uid), { publishedAt: stamp });
  batch.update(pubRef(db, "lib1", "ana_d1"), { likeCount: total });
  return batch.commit();
};
const unlike = (db, uid, total) => () => {
  const batch = writeBatch(db);
  batch.delete(likeDoc(db, uid));
  batch.update(pubRef(db, "lib1", "ana_d1"), { likeCount: total });
  return batch.commit();
};
await expectRule("autor curte o próprio jogo", false, like(ana, "ana", 1));
await expectRule("colega descurte sem ter curtido", false, unlike(bia, "bia", -1));
await expectRule("colega curte", true, like(bia, "bia", 1));
await expectRule("colega curte de novo", false, like(bia, "bia", 2));
await expectRule("apaga a curtida sem baixar o total", false, () => deleteDoc(likeDoc(bia, "bia")));
await expectRule("baixa o total sem apagar a curtida", false, () =>
  updateDoc(pubRef(bia, "lib1", "ana_d1"), { likeCount: 0 }),
);
await expectRule("colega descurte", true, unlike(bia, "bia", 0));

// Avisos: um por professor e jogo, lidos só pelo administrador
const report = (db, uid, extra = {}) => () =>
  setDoc(doc(db, "libraryReports", `lib1_ana_d1_${uid}`), {
    reportId: `lib1_ana_d1_${uid}`, schoolId: "lib1", publicationId: "ana_d1", title: "Nova",
    reason: "wrong", reporterUid: uid, updatedAt: serverTimestamp(), ...extra,
  });
const listReportsAs = (db) => () => getDocs(query(collection(db, "libraryReports"), limit(20)));
await expectRule("colega avisa um problema", true, report(bia, "bia"));
await expectRule("avisa de novo, trocando o motivo", true, report(bia, "bia", { reason: "copyright" }));
await expectRule("aviso com motivo inventado", false, report(bia, "bia", { reason: "x" }));
await expectRule("aviso em nome de outro", false, report(bia, "eva"));
await expectRule("autor avisa sobre o próprio jogo", false, report(ana, "ana"));
await expectRule("professor de outra escola avisa", false, report(caio, "caio"));
await expectRule("autor lista avisos", false, listReportsAs(ana));
await expectRule("quem avisou não lê os avisos", false, listReportsAs(bia));
await expectRule("admin lista avisos", true, listReportsAs(admin));
await expectRule("colega encerra aviso", false, () => deleteDoc(doc(bia, "libraryReports", "lib1_ana_d1_bia")));
await expectRule("admin encerra aviso", true, () => deleteDoc(doc(admin, "libraryReports", "lib1_ana_d1_bia")));

await expectRule("publica cópia com autor original", true,
  publish(bia, "lib1", "bia", { originalAuthorUid: "ana", originalAuthorName: "Ana" }),
);
await expectRule("admin troca o título", false, () =>
  updateDoc(pubRef(admin, "lib1", "ana_d1"), { title: "X" }),
);
await expectRule("admin põe outro nome de autor", false, () =>
  updateDoc(pubRef(admin, "lib1", "ana_d1"), { authorName: "Outro" }),
);
await expectRule("professor marca autor como excluído", false, () =>
  setDoc(doc(bia, "removedAuthors", "ana"), { uid: "ana", removedAt: serverTimestamp() }),
);
await expectRule("admin marca autor como excluído", true, () =>
  setDoc(doc(admin, "removedAuthors", "ana"), { uid: "ana", removedAt: serverTimestamp() }),
);
await expectRule("admin remove o nome do autor", true, () =>
  updateDoc(pubRef(admin, "lib1", "ana_d1"), { authorName: null }),
);
await expectRule("admin remove o nome do autor original", true, () =>
  updateDoc(pubRef(admin, "lib1", "bia_d1"), { originalAuthorName: null }),
);
await expectRule("cópia antiga devolve o nome removido", false,
  republish(bia, "lib1", "bia_d1", { originalAuthorName: "Ana" }),
);
await expectRule("cópia antiga sai sem o nome", true, republish(bia, "lib1", "bia_d1"));

await expectRule("autor retira", true, retire(bia, "lib1", "bia_d1"));
await expectRule("admin retira", true, retire(admin, "lib1", "ana_d1"));

// Pior caso de leituras por lote: cópia publicada por quem está em 10 escolas
await link("eva", ["lib1", ...Array.from({ length: 9 }, (_, i) => `x${i}`)]);
const eva = dbAs("eva", "eva@escola.test");
await expectRule("publica cópia estando em 10 escolas", true,
  publish(eva, "lib1", "eva", { originalAuthorUid: "bia", originalAuthorName: "Bia" }),
);
await expectRule("atualiza e retira no mesmo limite", true, async () => {
  await republish(eva, "lib1", "eva_d1")();
  await retire(eva, "lib1", "eva_d1")();
});

await setDoc(doc(seed, "schools", "lib1"), { active: false }, { merge: true });
await expectRule("escola desativada esconde a biblioteca", false, listPubs(bia, "lib1"));

{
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

// Leitura em voz alta na sala por QR Code (CT09 / CA15, CA18)
await expectRule("professor abre sala com leitura desligada e voz online permitida", true, () =>
  setDoc(roomRef(host, "500005"),
    liveRoom("500005", { studentReadAloud: false, studentOnlineVoice: true })));
await expectRule("professor abre sala sem campos de leitura (compatibilidade legada)", true, () =>
  setDoc(roomRef(host, "500006"), liveRoom("500006")));
await expectRule("professor abre sala com studentReadAloud inválido", false, () =>
  setDoc(roomRef(host, "500007"), liveRoom("500007", { studentReadAloud: "nao" })));
await expectRule("professor abre sala com studentOnlineVoice inválido", false, () =>
  setDoc(roomRef(host, "500008"), liveRoom("500008", { studentOnlineVoice: 1 })));

// Blindagem contra sabotagem nas salas por QR Code (CA04, CA05 / CT05)
await updateDoc(roomRef(host, "500002"), {
  phase: "QUESTION_ACTIVE",
  updatedAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + 3_600_000),
});
await setDoc(studentRef(anonymous, "500002", "p_leave"), student("p_leave"));
await expectRule("aluno ativo envia resposta válida", true, () =>
  setDoc(doc(anonymous, "liveRooms", "500002", "answers", "p1_q1"), {
    answerId: "p1_q1",
    playerId: "p1",
    questionId: "q1",
    optionId: "A",
    responseMs: 1200,
    submittedAt: serverTimestamp(),
  }));
await updateDoc(studentRef(anonymous, "500002", "p_leave"), {
  left: true,
  leftAt: serverTimestamp(),
  lastActiveAt: serverTimestamp(),
});
await expectRule("aluno que saiu (left == true) tenta gravar resposta", false, () =>
  setDoc(doc(anonymous, "liveRooms", "500002", "answers", "p_leave_q1"), {
    answerId: "p_leave_q1",
    playerId: "p_leave",
    questionId: "q1",
    optionId: "A",
    responseMs: 1200,
    submittedAt: serverTimestamp(),
  }));

await setDoc(
  roomRef(host, "500009"),
  liveRoom("500009", {
    dynamic: "crypto_hack",
    pacingMode: "self_paced",
    phase: "QUESTION_ACTIVE",
  }),
);
await setDoc(studentRef(anonymous, "500009", "att1"), student("att1"));
const fakePublicTarget = "pub_0123456789abcdef0123456789abcdef";

await expectRule("hackRequest sem resposta prévia em /answers", false, () =>
  setDoc(doc(anonymous, "liveRooms", "500009", "hackRequests", "att1_q1"), {
    requestId: "att1_q1",
    attackerId: "att1",
    questionId: "q1",
    attackerNickname: "Aluno",
    kind: "terminal_reward",
    terminalIndex: 0,
    rewardType: "double",
    deltaPoints: 50,
    createdAt: serverTimestamp(),
  }));

await setDoc(doc(anonymous, "liveRooms", "500009", "answers", "att1_q1"), {
  answerId: "att1_q1",
  playerId: "att1",
  questionId: "q1",
  optionId: "A",
  responseMs: 900,
  submittedAt: serverTimestamp(),
});

await expectRule("hackRequest com requestId divergente de attackerId_questionId", false, () =>
  setDoc(doc(anonymous, "liveRooms", "500009", "hackRequests", "att1_q1_t0"), {
    requestId: "att1_q1_t0",
    attackerId: "att1",
    questionId: "q1",
    attackerNickname: "Aluno",
    kind: "terminal_reward",
    terminalIndex: 0,
    rewardType: "double",
    deltaPoints: 50,
    createdAt: serverTimestamp(),
  }));

await expectRule("hack_attempt com targetId privado em vez de pub_...", false, () =>
  setDoc(doc(anonymous, "liveRooms", "500009", "hackRequests", "att1_q1"), {
    requestId: "att1_q1",
    attackerId: "att1",
    questionId: "q1",
    attackerNickname: "Aluno",
    kind: "hack_attempt",
    terminalIndex: 1,
    rewardType: "hack",
    targetId: "outro_privado",
    guessedPassword: "SOLAR-7",
    createdAt: serverTimestamp(),
  }));

await expectRule("hack_attempt válido após resposta enviada e targetId pub_...", true, () =>
  setDoc(doc(anonymous, "liveRooms", "500009", "hackRequests", "att1_q1"), {
    requestId: "att1_q1",
    attackerId: "att1",
    questionId: "q1",
    attackerNickname: "Aluno",
    kind: "hack_attempt",
    terminalIndex: 1,
    rewardType: "hack",
    targetId: fakePublicTarget,
    guessedPassword: "SOLAR-7",
    createdAt: serverTimestamp(),
  }));

await expectRule("sobrescrita de hackRequest existente (update bloqueado)", false, () =>
  setDoc(doc(anonymous, "liveRooms", "500009", "hackRequests", "att1_q1"), {
    requestId: "att1_q1",
    attackerId: "att1",
    questionId: "q1",
    attackerNickname: "Aluno",
    kind: "terminal_reward",
    terminalIndex: 0,
    rewardType: "double",
    deltaPoints: 200,
    createdAt: serverTimestamp(),
  }));
}


await Promise.all(apps.map((app) => deleteApp(app)));
console.log(failures ? `\n${failures} cenário(s) falharam` : "\nTodas as regras ok");
process.exit(failures ? 1 : 0);
