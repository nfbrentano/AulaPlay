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
import { getFirebaseDb, isFirebaseClientConfigured } from "./firebase-client";
import {
  getPublishIssues,
  serializeDeckForLibrary,
  type PublishIssue,
} from "./library-publication";
import {
  MAX_MONTHLY_AI_LIMIT_USES,
  normalizeAiRasterModel,
  sortSchools,
  type SchoolRecord,
} from "./schools-firestore";

const PAGE_SIZE = 50;
export const ACTIVE_SCHOOL_CHANGED_EVENT = "aulaplay:active-school-changed";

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

export interface TeacherSchoolsContext {
  authorName: string;
  schools: SchoolRecord[];
  hasLinkedSchools: boolean;
}

/** Loads active schools linked to the teacher regardless of library flag. */
export async function loadTeacherSchoolsContext(
  uid: string,
  db?: Firestore,
): Promise<TeacherSchoolsContext> {
  if (!uid || (!db && !isFirebaseClientConfigured())) {
    return { authorName: "", schools: [], hasLinkedSchools: false };
  }
  const firestore = db ?? getFirebaseDb();
  const profile = (await getDoc(doc(firestore, "teachers", uid))).data();
  const ids: string[] = Array.isArray(profile?.schoolIds)
    ? profile.schoolIds.filter((id): id is string => typeof id === "string")
    : [];
  const snaps = await Promise.all(
    ids.map((id) => getDoc(doc(firestore, "schools", id))),
  );
  const schools = snaps.flatMap((snap) => {
    const data = snap.data();
    if (data?.active !== true) return [];
    const rawLimit = data.monthlyAiImageLimit;
    const monthlyAiImageLimit =
      typeof rawLimit === "number" &&
      Number.isInteger(rawLimit) &&
      rawLimit >= 1 &&
      rawLimit <= MAX_MONTHLY_AI_LIMIT_USES
        ? rawLimit
        : null;
    return [
      {
        schoolId: snap.id,
        name: String(data.name),
        active: true,
        allowAiRasterImages: data.allowAiRasterImages === true,
        monthlyAiImageLimit,
        aiRasterModel: normalizeAiRasterModel(data.aiRasterModel),
      },
    ];
  });
  return {
    authorName: String(profile?.displayName ?? "").trim(),
    schools: sortSchools(schools),
    hasLinkedSchools: ids.length > 0,
  };
}

