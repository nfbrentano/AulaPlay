"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Timestamp,
} from "firebase/firestore";
import type { AiProviderId } from "./ai-providers";
import {
  assertListReachedServer,
  getFirebaseDb,
  isFirebaseClientConfigured,
} from "./firebase-client";
import type { SchoolRecord } from "./schools-firestore";

export type AiUsageType =
  | "import_text"
  | "import_file"
  | "import_images"
  | "regenerate"
  | "reinforcement"
  | "translate"
  | "fact_search"
  | "shorten_anagram";

export type AiUsageScopeType = "school" | "teacher" | "all_teachers";

export interface AiUsageRecordInput {
  usageId: string;
  month: string;
  schoolId: string | null;
  scopeType: AiUsageScopeType;
  teacherUid: string;
  keyId: string;
  provider: AiProviderId;
  model: string;
  usageType: AiUsageType;
  inputTokens: number;
  outputTokens: number;
}

export interface AiUsageRecord extends AiUsageRecordInput {
  uses: number;
  createdAtIso: string;
}

const USAGE_PAGE_SIZE = 50;
const MAX_PENDING_USAGE_ITEMS = 100;
const pendingKey = (uid: string) => `aulaplay:pending-ai-usage:${uid}`;

export function getCurrentUsageMonth(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function buildAiUsageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `use_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  }
  return `use_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readPendingQueue(
  teacherUid: string,
  storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage,
): AiUsageRecordInput[] {
  if (!teacherUid) return [];
  try {
    const raw = storage?.getItem(pendingKey(teacherUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is AiUsageRecordInput =>
            Boolean(item && typeof item === "object" && typeof (item as { usageId?: unknown }).usageId === "string"),
        )
      : [];
  } catch {
    return [];
  }
}

function writePendingQueue(
  teacherUid: string,
  items: readonly AiUsageRecordInput[],
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined = globalThis.localStorage,
): void {
  if (!teacherUid) return;
  try {
    if (items.length === 0) {
      storage?.removeItem(pendingKey(teacherUid));
    } else {
      storage?.setItem(
        pendingKey(teacherUid),
        JSON.stringify(items.slice(-MAX_PENDING_USAGE_ITEMS)),
      );
    }
  } catch {
    // Ignore storage quota or blocked storage errors.
  }
}

function enqueuePendingUsage(
  item: AiUsageRecordInput,
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): void {
  const current = readPendingQueue(item.teacherUid, storage);
  if (current.some((existing) => existing.usageId === item.usageId)) return;
  writePendingQueue(item.teacherUid, [...current, item], storage);
}

function removePendingUsage(
  teacherUid: string,
  usageId: string,
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): void {
  const current = readPendingQueue(teacherUid, storage);
  const next = current.filter((item) => item.usageId !== usageId);
  if (next.length !== current.length) {
    writePendingQueue(teacherUid, next, storage);
  }
}

function normalizeUsageInput(input: AiUsageRecordInput): AiUsageRecordInput {
  return {
    usageId: input.usageId.trim().slice(0, 80),
    month: input.month,
    schoolId: input.scopeType === "school" ? input.schoolId?.trim() || null : null,
    scopeType: input.scopeType,
    teacherUid: input.teacherUid.trim().slice(0, 128),
    keyId: input.keyId.trim().slice(0, 80) || "unknown_key",
    provider: input.provider === "nvidia_nim" ? "nvidia_nim" : "gemini",
    model: input.model.trim().slice(0, 80) || "unknown_model",
    usageType: input.usageType,
    inputTokens: Math.max(0, Math.min(10_000_000, Math.round(input.inputTokens))),
    outputTokens: Math.max(0, Math.min(10_000_000, Math.round(input.outputTokens))),
  };
}

async function tryWriteSingleUsage(
  rawInput: AiUsageRecordInput,
  db: Firestore,
): Promise<boolean> {
  const input = normalizeUsageInput(rawInput);
  const ref = doc(db, "aiUsage", input.usageId);
  try {
    await setDoc(ref, {
      ...input,
      uses: 1,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    const code = String((err as { code?: unknown } | null)?.code ?? "");
    // On an immutable ledger, retrying an already-created doc hits update=false (permission-denied) or already-exists.
    if (
      code === "already-exists" ||
      code === "firestore/already-exists" ||
      code === "permission-denied" ||
      code === "firestore/permission-denied"
    ) {
      try {
        const existing = await getDoc(ref);
        if (existing.exists()) {
          return true;
        }
      } catch {
        // Keep in queue if we cannot verify existence due to network drop.
      }
    }
    return false;
  }
}

/**
 * Records one logical AI usage event idempotently. Never throws or blocks AI generation;
 * failed writes remain queued in localStorage and are retried automatically later.
 */
export async function recordAiUsageWithRetry(
  input: AiUsageRecordInput,
  deps: {
    db?: Firestore;
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  } = {},
): Promise<boolean> {
  if (!input.teacherUid || !input.usageId) return false;
  const normalized = normalizeUsageInput(input);
  enqueuePendingUsage(normalized, deps.storage);

  if (!deps.db && !isFirebaseClientConfigured()) {
    return false;
  }

  const db = deps.db ?? getFirebaseDb();
  const ok = await tryWriteSingleUsage(normalized, db);
  if (ok) {
    removePendingUsage(normalized.teacherUid, normalized.usageId, deps.storage);
  }
  return ok;
}

export async function flushPendingAiUsage(
  teacherUid: string,
  deps: {
    db?: Firestore;
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  } = {},
): Promise<number> {
  if (!teacherUid) return 0;
  if (!deps.db && !isFirebaseClientConfigured()) return 0;
  const queue = readPendingQueue(teacherUid, deps.storage);
  if (queue.length === 0) return 0;

  const db = deps.db ?? getFirebaseDb();
  let flushed = 0;
  for (const item of queue) {
    const ok = await tryWriteSingleUsage(item, db);
    if (ok) {
      removePendingUsage(teacherUid, item.usageId, deps.storage);
      flushed += 1;
    }
  }
  return flushed;
}

export async function listMonthlyAiUsageForAdmin(
  month: string,
  db: Firestore = getFirebaseDb(),
): Promise<AiUsageRecord[]> {
  if (!isFirebaseClientConfigured() && db === undefined) return [];
  const records: AiUsageRecord[] = [];
  let cursor: QueryDocumentSnapshot | null = null;

  do {
    const snap: QuerySnapshot = await getDocs(
      query(
        collection(db, "aiUsage"),
        where("month", "==", month),
        orderBy("createdAt", "desc"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(USAGE_PAGE_SIZE),
      ),
    );
    assertListReachedServer(snap);
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Partial<AiUsageRecordInput> & {
        uses?: number;
        createdAt?: Timestamp;
      };
      records.push({
        usageId: data.usageId ?? docSnap.id,
        month: data.month ?? month,
        schoolId: data.schoolId ?? null,
        scopeType: data.scopeType ?? "all_teachers",
        teacherUid: data.teacherUid ?? "",
        keyId: data.keyId ?? "",
        provider: data.provider === "nvidia_nim" ? "nvidia_nim" : "gemini",
        model: data.model ?? "",
        usageType: data.usageType ?? "import_text",
        uses: typeof data.uses === "number" ? data.uses : 1,
        inputTokens: typeof data.inputTokens === "number" ? data.inputTokens : 0,
        outputTokens: typeof data.outputTokens === "number" ? data.outputTokens : 0,
        createdAtIso:
          data.createdAt && typeof data.createdAt.toDate === "function"
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      });
    }
    cursor =
      snap.docs.length === USAGE_PAGE_SIZE
        ? snap.docs[USAGE_PAGE_SIZE - 1]!
        : null;
  } while (cursor);

  return records;
}

export interface UsageBreakdownRow {
  uses: number;
  inputTokens: number;
  outputTokens: number;
}

export interface TeacherUsageBreakdown extends UsageBreakdownRow {
  teacherUid: string;
  teacherName: string;
  teacherEmail: string;
  scopeType?: Exclude<AiUsageScopeType, "school">;
}

export interface UsageTypeBreakdown extends UsageBreakdownRow {
  usageType: AiUsageType;
}

export type SchoolLimitAlertLevel = "none" | "warning_80" | "limit_100";

export interface SchoolUsageSummary extends UsageBreakdownRow {
  schoolId: string;
  schoolName: string;
  active: boolean;
  monthlyAiLimitUses: number | null;
  percentOfLimit: number | null;
  alertLevel: SchoolLimitAlertLevel;
  byTeacher: TeacherUsageBreakdown[];
  byUsageType: UsageTypeBreakdown[];
}

export interface OutsideSchoolsUsageSummary extends UsageBreakdownRow {
  byTeacher: TeacherUsageBreakdown[];
  byUsageType: UsageTypeBreakdown[];
}

export interface MonthlyAiUsageSummary {
  month: string;
  schools: SchoolUsageSummary[];
  outsideSchools: OutsideSchoolsUsageSummary;
  totals: UsageBreakdownRow & { totalTokens: number };
  alerts: SchoolUsageSummary[];
}

export interface TeacherIdentityHint {
  uid: string;
  displayName: string;
  email: string;
}

export function resolveSchoolAlertLevel(
  uses: number,
  monthlyAiLimitUses: number | null | undefined,
): { percentOfLimit: number | null; alertLevel: SchoolLimitAlertLevel } {
  if (!monthlyAiLimitUses || monthlyAiLimitUses <= 0) {
    return { percentOfLimit: null, alertLevel: "none" };
  }
  const pct = Math.round((uses / monthlyAiLimitUses) * 100);
  if (uses >= monthlyAiLimitUses) {
    return { percentOfLimit: pct, alertLevel: "limit_100" };
  }
  if (uses >= monthlyAiLimitUses * 0.8) {
    return { percentOfLimit: pct, alertLevel: "warning_80" };
  }
  return { percentOfLimit: pct, alertLevel: "none" };
}

export function aggregateMonthlyAiUsage(
  month: string,
  records: readonly AiUsageRecord[],
  schools: readonly SchoolRecord[],
  teachers: readonly TeacherIdentityHint[],
): MonthlyAiUsageSummary {
  const teacherByUid = new Map(teachers.map((t) => [t.uid, t]));
  const schoolById = new Map(schools.map((s) => [s.schoolId, s]));

  interface BucketState {
    uses: number;
    inputTokens: number;
    outputTokens: number;
    teacherMap: Map<string, TeacherUsageBreakdown>;
    typeMap: Map<AiUsageType, UsageTypeBreakdown>;
  }

  const createBucket = (): BucketState => ({
    uses: 0,
    inputTokens: 0,
    outputTokens: 0,
    teacherMap: new Map(),
    typeMap: new Map(),
  });

  const schoolBuckets = new Map<string, BucketState>();
  for (const s of schools) {
    schoolBuckets.set(s.schoolId, createBucket());
  }
  const outsideBucket = createBucket();

  const addRecordToBucket = (
    bucket: BucketState,
    rec: AiUsageRecord,
    includeScopeTypeOnTeacher: boolean,
  ) => {
    bucket.uses += rec.uses;
    bucket.inputTokens += rec.inputTokens;
    bucket.outputTokens += rec.outputTokens;

    const hint = teacherByUid.get(rec.teacherUid);
    const teacherKey = includeScopeTypeOnTeacher
      ? `${rec.teacherUid}::${rec.scopeType}`
      : rec.teacherUid;
    const prevTeacher = bucket.teacherMap.get(teacherKey);
    if (prevTeacher) {
      prevTeacher.uses += rec.uses;
      prevTeacher.inputTokens += rec.inputTokens;
      prevTeacher.outputTokens += rec.outputTokens;
    } else {
      bucket.teacherMap.set(teacherKey, {
        teacherUid: rec.teacherUid,
        teacherName: hint?.displayName || rec.teacherUid,
        teacherEmail: hint?.email || "",
        ...(includeScopeTypeOnTeacher && rec.scopeType !== "school"
          ? { scopeType: rec.scopeType }
          : {}),
        uses: rec.uses,
        inputTokens: rec.inputTokens,
        outputTokens: rec.outputTokens,
      });
    }

    const prevType = bucket.typeMap.get(rec.usageType);
    if (prevType) {
      prevType.uses += rec.uses;
      prevType.inputTokens += rec.inputTokens;
      prevType.outputTokens += rec.outputTokens;
    } else {
      bucket.typeMap.set(rec.usageType, {
        usageType: rec.usageType,
        uses: rec.uses,
        inputTokens: rec.inputTokens,
        outputTokens: rec.outputTokens,
      });
    }
  };

  for (const rec of records) {
    if (rec.scopeType === "school" && rec.schoolId) {
      let bucket = schoolBuckets.get(rec.schoolId);
      if (!bucket) {
        bucket = createBucket();
        schoolBuckets.set(rec.schoolId, bucket);
      }
      addRecordToBucket(bucket, rec, false);
    } else {
      addRecordToBucket(outsideBucket, rec, true);
    }
  }

  const schoolSummaries: SchoolUsageSummary[] = [...schoolBuckets.entries()]
    .map(([schoolId, bucket]) => {
      const meta = schoolById.get(schoolId);
      const limitUses = meta?.monthlyAiLimitUses ?? null;
      const { percentOfLimit, alertLevel } = resolveSchoolAlertLevel(
        bucket.uses,
        limitUses,
      );
      return {
        schoolId,
        schoolName: meta?.name ?? schoolId,
        active: meta?.active ?? true,
        monthlyAiLimitUses: limitUses,
        uses: bucket.uses,
        inputTokens: bucket.inputTokens,
        outputTokens: bucket.outputTokens,
        percentOfLimit,
        alertLevel,
        byTeacher: [...bucket.teacherMap.values()].sort(
          (a, b) => b.uses - a.uses || a.teacherName.localeCompare(b.teacherName),
        ),
        byUsageType: [...bucket.typeMap.values()].sort((a, b) => b.uses - a.uses),
      };
    })
    .filter((s) => s.uses > 0 || s.monthlyAiLimitUses !== null || s.active)
    .sort((a, b) => b.uses - a.uses || a.schoolName.localeCompare(b.schoolName));

  const outsideSchools: OutsideSchoolsUsageSummary = {
    uses: outsideBucket.uses,
    inputTokens: outsideBucket.inputTokens,
    outputTokens: outsideBucket.outputTokens,
    byTeacher: [...outsideBucket.teacherMap.values()].sort(
      (a, b) => b.uses - a.uses || a.teacherName.localeCompare(b.teacherName),
    ),
    byUsageType: [...outsideBucket.typeMap.values()].sort(
      (a, b) => b.uses - a.uses,
    ),
  };

  const totalUses =
    schoolSummaries.reduce((sum, s) => sum + s.uses, 0) + outsideSchools.uses;
  const totalIn =
    schoolSummaries.reduce((sum, s) => sum + s.inputTokens, 0) +
    outsideSchools.inputTokens;
  const totalOut =
    schoolSummaries.reduce((sum, s) => sum + s.outputTokens, 0) +
    outsideSchools.outputTokens;

  return {
    month,
    schools: schoolSummaries,
    outsideSchools,
    totals: {
      uses: totalUses,
      inputTokens: totalIn,
      outputTokens: totalOut,
      totalTokens: totalIn + totalOut,
    },
    alerts: schoolSummaries.filter((s) => s.alertLevel !== "none"),
  };
}

/** Neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR). */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  let str = raw === null || raw === undefined ? "" : String(raw);
  if (/^[\t\r ]*[=+\-@]/.test(str) || str.startsWith("\t") || str.startsWith("\r")) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export interface UsageCsvLabels {
  headers: {
    month: string;
    group: string;
    teacher: string;
    email: string;
    keyOrigin: string;
    uses: string;
    inputTokens: string;
    outputTokens: string;
    totalTokens: string;
  };
  outsideSchoolsLabel: string;
  originSchool: string;
  originTeacher: string;
  originGeneral: string;
}

export function buildMonthlyUsageCsv(
  summary: MonthlyAiUsageSummary,
  labels: UsageCsvLabels,
): string {
  const headerRow = [
    labels.headers.month,
    labels.headers.group,
    labels.headers.teacher,
    labels.headers.email,
    labels.headers.keyOrigin,
    labels.headers.uses,
    labels.headers.inputTokens,
    labels.headers.outputTokens,
    labels.headers.totalTokens,
  ]
    .map(escapeCsvCell)
    .join(",");

  const rows: string[] = [headerRow];

  for (const school of summary.schools) {
    for (const teacher of school.byTeacher) {
      rows.push(
        [
          summary.month,
          school.schoolName,
          teacher.teacherName,
          teacher.teacherEmail,
          labels.originSchool,
          teacher.uses,
          teacher.inputTokens,
          teacher.outputTokens,
          teacher.inputTokens + teacher.outputTokens,
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
  }

  for (const teacher of summary.outsideSchools.byTeacher) {
    rows.push(
      [
        summary.month,
        labels.outsideSchoolsLabel,
        teacher.teacherName,
        teacher.teacherEmail,
        teacher.scopeType === "teacher"
          ? labels.originTeacher
          : labels.originGeneral,
        teacher.uses,
        teacher.inputTokens,
        teacher.outputTokens,
        teacher.inputTokens + teacher.outputTokens,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  return rows.join("\r\n");
}
