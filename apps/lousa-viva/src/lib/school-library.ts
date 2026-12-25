import type { GameDeck } from "@lousa-viva/contracts/schemas";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase-client";
import {
  getPublishIssues,
  serializeDeckForLibrary,
  type PublishIssue,
} from "./library-publication";
import { sortSchools, type SchoolRecord } from "./schools-firestore";

const PAGE_SIZE = 50;

/** Off until the library screen exists, so nobody publishes into a void. */
export function isLibraryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_LIBRARY_ENABLED === "true";
}

export interface LibraryContext {
  authorName: string;
  /** Active schools the teacher is linked to. */
  schools: SchoolRecord[];
}

export interface MyPublication {
  schoolId: string;
  publicationId: string;
  sourceDeckId: string;
  /** When the deck that was published had last been saved. */
  sourceUpdatedAtMs: number;
}

export class DeckNotPublishableError extends Error {
  constructor(readonly issues: PublishIssue[]) {
    super("deck not publishable");
    this.name = "DeckNotPublishableError";
  }
}

export const publicationIdFor = (authorUid: string, deckId: string) =>
  `${authorUid}_${deckId}`;

export async function loadLibraryContext(
  uid: string,
  db: Firestore = getFirebaseDb(),
): Promise<LibraryContext> {
  const profile = (await getDoc(doc(db, "teachers", uid))).data();
  const ids: string[] = profile?.schoolIds ?? [];
  const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, "schools", id))));
  const schools = snaps.flatMap((snap) =>
    snap.data()?.active === true
      ? [{ schoolId: snap.id, name: String(snap.data()!.name), active: true }]
      : [],
  );
  return {
    authorName: String(profile?.displayName ?? "").trim(),
    schools: sortSchools(schools),
  };
}

export async function listMyPublications(
  uid: string,
  schoolIds: readonly string[],
  db: Firestore = getFirebaseDb(),
): Promise<MyPublication[]> {
  const perSchool = await Promise.all(
    schoolIds.map(async (schoolId) => {
      const found: MyPublication[] = [];
      let cursor: QueryDocumentSnapshot | null = null;
      do {
        const snap: { docs: QueryDocumentSnapshot[] } = await getDocs(
          query(
            collection(db, "schools", schoolId, "publications"),
            where("authorUid", "==", uid),
            ...(cursor ? [startAfter(cursor)] : []),
            limit(PAGE_SIZE),
          ),
        );
        for (const item of snap.docs) {
          const data = item.data();
          found.push({
            schoolId,
            publicationId: item.id,
            sourceDeckId: data.sourceDeckId,
            sourceUpdatedAtMs: (data.sourceUpdatedAt as Timestamp).toMillis(),
          });
        }
        cursor = snap.docs.length === PAGE_SIZE ? snap.docs[PAGE_SIZE - 1]! : null;
      } while (cursor);
      return found;
    }),
  );
  return perSchool.flat();
}

export interface PublishInput {
  uid: string;
  authorName: string;
  deck: GameDeck;
  deckId: string;
  deckUpdatedAtIso: string;
  schoolIds: readonly string[];
}

export interface PublishResult {
  published: string[];
  failed: string[];
}

/**
 * Publishes the deck, or updates what is already there. Each school is all or
 * nothing on its own. A transaction, not a batch: a batch made offline stays
 * queued and would publish later, after the teacher was told it failed.
 */
