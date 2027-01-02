"use client";

import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import {
  DEFAULT_GEMINI_IMAGE_MODEL,
  GEMINI_IMAGE_MODEL_OPTIONS,
  type GeminiImageModelId,
} from "./ai-providers";
import {
  assertListReachedServer,
  getFirebaseDb,
} from "./firebase-client";

export const MAX_SCHOOLS_PER_TEACHER = 10;
export const MAX_SCHOOL_NAME_CHARS = 120;
const PAGE_SIZE = 50;

export interface SchoolRecord {
  schoolId: string;
  name: string;
  active: boolean;
  monthlyAiLimitUses?: number | null;
  enforceMonthlyAiHardLimit?: boolean;
  allowAiRasterImages?: boolean;
  monthlyAiImageLimit?: number | null;
  aiRasterModel?: GeminiImageModelId;
}

export const MAX_MONTHLY_AI_LIMIT_USES = 1_000_000;

export function normalizeAiRasterModel(raw: unknown): GeminiImageModelId {
  return GEMINI_IMAGE_MODEL_OPTIONS.some((opt) => opt.value === raw)
    ? (raw as GeminiImageModelId)
    : DEFAULT_GEMINI_IMAGE_MODEL;
}

export type SchoolNameErrorReason = "empty_name" | "duplicate_name";

export class SchoolNameError extends Error {
  constructor(readonly reason: SchoolNameErrorReason) {
    super(reason);
    this.name = "SchoolNameError";
  }
}

export function cleanSchoolName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_SCHOOL_NAME_CHARS).trim();
}

/** Lowercase, accent-free text used to compare names and to search. */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function sortSchools(schools: readonly SchoolRecord[]): SchoolRecord[] {
  return [...schools].sort((a, b) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true }),
  );
}

