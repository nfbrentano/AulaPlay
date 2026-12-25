"use client";

import { getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signOut,
  updateProfile,
  type ActionCodeSettings,
} from "firebase/auth";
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
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  getDefaultModelForProvider,
  type AiProviderId,
} from "./ai-providers";
import {
  buildCompleteSignupUrl,
  extractFirebaseFunctionErrorInfo,
  isFunctionsUnavailableError,
  isValidBasicEmail,
} from "./firebase-auth-shared";
import {
  assertListReachedServer,
  getFirebaseApp,
  getFirebaseAuth,
  getFirebaseDb,
  getFirebaseFunctions,
  isFirebaseClientConfigured,
} from "./firebase-client";
import {
  type AppLocale,
  DEFAULT_APP_LOCALE,
  normalizeAppLocale,
} from "./i18n/core";

export function isInvite24hFunctionsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_INVITE_24H_FUNCTIONS === "true";
}

export interface AdminTeacherRecord {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  provider: string;
  onboardingCompleted: boolean;
  invitedAtIso: string | null;
  expiresAtIso: string | null;
  inviteLastSentAtIso: string | null;
  createdAtIso: string;
  schoolIds: string[];
}

export type TeacherInviteStatus =
  | { kind: "completed" }
  | { kind: "expired" }
  | { kind: "expiring_hours"; hours: number }
  | { kind: "expiring_minutes"; minutes: number }
  | { kind: "pending" };

export type InviteEmailProvider = "resend" | "smtp" | "none" | "firebase_link";

export type InviteTeacherResult =
  | {
      status: "invited";
      teacher: AdminTeacherRecord;
      inviteLink?: string;
      emailSent: boolean;
      emailProvider: InviteEmailProvider;
      usedFallback: boolean;
    }
  | { status: "already_pending"; teacher: AdminTeacherRecord }
  | { status: "already_completed"; teacher: AdminTeacherRecord | null };

export interface ResendInviteResult {
  teacher?: AdminTeacherRecord;
  inviteLink?: string;
  emailSent: boolean;
  emailProvider: InviteEmailProvider;
  usedFallback: boolean;
}

export class AdminInviteDomainError extends Error {
  readonly reason: string;
  readonly code: string;
  readonly retryMinutes: number | null;

  constructor(
    reason: string,
    message: string,
    code = "functions/failed-precondition",
    retryMinutes: number | null = null,
  ) {
    super(message);
    this.name = "AdminInviteDomainError";
    this.reason = reason;
    this.code = code;
    this.retryMinutes = retryMinutes;
  }
}

export function getTeacherInviteStatus(
  teacher: Pick<AdminTeacherRecord, "onboardingCompleted" | "expiresAtIso">,
  nowMs: number = Date.now(),
): TeacherInviteStatus {
  if (teacher.onboardingCompleted) {
    return { kind: "completed" };
  }
  if (!teacher.expiresAtIso) {
    return { kind: "pending" };
  }
  const expiresAtMs = Date.parse(teacher.expiresAtIso);
  if (Number.isNaN(expiresAtMs)) {
    return { kind: "pending" };
  }
  const remainingMs = expiresAtMs - nowMs;
  if (remainingMs <= 0) {
    return { kind: "expired" };
  }
  if (remainingMs >= 60 * 60 * 1000) {
    return {
      kind: "expiring_hours",
      hours: Math.ceil(remainingMs / (60 * 60 * 1000)),
    };
  }
  return {
    kind: "expiring_minutes",
    minutes: Math.max(1, Math.ceil(remainingMs / (60 * 1000))),
  };
}