export async function publishDeck(
  input: PublishInput,
  db: Firestore = getFirebaseDb(),
): Promise<PublishResult> {
  const { uid, deck, deckId } = input;
  const issues = getPublishIssues(deck);
  if (issues.length > 0) throw new DeckNotPublishableError(issues);

  const original =
    deck.originalAuthor && deck.originalAuthor.uid !== uid
      ? deck.originalAuthor
      : null;
  const publicationId = publicationIdFor(uid, deckId);
  const result: PublishResult = { published: [], failed: [] };

  // One after the other: each school has its own limit of rule reads.
  for (const schoolId of input.schoolIds) {
    const cardRef = doc(db, "schools", schoolId, "publications", publicationId);
    try {
      await runTransaction(db, async (tx) => {
        const existing = await tx.get(cardRef);
        const removed = original
          ? (await tx.get(doc(db, "removedAuthors", original.uid))).exists()
          : false;
        const card = {
          authorName: input.authorName,
          originalAuthorUid: original?.uid ?? null,
          originalAuthorName: original && !removed ? original.name : null,
          title: deck.title.trim().slice(0, 180),
          subject: deck.metadata.subject?.trim().slice(0, 80) || null,
          grade: deck.metadata.grade?.trim().slice(0, 80) || null,
          bnccCodes: deck.metadata.bnccCodes.slice(0, 50),
          questionCount: deck.questions.length,
          sourceUpdatedAt: Timestamp.fromDate(new Date(input.deckUpdatedAtIso)),
          updatedAt: serverTimestamp(),
        };
        if (existing.exists()) {
          tx.update(cardRef, card);
        } else {
          tx.set(cardRef, {
            ...card,
            publicationId,
            authorUid: uid,
            sourceDeckId: deckId,
            likeCount: 0,
            useCount: 0,
            publishedAt: serverTimestamp(),
          });
        }
        tx.set(doc(cardRef, "content", "deck"), {
          gameDeckJson: serializeDeckForLibrary(deck),
          updatedAt: serverTimestamp(),
        });
      });
      result.published.push(schoolId);
    } catch {
      result.failed.push(schoolId);
    }
  }
  return result;
}

export async function retirePublication(
  schoolId: string,
  publicationId: string,
  db: Firestore = getFirebaseDb(),
): Promise<void> {
  const cardRef = doc(db, "schools", schoolId, "publications", publicationId);
  await runTransaction(db, async (tx) => {
    if (!(await tx.get(cardRef)).exists()) return;
    tx.delete(cardRef);
    tx.delete(doc(cardRef, "content", "deck"));
  });
}

export const LIBRARY_PAGE_SIZE = 20;

/** What a library card shows; the questions are loaded only for the preview. */
export interface PublicationCard {
  publicationId: string;
  authorUid: string;
  /** null = the account was removed. */
  authorName: string | null;
  originalAuthorUid: string | null;
  originalAuthorName: string | null;
  title: string;
  subject: string | null;
  grade: string | null;
  bnccCodes: string[];
  questionCount: number;
}

export interface LibraryPage {
  items: PublicationCard[];
  /** Pass back to get the next page; null when there is no more. */
  cursor: QueryDocumentSnapshot | null;
}

/** Newest first. Asks the server, so being offline is an error and not an empty library. */
export async function listPublications(
  schoolId: string,
  cursor: QueryDocumentSnapshot | null = null,
  db: Firestore = getFirebaseDb(),
): Promise<LibraryPage> {
  const snap = await getDocsFromServer(
    query(
      collection(db, "schools", schoolId, "publications"),
      orderBy("publishedAt", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(LIBRARY_PAGE_SIZE),
    ),
  );
  return {
    items: snap.docs.map((item) => item.data() as PublicationCard),
    cursor:
      snap.docs.length === LIBRARY_PAGE_SIZE ? snap.docs[snap.docs.length - 1]! : null,
  };
}

export async function loadPublicationDeck(
  schoolId: string,
  publicationId: string,
  db: Firestore = getFirebaseDb(),
): Promise<GameDeck> {
  const snap = await getDoc(
    doc(db, "schools", schoolId, "publications", publicationId, "content", "deck"),
  );
  return JSON.parse(snap.data()!.gameDeckJson) as GameDeck;
}

const lastSchoolKey = (uid: string) => `aulaplay.library.school.${uid}`;

/** The school chosen last on this device, if it is still one of the teacher's. */
export function pickSchool(
  uid: string,
  schools: readonly SchoolRecord[],
  storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage,
): string | null {
  let saved: string | null = null;
  try {
    saved = storage?.getItem(lastSchoolKey(uid)) ?? null;
  } catch {
    // Blocked storage: the choice just is not remembered.
  }
  return schools.find((s) => s.schoolId === saved)?.schoolId ?? schools[0]?.schoolId ?? null;
}

export function rememberSchool(uid: string, schoolId: string): void {
  try {
    globalThis.localStorage?.setItem(lastSchoolKey(uid), schoolId);
  } catch {
    // Same as above.
  }
}
