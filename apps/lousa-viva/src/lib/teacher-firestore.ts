"use client";

import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  createEmptyTeacherPreferences,
  type GameDeck,
  type GameSessionSummary,
  type PublicGameSession,
  type TeacherFolder,
  type TeacherPreferences,
} from "@lousa-viva/contracts";
import {
  assertListReachedServer,
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseClientConfigured,
} from "./firebase-client";
import { normalizeClassGroup } from "./match-filters";
import { MAX_QUESTIONS_PER_GAME } from "./question-rules";
import { normalizeTeacherPreferences } from "./teacher-preferences";
import { DeckSaveError } from "./user-message";

export type { TeacherFolder, TeacherPreferences };

const MAX_SERIALIZED_DECK_CHARS = 145_000;
const MAX_SERIALIZED_SESSION_CHARS = 145_000;
const MAX_RECENT_DECKS_LIMIT = 50;
const MAX_HISTORY_SESSIONS_LIMIT = 50;
const DEFAULT_HISTORY_SESSIONS_LIMIT = 20;

export class TeacherAccountDisabledError extends Error {
  constructor(
    message = "Esta conta não tem acesso ao AulaPlay: está desativada ou não foi cadastrada. Fale com o administrador.",
  ) {
    super(message);
    this.name = "TeacherAccountDisabledError";
  }
}

// Mirrors isAdmin() in firestore.rules: custom claim or /admins/{uid}.
async function isAdminAccount(db: Firestore, uid: string): Promise<boolean> {
  const current = getFirebaseAuth().currentUser;
  if (current?.uid === uid) {
    const { claims } = await current.getIdTokenResult();
    if (claims.role === "admin") return true;
  }
  return (await getDoc(doc(db, "admins", uid))).exists();
}

/** False for deactivated or never-provisioned accounts; true if the check itself fails. */
export async function checkTeacherAccountActive(uid: string): Promise<boolean> {
  if (!isFirebaseClientConfigured() || !uid) {
    return true;
  }
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, "teachers", uid));
    if (!snap.exists()) {
      return await isAdminAccount(db, uid);
    }
    const data = snap.data() as { active?: unknown } | undefined;
    return data?.active !== false;
  } catch {
    return true;
  }
}

export interface SavedTeacherDeck {
  deckId: string;
  title: string;
  subject: string | null;
  grade: string | null;
  questionCount: number;
  source: string;
  gameDeck: GameDeck;
  updatedAtIso: string;
}

function resolveTeacherProvider(user: User): "google.com" | "password" {
  const hasGoogle = user.providerData?.some(
    (entry) => entry.providerId === "google.com",
  );
  return hasGoogle ? "google.com" : "password";
}

function normalizeDisplayName(user: User): string {
  const candidate =
    user.displayName?.trim() ||
    user.email?.split("@")[0]?.trim() ||
    "Professor";
  return candidate.slice(0, 120);
}

export async function getTeacherOnboardingStatus(
  uid: string,
): Promise<boolean> {
  if (!isFirebaseClientConfigured() || !uid) {
    return true;
  }
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, "teachers", uid));
    if (!snap.exists()) {
      return true;
    }
    const data = snap.data() as { onboardingCompleted?: unknown } | undefined;
    return data?.onboardingCompleted !== false;
  } catch {
    return true;
  }
}

export interface SyncTeacherProfileOptions {
  onboardingCompleted?: boolean;
  displayNameOverride?: string;
}

export async function syncTeacherProfile(
  user: User,
  options: SyncTeacherProfileOptions = {},
): Promise<void> {
  if (!isFirebaseClientConfigured() || !user.uid) {
    return;
  }

  const db = getFirebaseDb();
  const teacherRef = doc(db, "teachers", user.uid);
  const existing = await getDoc(teacherRef);

  const resolvedDisplayName = options.displayNameOverride?.trim()
    ? options.displayNameOverride.trim().slice(0, 120)
    : normalizeDisplayName(user);

  const profileFields: Record<string, unknown> = {
    email: (user.email ?? "").trim().slice(0, 320),
    displayName: resolvedDisplayName,
    photoURL: user.photoURL ? user.photoURL.trim().slice(0, 1000) : null,
    provider: resolveTeacherProvider(user),
    lastLoginAt: serverTimestamp(),
  };

  if (options.onboardingCompleted !== undefined) {
    profileFields.onboardingCompleted = options.onboardingCompleted;
  }

  if (existing.exists()) {
    const existingData = existing.data() as { active?: unknown } | undefined;
    if (existingData?.active === false) {
      throw new TeacherAccountDisabledError();
    }
    await updateDoc(teacherRef, profileFields);
  } else {
    // Teachers are provisioned by an admin; only admins create their own profile.
    if (!(await isAdminAccount(db, user.uid))) {
      throw new TeacherAccountDisabledError();
    }
    await setDoc(teacherRef, {
      uid: user.uid,
      ...profileFields,
      createdAt: serverTimestamp(),
    });
  }
}