export interface AdminAiKeyRecord {
  keyId: string;
  label: string;
  provider: AiProviderId;
  model: string;
  apiKey: string;
  scope: "all_teachers" | "teacher";
  assignedToUid: string | null;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

function getSecondaryProvisioningAuth() {
  const primaryApp = getFirebaseApp();
  const existing = getApps().find((app) => app.name === "admin-provisioning");
  const secondaryApp =
    existing ?? initializeApp(primaryApp.options, "admin-provisioning");
  return getAuth(secondaryApp);
}

/**
 * Generates an ephemeral cryptographically random password used only to pre-create
 * the Firebase Auth account before the teacher defines their own password via email link.
 * Never persisted, returned, or logged.
 */
export function generateTemporaryProvisioningSecret(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error("Secure random generator is unavailable in this environment.");
  }
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*_-";
  let out = "Aa1!";
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export function buildCompleteSignupActionCodeSettings(
  origin?: string,
  locale?: AppLocale,
): ActionCodeSettings {
  const url = buildCompleteSignupUrl(origin);
  return {
    url: locale ? `${url}?lang=${locale}` : url,
    handleCodeInApp: true,
  };
}

function mapTeacherDocToRecord(
  docId: string,
  data: DocumentData,
): AdminTeacherRecord {
  const typed = data as {
    uid?: string;
    email?: string;
    displayName?: string;
    active?: boolean;
    provider?: string;
    onboardingCompleted?: boolean;
    invitedAt?: Timestamp;
    expiresAt?: Timestamp;
    inviteLastSentAt?: Timestamp;
    createdAt?: Timestamp;
    schoolIds?: unknown;
  };
  const onboardingCompleted = typed.onboardingCompleted !== false;
  return {
    uid: typed.uid ?? docId,
    email: typed.email ?? "",
    displayName:
      typed.displayName !== undefined
        ? typed.displayName
        : onboardingCompleted
          ? "Professor"
          : "",
    active: typed.active !== false,
    provider: typed.provider ?? "password",
    onboardingCompleted,
    invitedAtIso:
      typed.invitedAt && typeof typed.invitedAt.toDate === "function"
        ? typed.invitedAt.toDate().toISOString()
        : null,
    expiresAtIso:
      typed.expiresAt && typeof typed.expiresAt.toDate === "function"
        ? typed.expiresAt.toDate().toISOString()
        : null,
    inviteLastSentAtIso:
      typed.inviteLastSentAt &&
      typeof typed.inviteLastSentAt.toDate === "function"
        ? typed.inviteLastSentAt.toDate().toISOString()
        : null,
    createdAtIso:
      typed.createdAt && typeof typed.createdAt.toDate === "function"
        ? typed.createdAt.toDate().toISOString()
        : new Date().toISOString(),
    schoolIds: Array.isArray(typed.schoolIds)
      ? typed.schoolIds.filter((id): id is string => typeof id === "string")
      : [],
  };
}

interface CloudTeacherSummaryPayload {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  provider: string;
  onboardingCompleted: boolean;
  invitedAtIso: string | null;
  expiresAtIso: string | null;
  inviteLastSentAtIso: string | null;
  createdAtIso: string;
}

function mapCloudSummaryToRecord(
  summary: CloudTeacherSummaryPayload,
): AdminTeacherRecord {
  return {
    uid: summary.uid,
    email: summary.email,
    displayName: summary.displayName,
    active: summary.active,
    provider: summary.provider,
    onboardingCompleted: summary.onboardingCompleted,
    invitedAtIso: summary.invitedAtIso,
    expiresAtIso: summary.expiresAtIso,
    inviteLastSentAtIso: summary.inviteLastSentAtIso,
    createdAtIso: summary.createdAtIso,
    // Cloud Functions do not send schools; callers updating a teacher keep the ones they have.
    schoolIds: [],
  };
}

function callAdminFunction<TReq, TRes>(
  name: string,
  payload: TReq,
): Promise<TRes> {
  const fn = httpsCallable<TReq, TRes>(getFirebaseFunctions(), name);
  return fn(payload).then((res) => res.data);
}

function rethrowDomainOrOriginalError(err: unknown): never {
  const info = extractFirebaseFunctionErrorInfo(err);
  if (info.reason) {
    throw new AdminInviteDomainError(
      info.reason,
      info.message || info.reason,
      info.code || "functions/failed-precondition",
      info.retryMinutes,
    );
  }
  throw err;
}

export async function checkIsAdmin(uid: string): Promise<boolean> {
  if (!isFirebaseClientConfigured() || !uid) {
    return false;
  }
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, "admins", uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createTeacherAccountAsAdmin(
  adminUid: string,
  input: {
    displayName: string;
    email: string;
    password: string;
  },
): Promise<AdminTeacherRecord> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim().slice(0, 120) || "Professor";
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Informe um e-mail válido para o professor.");
  }
  if (input.password.length < 6) {
    throw new Error("A senha inicial deve ter pelo menos 6 caracteres.");
  }

