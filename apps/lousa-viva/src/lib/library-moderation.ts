import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase-client";
import { retirePublication } from "./school-library";

const PAGE_SIZE = 50;

export const REPORT_REASONS = [
  "wrong",
  "inappropriate",
  "copyright",
  "personal_data",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface LibraryReport {
  reportId: string;
  schoolId: string;
  publicationId: string;
  title: string;
  reason: ReportReason;
}

/**
 * One open report per teacher and publication: sending again only changes the
 * reason. A transaction, so that being offline is an error and not a queue.
 */
export async function reportProblem(
  input: Omit<LibraryReport, "reportId"> & { uid: string },
  db: Firestore = getFirebaseDb(),
): Promise<void> {
  const { uid, ...report } = input;
  const reportId = `${report.schoolId}_${report.publicationId}_${uid}`;
  const cardRef = doc(db, "schools", report.schoolId, "publications", report.publicationId);
  await runTransaction(db, async (tx) => {
    const card = await tx.get(cardRef);
    if (!card.exists()) {
      throw new Error("publication not found");
    }
    tx.set(doc(db, "libraryReports", reportId), {
      ...report,
      // Always use the current title so re-reporting works after a rename.
      title: String(card.data()!.title),
      reportId,
      reporterUid: uid,
      updatedAt: serverTimestamp(),
    });
  });
}

/** Administrator only. Newest first. */
export async function listReports(
  cursor: QueryDocumentSnapshot | null = null,
  db: Firestore = getFirebaseDb(),
): Promise<{ items: LibraryReport[]; cursor: QueryDocumentSnapshot | null }> {
  const snap = await getDocs(
    query(
      collection(db, "libraryReports"),
      orderBy("updatedAt", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(PAGE_SIZE),
    ),
  );
  return {
    items: snap.docs.map((item) => item.data() as LibraryReport),
    cursor: snap.docs.length === PAGE_SIZE ? snap.docs[PAGE_SIZE - 1]! : null,
  };
}

export async function closeReport(
  reportId: string,
  db: Firestore = getFirebaseDb(),
): Promise<void> {
  await deleteDoc(doc(db, "libraryReports", reportId));
}

async function allDocs(
  db: Firestore,
  path: string[],
  field: string,
  value: string,
): Promise<QueryDocumentSnapshot[]> {
  const found: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  do {
    const snap: { docs: QueryDocumentSnapshot[] } = await getDocs(
      query(
        collection(db, path.join("/")),
        where(field, "==", value),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(PAGE_SIZE),
      ),
    );
    found.push(...snap.docs);
    cursor = snap.docs.length === PAGE_SIZE ? snap.docs[PAGE_SIZE - 1]! : null;
  } while (cursor);
  return found;
}

/** Retires the game and closes every report about it. */
export async function retireReported(
  schoolId: string,
  publicationId: string,
  db: Firestore = getFirebaseDb(),
): Promise<void> {
  await retirePublication(schoolId, publicationId, db);
  const reports = await allDocs(db, ["libraryReports"], "publicationId", publicationId);
  for (const report of reports) {
    if (report.data().schoolId === schoolId) await deleteDoc(report.ref);
  }
}

/**
 * Takes a teacher's name out of every library, before the account is deleted.
 * Throws, leaving the names as they were, if it cannot finish. The returned
 * function puts them back, for when the deletion itself fails.
 */
export async function removeAuthorName(
  authorUid: string,
  db: Firestore = getFirebaseDb(),
): Promise<() => Promise<void>> {
  const marker = doc(db, "removedAuthors", authorUid);
  const cleared: { ref: QueryDocumentSnapshot["ref"]; field: string }[] = [];

  const undo = async () => {
    const name = (await getDoc(doc(db, "teachers", authorUid))).data()?.displayName;
    await deleteDoc(marker);
    if (!name) return;
    const failures: unknown[] = [];
    for (const { ref, field } of cleared) {
      try {
        await updateDoc(ref, { [field]: name });
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) {
      throw new Error(`failed to restore ${failures.length} publication name(s)`);
    }
  };

  try {
    // First, so that nothing published meanwhile brings the name back.
    if (!(await getDoc(marker)).exists()) {
      await setDoc(marker, { uid: authorUid, removedAt: serverTimestamp() });
    }
    const schools = await getDocs(
      query(collection(db, "schools"), orderBy("nameKey"), limit(PAGE_SIZE)),
    );
    let page = schools.docs;
    while (page.length > 0) {
      for (const school of page) {
        const path = ["schools", school.id, "publications"];
        for (const [uidField, field] of [
          ["authorUid", "authorName"],
          ["originalAuthorUid", "originalAuthorName"],
        ] as const) {
          for (const item of await allDocs(db, path, uidField, authorUid)) {
            if (item.data()[field] === null) continue;
            await updateDoc(item.ref, { [field]: null });
            cleared.push({ ref: item.ref, field });
          }
        }
      }
      page =
        page.length === PAGE_SIZE
          ? (
              await getDocs(
                query(
                  collection(db, "schools"),
                  orderBy("nameKey"),
                  startAfter(page[PAGE_SIZE - 1]),
                  limit(PAGE_SIZE),
                ),
              )
            ).docs
          : [];
    }
  } catch (error) {
    await undo().catch(() => {});
    throw error;
  }
  return undo;
}