const SAVE_TIMEOUT_MS = 15_000;

/** Offline, Firestore queues the write and never answers: fail instead. */
function withSaveTimeout<T>(pending: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    pending,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new DeckSaveError("network")),
        SAVE_TIMEOUT_MS,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function saveTeacherDeck(
  uid: string,
  deck: GameDeck,
  source: string,
): Promise<boolean> {
  if (!isFirebaseClientConfigured() || !uid || !deck.deckId) {
    return false;
  }
  const safeDeckId = deck.deckId.trim().slice(0, 80);
  if (!safeDeckId) return false;

  const gameDeckJson = JSON.stringify(deck);
  if (gameDeckJson.length > MAX_SERIALIZED_DECK_CHARS) {
    throw new DeckSaveError("size");
  }
  if (deck.questions.length > MAX_QUESTIONS_PER_GAME) {
    throw new DeckSaveError("count");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new DeckSaveError("network");
  }

  const db = getFirebaseDb();
  const deckRef = doc(db, "teachers", uid, "decks", safeDeckId);
  const existing = await withSaveTimeout(getDoc(deckRef));

  const baseFields = {
    title: deck.title.trim().slice(0, 180) || "Aula sem título",
    subject: deck.metadata.subject?.trim().slice(0, 80) || null,
    grade: deck.metadata.grade?.trim().slice(0, 80) || null,
    questionCount: Math.max(1, deck.questions.length),
    source: source.trim().slice(0, 40) || "manual_import",
    gameDeckJson,
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await withSaveTimeout(updateDoc(deckRef, baseFields));
  } else {
    await withSaveTimeout(
      setDoc(deckRef, {
        deckId: safeDeckId,
        ...baseFields,
        createdAt: serverTimestamp(),
      }),
    );
  }
  return true;
}

export interface TeacherDecksPage {
  items: SavedTeacherDeck[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

function parseSavedTeacherDeckDocs(
  docs: readonly QueryDocumentSnapshot[],
): SavedTeacherDeck[] {
  const items: SavedTeacherDeck[] = [];

  for (const docSnap of docs) {
    const data = docSnap.data() as {
      deckId?: string;
      title?: string;
      subject?: string | null;
      grade?: string | null;
      questionCount?: number;
      source?: string;
      gameDeckJson?: string;
      updatedAt?: Timestamp;
    };

    if (!data.gameDeckJson) continue;
    try {
      const parsed = JSON.parse(data.gameDeckJson) as Partial<GameDeck> | null;
      if (
        !parsed ||
        typeof parsed !== "object" ||
        typeof parsed.deckId !== "string" ||
        typeof parsed.title !== "string" ||
        !Array.isArray(parsed.questions) ||
        parsed.questions.length === 0
      ) {
        continue;
      }
      const gameDeck = parsed as GameDeck;
      items.push({
        deckId: data.deckId ?? docSnap.id,
        title: data.title ?? gameDeck.title,
        subject: data.subject ?? null,
        grade: data.grade ?? null,
        questionCount: data.questionCount ?? gameDeck.questions.length,
        source: data.source ?? "manual_import",
        gameDeck,
        updatedAtIso:
          data.updatedAt && typeof data.updatedAt.toDate === "function"
            ? data.updatedAt.toDate().toISOString()
            : gameDeck.createdAt,
      });
    } catch {
      // Skip malformed legacy entries safely
    }
  }

  return items;
}

export async function listTeacherDecksPage(
  uid: string,
  options: {
    pageSize?: number;
    cursor?: QueryDocumentSnapshot | null;
  } = {},
): Promise<TeacherDecksPage> {
  if (!isFirebaseClientConfigured() || !uid) {
    return { items: [], lastDoc: null, hasMore: false };
  }

  const db = getFirebaseDb();
  // One extra document tells whether there are more, and the security rules
  // refuse lists above MAX_RECENT_DECKS_LIMIT.
  const largestPage = MAX_RECENT_DECKS_LIMIT - 1;
  const safeLimit = Math.max(
    1,
    Math.min(largestPage, options.pageSize ?? largestPage),
  );
  const constraints = [
    orderBy("updatedAt", "desc"),
    ...(options.cursor ? [startAfter(options.cursor)] : []),
    limit(safeLimit + 1),
  ];
  const decksQuery = query(
    collection(db, "teachers", uid, "decks"),
    ...constraints,
  );

  const snap = await getDocs(decksQuery);
  assertListReachedServer(snap);
  const hasMore = snap.docs.length > safeLimit;
  const pageDocs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs;
  return {
    items: parseSavedTeacherDeckDocs(pageDocs),
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1]! : null,
    hasMore,
  };
}

export async function listRecentTeacherDecks(
  uid: string,
  maxItems: number = MAX_RECENT_DECKS_LIMIT,
): Promise<SavedTeacherDeck[]> {
  if (!isFirebaseClientConfigured() || !uid) {
    return [];
  }

  const db = getFirebaseDb();
  const safeLimit = Math.max(1, Math.min(MAX_RECENT_DECKS_LIMIT, maxItems));
  const decksQuery = query(
    collection(db, "teachers", uid, "decks"),
    orderBy("updatedAt", "desc"),
    limit(safeLimit),
  );

  const snap = await getDocs(decksQuery);
  assertListReachedServer(snap);
  return parseSavedTeacherDeckDocs(snap.docs);
}

export async function deleteTeacherDeck(
  uid: string,
  deckId: string,
): Promise<void> {
  if (!isFirebaseClientConfigured() || !uid || !deckId) {
    return;
  }
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "teachers", uid, "decks", deckId));
}