  const secondaryAuth = getSecondaryProvisioningAuth();
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    cleanEmail,
    input.password,
  );

  try {
    await updateProfile(cred.user, { displayName: cleanName });
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const newUid = cred.user.uid;
  const db = getFirebaseDb();
  await setDoc(doc(db, "teachers", newUid), {
    uid: newUid,
    email: cleanEmail.slice(0, 320),
    displayName: cleanName,
    photoURL: null,
    provider: "password",
    active: true,
    onboardingCompleted: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  });

  return {
    uid: newUid,
    email: cleanEmail,
    displayName: cleanName,
    active: true,
    provider: "password",
    onboardingCompleted: true,
    invitedAtIso: null,
    expiresAtIso: null,
    inviteLastSentAtIso: null,
    createdAtIso: new Date().toISOString(),
    schoolIds: [],
  };
}

async function findTeacherByEmailForAdmin(
  cleanEmail: string,
): Promise<AdminTeacherRecord | null> {
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, "teachers"),
      where("email", "==", cleanEmail),
      limit(1),
    ),
  );
  const first = snap.docs[0];
  return first ? mapTeacherDocToRecord(first.id, first.data()) : null;
}

export interface AdminInviteCallDeps {
  callFunctionFn?: <TReq, TRes>(name: string, payload: TReq) => Promise<TRes>;
}

/**
 * The Auth SDK localizes the email from `auth.languageCode`; `?lang=` keeps the
 * signup page in the same language.
 */
async function sendTeacherInviteSignInLink(
  email: string,
  origin?: string,
  locale?: string,
): Promise<void> {
  const auth = getFirebaseAuth();
  const language = normalizeAppLocale(locale) ?? DEFAULT_APP_LOCALE;
  auth.languageCode = language;
  await sendSignInLinkToEmail(
    auth,
    email,
    buildCompleteSignupActionCodeSettings(origin, language),
  );
}

async function inviteTeacherViaEmailLinkFallback(
  adminUid: string,
  cleanEmail: string,
  origin?: string,
  locale?: string,
): Promise<InviteTeacherResult> {
  const existingTeacher = await findTeacherByEmailForAdmin(cleanEmail);
  if (existingTeacher) {
    return existingTeacher.onboardingCompleted
      ? { status: "already_completed", teacher: existingTeacher }
      : { status: "already_pending", teacher: existingTeacher };
  }

  const secondaryAuth = getSecondaryProvisioningAuth();
  const tempSecret = generateTemporaryProvisioningSecret();
  let newUid = "";
  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      tempSecret,
    );
    newUid = cred.user.uid;
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    if (code === "auth/email-already-in-use") {
      const existingAfterRace = await findTeacherByEmailForAdmin(cleanEmail);
      if (existingAfterRace) {
        return existingAfterRace.onboardingCompleted
          ? { status: "already_completed", teacher: existingAfterRace }
          : { status: "already_pending", teacher: existingAfterRace };
      }
      return { status: "already_completed", teacher: null };
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const db = getFirebaseDb();
  await setDoc(doc(db, "teachers", newUid), {
    uid: newUid,
    email: cleanEmail.slice(0, 320),
    displayName: "",
    photoURL: null,
    provider: "password",
    active: true,
    onboardingCompleted: false,
    invitedAt: serverTimestamp(),
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  });

  await sendTeacherInviteSignInLink(cleanEmail, origin, locale);

  const nowIso = new Date().toISOString();
  return {
    status: "invited",
    teacher: {
      uid: newUid,
      email: cleanEmail,
      displayName: "",
      active: true,
      provider: "password",
      onboardingCompleted: false,
      invitedAtIso: nowIso,
      expiresAtIso: null,
      inviteLastSentAtIso: nowIso,
      createdAtIso: nowIso,
    schoolIds: [],
    },
    emailSent: true,
    emailProvider: "firebase_link",
    usedFallback: true,
  };
}