export async function loadLibraryContext(
  uid: string,
  db?: Firestore,
): Promise<LibraryContext> {
  const ctx = await loadTeacherSchoolsContext(uid, db);
  return {
    authorName: ctx.authorName,
    schools: ctx.schools,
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

/** True when the account was removed and the libraries no longer show its name. */
export async function isAuthorRemoved(
  uid: string,
  db: Firestore = getFirebaseDb(),
): Promise<boolean> {
  return (await getDoc(doc(db, "removedAuthors", uid))).exists();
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
  useCount: number;
  likeCount: number;
  /** Tells one publishing of the game from a later one. */
  publishedAt: Timestamp;
}

export type LibrarySort = "recent" | "used" | "liked";

const SORT_FIELDS: Record<LibrarySort, string> = {
  recent: "publishedAt",
  used: "useCount",
  liked: "likeCount",
};

export interface LibraryPage {
  items: PublicationCard[];
  /** Pass back to get the next page; null when there is no more. */
  cursor: QueryDocumentSnapshot | null;
}

/** Highest first in the chosen order. Asks the server, so being offline is an error and not an empty library. */
export async function listPublications(
  schoolId: string,
  cursor: QueryDocumentSnapshot | null = null,
  {
    sort = "recent",
    size = LIBRARY_PAGE_SIZE,
  }: { sort?: LibrarySort; size?: number } = {},
  db: Firestore = getFirebaseDb(),
): Promise<LibraryPage> {
  const snap = await getDocsFromServer(
    query(
      collection(db, "schools", schoolId, "publications"),
      orderBy(SORT_FIELDS[sort], "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(size),
    ),
  );
  return {
    items: snap.docs.map((item) => item.data() as PublicationCard),
    cursor: snap.docs.length === size ? snap.docs[snap.docs.length - 1]! : null,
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
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent(ACTIVE_SCHOOL_CHANGED_EVENT, {
          detail: { uid, schoolId },
        }),
      );
    }
  } catch {
    // Same as above.
  }
}

/**
 * The library game as a new deck of this teacher: new ids, so that nothing of
 * theirs is overwritten, and the credit for whoever made it.
 */
export function buildDeckFromLibrary(
  deck: GameDeck,
  card: PublicationCard,
): GameDeck {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return {
    ...deck,
    deckId: `deck_${suffix}`,
    lessonId: `lsn_${suffix}`,
    contentHash: `lib_${suffix}`,
    originalAuthor: card.originalAuthorUid
      ? { uid: card.originalAuthorUid, name: card.originalAuthorName }
      : { uid: card.authorUid, name: card.authorName },
  };
}

/**
 * The rules check the new total against the stored one, so a write that lost a
 * race is refused instead of retried by Firestore. Read again and try again.
 */
async function retryIfRefused<T>(write: () => Promise<T>, attempts = 4): Promise<T> {
  try {
    return await write();
  } catch (error) {
    const refused = (error as { code?: string }).code === "permission-denied";
    if (!refused || attempts <= 1) throw error;
    return retryIfRefused(write, attempts - 1);
  }
}

/**
 * Counts this teacher as one use of the publication, once. The author does not
 * count. Returns true when the total went up.
 */
export async function recordUse(
  schoolId: string,
  publicationId: string,
  uid: string,
  db: Firestore = getFirebaseDb(),
): Promise<boolean> {
  const cardRef = doc(db, "schools", schoolId, "publications", publicationId);
  const useRef = doc(cardRef, "uses", uid);
  return retryIfRefused(() => runTransaction(db, async (tx) => {
    const card = (await tx.get(cardRef)).data();
    if (!card || card.authorUid === uid) return false;
    const use = (await tx.get(useRef)).data();
    // A game retired and published again starts over.
    if (use && (use.publishedAt as Timestamp).isEqual(card.publishedAt)) {
      return false;
    }
    tx.set(useRef, { publishedAt: card.publishedAt });
    tx.update(cardRef, { useCount: card.useCount + 1 });
    return true;
  }));
}

const likeRef = (db: Firestore, schoolId: string, publicationId: string, uid: string) =>
  doc(db, "schools", schoolId, "publications", publicationId, "likes", uid);

export async function hasLiked(
  schoolId: string,
  card: Pick<PublicationCard, "publicationId" | "publishedAt">,
  uid: string,
  db: Firestore = getFirebaseDb(),
): Promise<boolean> {
  const like = await getDoc(likeRef(db, schoolId, card.publicationId, uid));
  return like.data()?.publishedAt.isEqual(card.publishedAt) ?? false;
}

/**
 * Likes or unlikes. Asking for the state it already has changes nothing, so two
 * devices cannot count twice. Returns the total after the change.
 */
export async function setLiked(
  schoolId: string,
  publicationId: string,
  uid: string,
  liked: boolean,
  db: Firestore = getFirebaseDb(),
): Promise<number> {
  const cardRef = doc(db, "schools", schoolId, "publications", publicationId);
  const mark = likeRef(db, schoolId, publicationId, uid);
  return retryIfRefused(() => runTransaction(db, async (tx) => {
    const card = (await tx.get(cardRef)).data()!;
    const like = (await tx.get(mark)).data();
    const current = like?.publishedAt.isEqual(card.publishedAt) ?? false;
    if (current === liked) return card.likeCount as number;
    if (liked) tx.set(mark, { publishedAt: card.publishedAt });
    else tx.delete(mark);
    const likeCount = card.likeCount + (liked ? 1 : -1);
    tx.update(cardRef, { likeCount });
    return likeCount;
  }));
}