/**
 * Loads the single teacher preferences document (`/teachers/{uid}/preferences/default`)
 * containing pinned favorite deck IDs and custom folders.
 */
export async function loadTeacherPreferences(
  uid: string,
): Promise<TeacherPreferences> {
  if (!isFirebaseClientConfigured() || !uid) {
    return createEmptyTeacherPreferences();
  }

  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "teachers", uid, "preferences", "default"));
  if (!snap.exists()) {
    return createEmptyTeacherPreferences();
  }

  return normalizeTeacherPreferences(snap.data());
}

/**
 * Persists the teacher's favorites and folders to `/teachers/{uid}/preferences/default`.
 */
export async function saveTeacherPreferences(
  uid: string,
  preferences: TeacherPreferences,
): Promise<void> {
  if (!isFirebaseClientConfigured() || !uid) {
    return;
  }

  const normalized = normalizeTeacherPreferences(preferences);
  const db = getFirebaseDb();
  await setDoc(doc(db, "teachers", uid, "preferences", "default"), {
    favorites: normalized.favorites,
    folders: normalized.folders,
    updatedAt: serverTimestamp(),
  });
}

export type TeacherSessionStatus = "lobby" | "playing" | "finished";

export interface SavedTeacherSessionEntry {
  sessionId: string;
  deckId: string;
  title: string;
  status: TeacherSessionStatus;
  session: PublicGameSession;
  summary: GameSessionSummary | null;
  updatedAtIso: string;
  classGroup?: string;
  /** QR room the match came from (absent for board matches and old records). */
  room?: { pin: string; createdAtMs: number };
}

export async function saveTeacherSession(
  uid: string,
  session: PublicGameSession,
  options: {
    status?: TeacherSessionStatus;
    summary?: GameSessionSummary | null;
  } = {},
): Promise<boolean> {
  if (!isFirebaseClientConfigured() || !uid || !session.sessionId) {
    return false;
  }

  const safeSessionId = session.sessionId.trim().slice(0, 80);
  const safeDeckId = session.gameDeck.deckId.trim().slice(0, 80);
  if (!safeSessionId || !safeDeckId) return false;

  const gameSessionJson = JSON.stringify(session);
  const summaryJson = options.summary ? JSON.stringify(options.summary) : null;
  const totalLen = gameSessionJson.length + (summaryJson?.length ?? 0);
  if (totalLen > MAX_SERIALIZED_SESSION_CHARS) {
    return false;
  }

  const db = getFirebaseDb();
  const sessionRef = doc(db, "teachers", uid, "sessions", safeSessionId);
  const existing = await getDoc(sessionRef);

  const status: TeacherSessionStatus =
    options.status ?? (options.summary ? "finished" : "lobby");

  const baseFields = {
    deckId: safeDeckId,
    title: session.gameDeck.title.trim().slice(0, 180) || "Aula sem título",
    status,
    gameSessionJson,
    summaryJson,
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await updateDoc(sessionRef, baseFields);
  } else {
    await setDoc(sessionRef, {
      sessionId: safeSessionId,
      ...baseFields,
      createdAt: serverTimestamp(),
    });
  }
  return true;
}