export async function inviteTeacherByEmailAsAdmin(
  adminUid: string,
  input: {
    email: string;
    origin?: string;
    locale?: string;
  },
  deps: AdminInviteCallDeps = {},
): Promise<InviteTeacherResult> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!isValidBasicEmail(cleanEmail)) {
    throw new AdminInviteDomainError(
      "invalid_email",
      "Informe um e-mail válido para o professor.",
      "functions/invalid-argument",
    );
  }

  const resolvedOrigin =
    input.origin?.trim() ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : undefined);

  const invokeFn = deps.callFunctionFn;
  if (!invokeFn && !isInvite24hFunctionsEnabled()) {
    return inviteTeacherViaEmailLinkFallback(
      adminUid,
      cleanEmail,
      resolvedOrigin,
      input.locale,
    );
  }
  const callable = invokeFn ?? callAdminFunction;

  try {
    const res = await callable<
      { email: string; origin?: string; locale?: string },
      | {
          status: "invited";
          teacher: CloudTeacherSummaryPayload;
          inviteLink: string;
          emailSent: boolean;
          emailProvider: "resend" | "smtp" | "none";
        }
      | { status: "already_pending"; teacher: CloudTeacherSummaryPayload }
      | {
          status: "already_completed";
          teacher: CloudTeacherSummaryPayload | null;
        }
    >("inviteTeacher24h", {
      email: cleanEmail,
      origin: resolvedOrigin,
      locale: input.locale,
    });

    if (res.status === "invited") {
      return {
        status: "invited",
        teacher: mapCloudSummaryToRecord(res.teacher),
        inviteLink: res.inviteLink,
        emailSent: res.emailSent,
        emailProvider: res.emailProvider,
        usedFallback: false,
      };
    }
    if (res.status === "already_pending") {
      return {
        status: "already_pending",
        teacher: mapCloudSummaryToRecord(res.teacher),
      };
    }
    return {
      status: "already_completed",
      teacher: res.teacher ? mapCloudSummaryToRecord(res.teacher) : null,
    };
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) {
      rethrowDomainOrOriginalError(err);
    }
    return inviteTeacherViaEmailLinkFallback(
      adminUid,
      cleanEmail,
      resolvedOrigin,
      input.locale,
    );
  }
}

export async function resendTeacherInviteLink(
  teacher: Pick<AdminTeacherRecord, "uid" | "email" | "onboardingCompleted">,
  originOrOptions?: string | { origin?: string; locale?: string },
  deps: AdminInviteCallDeps = {},
): Promise<ResendInviteResult> {
  if (teacher.onboardingCompleted) {
    throw new AdminInviteDomainError(
      "already_completed",
      "Este professor já concluiu o cadastro.",
      "functions/failed-precondition",
    );
  }
  const cleanEmail = teacher.email.trim().toLowerCase();
  if (!isValidBasicEmail(cleanEmail)) {
    throw new AdminInviteDomainError(
      "invalid_email",
      "Informe um e-mail válido para reenviar o convite.",
      "functions/invalid-argument",
    );
  }

  const options =
    typeof originOrOptions === "string"
      ? { origin: originOrOptions }
      : (originOrOptions ?? {});
  const resolvedOrigin =
    options.origin?.trim() ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : undefined);

  const invokeFn = deps.callFunctionFn;
  if (!invokeFn && !isInvite24hFunctionsEnabled()) {
    await sendTeacherInviteSignInLink(
      cleanEmail,
      resolvedOrigin,
      options.locale,
    );

    const db = getFirebaseDb();
    await updateDoc(doc(db, "teachers", teacher.uid), {
      invitedAt: serverTimestamp(),
    });

    return {
      emailSent: true,
      emailProvider: "firebase_link",
      usedFallback: true,
    };
  }
  const callable = invokeFn ?? callAdminFunction;

  try {
    const res = await callable<
      { uid: string; origin?: string; locale?: string },
      {
        teacher: CloudTeacherSummaryPayload;
        inviteLink: string;
        emailSent: boolean;
        emailProvider: "resend" | "smtp" | "none";
      }
    >("resendTeacherInvite24h", {
      uid: teacher.uid,
      origin: resolvedOrigin,
      locale: options.locale,
    });

    return {
      teacher: mapCloudSummaryToRecord(res.teacher),
      inviteLink: res.inviteLink,
      emailSent: res.emailSent,
      emailProvider: res.emailProvider,
      usedFallback: false,
    };
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) {
      rethrowDomainOrOriginalError(err);
    }

    await sendTeacherInviteSignInLink(
      cleanEmail,
      resolvedOrigin,
      options.locale,
    );

    const db = getFirebaseDb();
    await updateDoc(doc(db, "teachers", teacher.uid), {
      invitedAt: serverTimestamp(),
    });

    return {
      emailSent: true,
      emailProvider: "firebase_link",
      usedFallback: true,
    };
  }
}

