"use client";

import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from "firebase/firestore";
import type { GameDeck } from "@lousa-viva/contracts";
import { getFirebaseDb, isFirebaseClientConfigured } from "./firebase-client";

const MAX_SERIALIZED_DECK_CHARS = 145_000;
const MAX_RECENT_DECKS_LIMIT = 10;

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

export async function syncTeacherProfile(user: User): Promise<void> {
  if (!isFirebaseClientConfigured() || !user.uid) {
    return;
  }

  const db = getFirebaseDb();
  const teacherRef = doc(db, "teachers", user.uid);
  const existing = await getDoc(teacherRef);

  const profileFields = {
    email: (user.email ?? "").trim().slice(0, 320),
    displayName: normalizeDisplayName(user),
    photoURL: user.photoURL ? user.photoURL.trim().slice(0, 1000) : null,
    provider: resolveTeacherProvider(user),
    lastLoginAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await updateDoc(teacherRef, profileFields);
  } else {
    await setDoc(teacherRef, {
      uid: user.uid,
      ...profileFields,
      createdAt: serverTimestamp(),
    });
  }
}

export async function saveTeacherDeck(
  uid: string,
  deck: GameDeck,
  source: string,
): Promise<void> {
  if (!isFirebaseClientConfigured() || !uid || !deck.deckId) {
    return;
  }
  const safeDeckId = deck.deckId.trim().slice(0, 80);
  if (!safeDeckId) return;

  const gameDeckJson = JSON.stringify(deck);
  if (gameDeckJson.length > MAX_SERIALIZED_DECK_CHARS) {
    return;
  }

  const db = getFirebaseDb();
  const deckRef = doc(db, "teachers", uid, "decks", safeDeckId);
  const existing = await getDoc(deckRef);

  const baseFields = {
    title: deck.title.trim().slice(0, 180) || "Aula sem título",
    subject: deck.metadata.subject?.trim().slice(0, 80) || null,
    grade: deck.metadata.grade?.trim().slice(0, 80) || null,
    questionCount: Math.max(1, Math.min(50, deck.questions.length)),
    source: source.trim().slice(0, 40) || "manual_import",
    gameDeckJson,
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await updateDoc(deckRef, baseFields);
  } else {
    await setDoc(deckRef, {
      deckId: safeDeckId,
      ...baseFields,
      createdAt: serverTimestamp(),
    });
  }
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
  const items: SavedTeacherDeck[] = [];

  for (const docSnap of snap.docs) {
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