export async function loadTeacherSession(
  uid: string,
  sessionId: string,
): Promise<{
  session: PublicGameSession;
  summary: GameSessionSummary | null;
} | null> {
  if (!isFirebaseClientConfigured() || !uid || !sessionId) {
    return null;
  }

  const safeSessionId = sessionId.trim().slice(0, 80);
  if (!safeSessionId) return null;

  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "teachers", uid, "sessions", safeSessionId));
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data() as {
    gameSessionJson?: string;
    summaryJson?: string | null;
  };
  if (!data.gameSessionJson) {
    return null;
  }

  try {
    const session = JSON.parse(data.gameSessionJson) as PublicGameSession;
    const summary = data.summaryJson
      ? (JSON.parse(data.summaryJson) as GameSessionSummary)
      : null;
    if (!session || typeof session !== "object" || !session.gameDeck) {
      return null;
    }
    return { session, summary };
  } catch {
    return null;
  }
}

function parseSessionEntry(
  id: string,
  raw: Record<string, unknown>,
): SavedTeacherSessionEntry | null {
  const data = raw as {
    deckId?: string;
    title?: string;
    status?: TeacherSessionStatus;
    gameSessionJson?: string;
    summaryJson?: string | null;
    updatedAt?: Timestamp;
    classGroup?: string;
    roomPin?: string;
    roomCreatedAtMs?: number;
  };
  if (!data.gameSessionJson) return null;
  try {
    const session = JSON.parse(data.gameSessionJson) as PublicGameSession;
    if (!session || typeof session !== "object" || !session.gameDeck) {
      return null;
    }
    const summary = data.summaryJson
      ? (JSON.parse(data.summaryJson) as GameSessionSummary)
      : null;
    return {
      sessionId: id,
      deckId: data.deckId ?? session.gameDeck.deckId,
      title: data.title ?? session.gameDeck.title,
      status: data.status ?? (summary ? "finished" : "lobby"),
      session,
      summary,
      updatedAtIso:
        data.updatedAt && typeof data.updatedAt.toDate === "function"
          ? data.updatedAt.toDate().toISOString()
          : (summary?.completedAt ?? session.createdAt),
      ...(data.classGroup ? { classGroup: data.classGroup } : {}),
      ...(data.roomPin && data.roomCreatedAtMs
        ? { room: { pin: data.roomPin, createdAtMs: data.roomCreatedAtMs } }
        : {}),
    };
  } catch {
    // Skip malformed legacy entries safely
    return null;
  }
}

export interface FinishedMatchesPage {
  items: SavedTeacherSessionEntry[];
  /** Pass back to read the next page; null when there is nothing left. */
  cursor: QueryDocumentSnapshot | null;
}

/**
 * Finished matches, newest first, ordered by `createdAt` (it never changes).
 * Reads one extra document to know whether there are more.
 */
export async function listFinishedMatches(
  uid: string,
  pageSize: number = DEFAULT_HISTORY_SESSIONS_LIMIT,
  cursor: QueryDocumentSnapshot | null = null,
): Promise<FinishedMatchesPage> {
  if (!isFirebaseClientConfigured() || !uid) {
    return { items: [], cursor: null };
  }
  const size = Math.max(1, Math.min(MAX_HISTORY_SESSIONS_LIMIT - 1, pageSize));
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, "teachers", uid, "sessions"),
      where("status", "==", "finished"),
      orderBy("createdAt", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(size + 1),
    ),
  );
  assertListReachedServer(snap);
  const docs = snap.docs.slice(0, size);
  const items = docs
    .map((item) => parseSessionEntry(item.id, item.data()))
    .filter((item): item is SavedTeacherSessionEntry => item !== null);
  return {
    items,
    cursor: snap.docs.length > size ? docs[docs.length - 1]! : null,
  };
}

export async function loadTeacherMatch(
  uid: string,
  matchId: string,
): Promise<SavedTeacherSessionEntry | null> {
  if (!isFirebaseClientConfigured() || !uid || !matchId) return null;
  const snap = await getDoc(
    doc(getFirebaseDb(), "teachers", uid, "sessions", matchId.slice(0, 80)),
  );
  return snap.exists() ? parseSessionEntry(snap.id, snap.data()) : null;
}

export type SaveMatchResult = { ok: true } | { ok: false; reason: "too_large" | "network" };