export const TEACHERS_PAGE_SIZE = 50;

export interface AdminTeacherPage {
  teachers: AdminTeacherRecord[];
  /** Pass to the next call; null when there is nothing left. */
  nextCursor: QueryDocumentSnapshot | null;
}

export async function listTeachersForAdmin(
  cursor: QueryDocumentSnapshot | null = null,
): Promise<AdminTeacherPage> {
  if (!isFirebaseClientConfigured()) return { teachers: [], nextCursor: null };
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, "teachers"),
      orderBy("createdAt", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(TEACHERS_PAGE_SIZE),
    ),
  );
  assertListReachedServer(snap);

  return {
    teachers: snap.docs.map((docSnap) =>
      mapTeacherDocToRecord(docSnap.id, docSnap.data()),
    ),
    nextCursor:
      snap.docs.length === TEACHERS_PAGE_SIZE
        ? snap.docs[TEACHERS_PAGE_SIZE - 1]!
        : null,
  };
}

export async function setTeacherActiveStatus(
  uid: string,
  active: boolean,
  deps: AdminInviteCallDeps = {},
): Promise<void> {
  const invokeFn = deps.callFunctionFn;
  if (invokeFn || isInvite24hFunctionsEnabled()) {
    const callable = invokeFn ?? callAdminFunction;
    try {
      await callable<{ uid: string; active: boolean }, { ok: boolean }>(
        "setTeacherActive24h",
        { uid, active },
      );
      return;
    } catch (err) {
      if (!isFunctionsUnavailableError(err)) {
        rethrowDomainOrOriginalError(err);
      }
    }
  }
  const db = getFirebaseDb();
  await updateDoc(doc(db, "teachers", uid), {
    active,
    lastLoginAt: serverTimestamp(),
  });
}

export async function deleteTeacherAccountAsAdmin(
  uid: string,
  deps: AdminInviteCallDeps = {},
): Promise<void> {
  const invokeFn = deps.callFunctionFn ?? callAdminFunction;
  try {
    await invokeFn<{ uid: string }, { ok: boolean }>("deleteTeacherAccount", {
      uid,
    });
  } catch (err) {
    if (isFunctionsUnavailableError(err)) {
      throw new AdminInviteDomainError(
        "functions_required_for_delete",
        "A exclusão definitiva de professor requer Cloud Functions ativo.",
        "functions/unavailable",
      );
    }
    rethrowDomainOrOriginalError(err);
  }
}