export async function listSchoolsForAdmin(): Promise<SchoolRecord[]> {
  const schools: SchoolRecord[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  do {
    const snap: QuerySnapshot = await getDocs(
      query(
        collection(getFirebaseDb(), "schools"),
        orderBy("nameKey"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(PAGE_SIZE),
      ),
    );
    assertListReachedServer(snap);
    for (const item of snap.docs) {
      const data = item.data() as {
        name?: string;
        active?: boolean;
        monthlyAiLimitUses?: unknown;
        enforceMonthlyAiHardLimit?: unknown;
        allowAiRasterImages?: unknown;
        monthlyAiImageLimit?: unknown;
        aiRasterModel?: unknown;
      };
      const rawLimit = data.monthlyAiLimitUses;
      const monthlyAiLimitUses =
        typeof rawLimit === "number" &&
        Number.isInteger(rawLimit) &&
        rawLimit >= 1 &&
        rawLimit <= MAX_MONTHLY_AI_LIMIT_USES
          ? rawLimit
          : null;
      const rawImageLimit = data.monthlyAiImageLimit;
      const monthlyAiImageLimit =
        typeof rawImageLimit === "number" &&
        Number.isInteger(rawImageLimit) &&
        rawImageLimit >= 1 &&
        rawImageLimit <= MAX_MONTHLY_AI_LIMIT_USES
          ? rawImageLimit
          : null;
      schools.push({
        schoolId: item.id,
        name: data.name ?? item.id,
        active: data.active !== false,
        monthlyAiLimitUses,
        enforceMonthlyAiHardLimit: data.enforceMonthlyAiHardLimit === true,
        allowAiRasterImages: data.allowAiRasterImages === true,
        monthlyAiImageLimit,
        aiRasterModel: normalizeAiRasterModel(data.aiRasterModel),
      });
    }
    cursor =
      snap.docs.length === PAGE_SIZE ? snap.docs[PAGE_SIZE - 1]! : null;
  } while (cursor);
  return sortSchools(schools);
}

// ponytail: check-then-write, so two admins saving the same name in the same
// instant could both succeed; harmless, either one can be renamed.
async function resolveAvailableName(
  rawName: string,
  ownSchoolId?: string,
): Promise<{ name: string; nameKey: string }> {
  const name = cleanSchoolName(rawName);
  const nameKey = normalizeForSearch(name);
  if (!nameKey) throw new SchoolNameError("empty_name");
  const snap = await getDocs(
    query(
      collection(getFirebaseDb(), "schools"),
      where("nameKey", "==", nameKey),
      limit(2),
    ),
  );
  if (snap.docs.some((item) => item.id !== ownSchoolId)) {
    throw new SchoolNameError("duplicate_name");
  }
  return { name, nameKey };
}

export async function createSchool(
  adminUid: string,
  rawName: string,
): Promise<SchoolRecord> {
  const { name, nameKey } = await resolveAvailableName(rawName);
  const ref = doc(collection(getFirebaseDb(), "schools"));
  await setDoc(ref, {
    schoolId: ref.id,
    name,
    nameKey,
    active: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { schoolId: ref.id, name, active: true };
}

/** Returns the name as saved. */
export async function renameSchool(
  schoolId: string,
  rawName: string,
): Promise<string> {
  const { name, nameKey } = await resolveAvailableName(rawName, schoolId);
  await updateDoc(doc(getFirebaseDb(), "schools", schoolId), {
    name,
    nameKey,
    updatedAt: serverTimestamp(),
  });
  return name;
}

export async function setSchoolActive(
  schoolId: string,
  active: boolean,
): Promise<void> {
  await updateDoc(doc(getFirebaseDb(), "schools", schoolId), {
    active,
    updatedAt: serverTimestamp(),
  });
}

export function normalizeMonthlyAiLimitUses(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1 || num > MAX_MONTHLY_AI_LIMIT_USES) {
    throw new Error("Informe um limite mensal inteiro positivo.");
  }
  return num;
}

export async function setSchoolMonthlyAiLimit(
  schoolId: string,
  monthlyAiLimitUses: number | null,
): Promise<number | null> {
  const normalized = normalizeMonthlyAiLimitUses(monthlyAiLimitUses);
  await updateDoc(doc(getFirebaseDb(), "schools", schoolId), {
    monthlyAiLimitUses: normalized,
    updatedAt: serverTimestamp(),
  });
  return normalized;
}

export interface SchoolAiImageSettings {
  allowAiRasterImages: boolean;
  monthlyAiImageLimit: number | null;
  aiRasterModel: GeminiImageModelId;
}

export async function setSchoolAiSettings(
  schoolId: string,
  settings: {
    monthlyAiLimitUses: number | null;
    enforceMonthlyAiHardLimit?: boolean;
    allowAiRasterImages: boolean;
    monthlyAiImageLimit: number | null;
    aiRasterModel: GeminiImageModelId;
  },
): Promise<{
  monthlyAiLimitUses: number | null;
  enforceMonthlyAiHardLimit: boolean;
  allowAiRasterImages: boolean;
  monthlyAiImageLimit: number | null;
  aiRasterModel: GeminiImageModelId;
}> {
  const monthlyAiLimitUses = normalizeMonthlyAiLimitUses(
    settings.monthlyAiLimitUses,
  );
  const enforceMonthlyAiHardLimit = Boolean(settings.enforceMonthlyAiHardLimit);
  const monthlyAiImageLimit = normalizeMonthlyAiLimitUses(
    settings.monthlyAiImageLimit,
  );
  const aiRasterModel = normalizeAiRasterModel(settings.aiRasterModel);
  const allowAiRasterImages = Boolean(settings.allowAiRasterImages);

  await updateDoc(doc(getFirebaseDb(), "schools", schoolId), {
    monthlyAiLimitUses,
    enforceMonthlyAiHardLimit,
    allowAiRasterImages,
    monthlyAiImageLimit,
    aiRasterModel,
    updatedAt: serverTimestamp(),
  });
  return {
    monthlyAiLimitUses,
    enforceMonthlyAiHardLimit,
    allowAiRasterImages,
    monthlyAiImageLimit,
    aiRasterModel,
  };
}

/** Changes one link only, so two admins editing the same teacher do not undo each other. */
export async function setTeacherSchoolLink(
  teacherUid: string,
  schoolId: string,
  linked: boolean,
): Promise<void> {
  await updateDoc(doc(getFirebaseDb(), "teachers", teacherUid), {
    schoolIds: linked ? arrayUnion(schoolId) : arrayRemove(schoolId),
  });
}