/** Creates the record of one finished match. Never overwrites an existing one. */
export async function createMatchRecord(
  uid: string,
  input: {
    matchId: string;
    session: PublicGameSession;
    summary: GameSessionSummary;
    classGroup?: string;
    room?: { pin: string; createdAtMs: number };
  },
  timeoutMs: number = SAVE_TIMEOUT_MS,
): Promise<SaveMatchResult> {
  const gameSessionJson = JSON.stringify(input.session);
  const summaryJson = JSON.stringify(input.summary);
  if (gameSessionJson.length + summaryJson.length > MAX_SERIALIZED_SESSION_CHARS) {
    return { ok: false, reason: "too_large" };
  }
  const classGroup = normalizeClassGroup(input.classGroup);

  const write = async (): Promise<SaveMatchResult> => {
    const ref = doc(getFirebaseDb(), "teachers", uid, "sessions", input.matchId);
    if ((await getDoc(ref)).exists()) return { ok: true };
    await setDoc(ref, {
      sessionId: input.matchId,
      deckId: input.session.gameDeck.deckId.trim().slice(0, 80),
      title: input.session.gameDeck.title.trim().slice(0, 180) || "Aula sem título",
      status: "finished",
      gameSessionJson,
      summaryJson,
      ...(classGroup ? { classGroup } : {}),
      ...(input.room
        ? { roomPin: input.room.pin, roomCreatedAtMs: input.room.createdAtMs }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      write(),
      new Promise<SaveMatchResult>((resolve) => {
        timer = setTimeout(() => resolve({ ok: false, reason: "network" }), timeoutMs);
      }),
    ]);
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

export async function updateMatchClassGroup(
  uid: string,
  matchId: string,
  value: string,
): Promise<string> {
  const classGroup = normalizeClassGroup(value);
  await updateDoc(doc(getFirebaseDb(), "teachers", uid, "sessions", matchId), {
    classGroup: classGroup || deleteField(),
    updatedAt: serverTimestamp(),
  });
  return classGroup;
}

/** Fails when offline; used before removing anything. */
export async function assertMatchReachable(uid: string, matchId: string): Promise<void> {
  await getDocFromServer(doc(getFirebaseDb(), "teachers", uid, "sessions", matchId));
}

export async function deleteTeacherMatch(uid: string, matchId: string): Promise<void> {
  await deleteDoc(doc(getFirebaseDb(), "teachers", uid, "sessions", matchId));
}

/** Class names used in the latest matches, for the suggestions in the lobby. */
export async function listRecentClassGroups(uid: string): Promise<string[]> {
  const { items } = await listFinishedMatches(uid, 49);
  return [...new Set(items.map((item) => item.classGroup ?? "").filter(Boolean))];
}

export async function publishPublicRoom(
  uid: string,
  input: {
    pin: string;
    realtimeWsUrl: string;
    deckTitle: string;
    ttlSeconds?: number;
  },
): Promise<void> {
  if (!isFirebaseClientConfigured() || !uid) {
    return;
  }
  if (!/^[0-9]{6}$/.test(input.pin)) {
    throw new Error("PIN inválido para sala pública.");
  }

  const ttlMs = Math.max(60, input.ttlSeconds ?? 4 * 60 * 60) * 1000;
  const db = getFirebaseDb();
  const roomRef = doc(db, "publicRooms", input.pin);

  await setDoc(roomRef, {
    pin: input.pin,
    ownerUid: uid,
    realtimeWsUrl: input.realtimeWsUrl.trim().slice(0, 500),
    deckTitle: input.deckTitle.trim().slice(0, 180) || "AulaPlay",
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + ttlMs),
  });
}

export async function lookupPublicRoom(pin: string): Promise<{
  exists: true;
  pin: string;
  realtimeWsUrl: string;
  deckTitle?: string;
} | null> {
  if (!isFirebaseClientConfigured() || !/^[0-9]{6}$/.test(pin)) {
    return null;
  }

  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "publicRooms", pin));
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data() as {
    pin?: string;
    realtimeWsUrl?: string;
    deckTitle?: string;
    expiresAt?: Timestamp;
  };

  if (
    data.expiresAt &&
    typeof data.expiresAt.toMillis === "function" &&
    data.expiresAt.toMillis() <= Date.now()
  ) {
    return null;
  }

  if (!data.realtimeWsUrl) {
    return null;
  }

  return {
    exists: true,
    pin: data.pin ?? pin,
    realtimeWsUrl: data.realtimeWsUrl,
    ...(data.deckTitle ? { deckTitle: data.deckTitle } : {}),
  };
}