export async function sendTeacherPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export async function createAiKey(
  adminUid: string,
  input: {
    label: string;
    provider?: AiProviderId;
    model: string;
    apiKey: string;
    scope: "all_teachers" | "teacher";
    assignedToUid?: string | null;
  },
): Promise<AdminAiKeyRecord> {
  const provider: AiProviderId =
    input.provider === "nvidia_nim" ? "nvidia_nim" : "gemini";
  const label = input.label.trim().slice(0, 120);
  const model =
    input.model.trim().slice(0, 80) || getDefaultModelForProvider(provider);
  const apiKey = input.apiKey.trim();
  if (!label) {
    throw new Error("Informe um nome/rótulo para a chave de IA.");
  }
  if (apiKey.length < 10) {
    throw new Error("Informe uma chave de API válida (mínimo 10 caracteres).");
  }

  const keyId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `key_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`
      : `key_${Date.now().toString(36)}`;

  const assignedToUid =
    input.scope === "teacher" ? input.assignedToUid?.trim() || null : null;

  const db = getFirebaseDb();
  await setDoc(doc(db, "aiKeys", keyId), {
    keyId,
    label,
    provider,
    model,
    apiKey,
    scope: input.scope,
    assignedToUid,
    active: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const nowIso = new Date().toISOString();
  return {
    keyId,
    label,
    provider,
    model,
    apiKey,
    scope: input.scope,
    assignedToUid,
    active: true,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function listAiKeysForAdmin(
  maxItems: number = 30,
): Promise<AdminAiKeyRecord[]> {
  if (!isFirebaseClientConfigured()) return [];
  const db = getFirebaseDb();
  const safeLimit = Math.max(1, Math.min(50, maxItems));
  const snap = await getDocs(
    query(
      collection(db, "aiKeys"),
      orderBy("updatedAt", "desc"),
      limit(safeLimit),
    ),
  );
  assertListReachedServer(snap);

  return snap.docs.map((docSnap) => {
    const data = docSnap.data() as {
      keyId?: string;
      label?: string;
      provider?: string;
      model?: string;
      apiKey?: string;
      scope?: "all_teachers" | "teacher";
      assignedToUid?: string | null;
      active?: boolean;
      createdAt?: Timestamp;
      updatedAt?: Timestamp;
    };
    const provider: AiProviderId =
      data.provider === "nvidia_nim" ? "nvidia_nim" : "gemini";
    return {
      keyId: data.keyId ?? docSnap.id,
      label: data.label ?? "Chave IA",
      provider,
      model: data.model ?? getDefaultModelForProvider(provider),
      apiKey: data.apiKey ?? "",
      scope: data.scope ?? "all_teachers",
      assignedToUid: data.assignedToUid ?? null,
      active: data.active !== false,
      createdAtIso:
        data.createdAt && typeof data.createdAt.toDate === "function"
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString(),
      updatedAtIso:
        data.updatedAt && typeof data.updatedAt.toDate === "function"
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
    };
  });
}

export async function toggleAiKeyActive(
  keyId: string,
  active: boolean,
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "aiKeys", keyId), {
    active,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAiKey(keyId: string): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "aiKeys", keyId));
}

export async function getActiveAiKeyForTeacher(uid: string): Promise<{
  apiKey: string;
  model: string;
  label: string;
  provider: AiProviderId;
} | null> {
  if (!isFirebaseClientConfigured() || !uid) {
    return null;
  }
  const db = getFirebaseDb();

  try {
    const personalSnap = await getDocs(
      query(
        collection(db, "aiKeys"),
        where("active", "==", true),
        where("assignedToUid", "==", uid),
        limit(5),
      ),
    );
    for (const docSnap of personalSnap.docs) {
      const data = docSnap.data() as {
        apiKey?: string;
        model?: string;
        label?: string;
        provider?: string;
      };
      if (data.apiKey) {
        const provider: AiProviderId =
          data.provider === "nvidia_nim" ? "nvidia_nim" : "gemini";
        return {
          apiKey: data.apiKey,
          model: data.model ?? getDefaultModelForProvider(provider),
          label: data.label ?? "Chave pessoal",
          provider,
        };
      }
    }

    const sharedSnap = await getDocs(
      query(
        collection(db, "aiKeys"),
        where("active", "==", true),
        where("scope", "==", "all_teachers"),
        limit(5),
      ),
    );
    for (const docSnap of sharedSnap.docs) {
      const data = docSnap.data() as {
        apiKey?: string;
        model?: string;
        label?: string;
        provider?: string;
      };
      if (data.apiKey) {
        const provider: AiProviderId =
          data.provider === "nvidia_nim" ? "nvidia_nim" : "gemini";
        return {
          apiKey: data.apiKey,
          model: data.model ?? getDefaultModelForProvider(provider),
          label: data.label ?? "Chave compartilhada",
          provider,
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}
