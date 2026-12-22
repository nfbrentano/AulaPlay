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
  updateDoc,
  where,
  type DocumentData,
  type Timestamp,
} from "firebase/firestore";
import {
  getDefaultModelForProvider,
  type AiProviderId,
} from "./ai-providers";
import {
  buildCompleteSignupUrl,
  isValidBasicEmail,
} from "./firebase-auth-shared";
import {
  getFirebaseApp,
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseClientConfigured,
} from "./firebase-client";

export interface AdminTeacherRecord {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  provider: string;
  onboardingCompleted: boolean;
  invitedAtIso: string | null;
  createdAtIso: string;
}

export type InviteTeacherResult =
  | { status: "invited"; teacher: AdminTeacherRecord }
  | { status: "already_pending"; teacher: AdminTeacherRecord }
  | { status: "already_completed"; teacher: AdminTeacherRecord | null };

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
): ActionCodeSettings {
  return {
    url: buildCompleteSignupUrl(origin),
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
    createdAt?: Timestamp;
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
    createdAtIso:
      typed.createdAt && typeof typed.createdAt.toDate === "function"
        ? typed.createdAt.toDate().toISOString()
        : new Date().toISOString(),
  };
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
    createdAtIso: new Date().toISOString(),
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

export async function inviteTeacherByEmailAsAdmin(
  adminUid: string,
  input: {
    email: string;
    origin?: string;
  },
): Promise<InviteTeacherResult> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!isValidBasicEmail(cleanEmail)) {
    throw new Error("Informe um e-mail válido para o professor.");
  }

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

  await sendSignInLinkToEmail(
    getFirebaseAuth(),
    cleanEmail,
    buildCompleteSignupActionCodeSettings(input.origin),
  );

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
      createdAtIso: nowIso,
    },
  };
}

export async function resendTeacherInviteLink(
  teacher: Pick<AdminTeacherRecord, "uid" | "email" | "onboardingCompleted">,
  origin?: string,
): Promise<void> {
  if (teacher.onboardingCompleted) {
    throw new Error("Este professor já concluiu o cadastro.");
  }
  const cleanEmail = teacher.email.trim().toLowerCase();
  if (!isValidBasicEmail(cleanEmail)) {
    throw new Error("Informe um e-mail válido para reenviar o convite.");
  }

  await sendSignInLinkToEmail(
    getFirebaseAuth(),
    cleanEmail,
    buildCompleteSignupActionCodeSettings(origin),
  );

  const db = getFirebaseDb();
  await updateDoc(doc(db, "teachers", teacher.uid), {
    invitedAt: serverTimestamp(),
  });
}

export async function listTeachersForAdmin(
  maxItems: number = 30,
): Promise<AdminTeacherRecord[]> {
  if (!isFirebaseClientConfigured()) return [];
  const db = getFirebaseDb();
  const safeLimit = Math.max(1, Math.min(50, maxItems));
  const snap = await getDocs(
    query(
      collection(db, "teachers"),
      orderBy("createdAt", "desc"),
      limit(safeLimit),
    ),
  );

  return snap.docs.map((docSnap) =>
    mapTeacherDocToRecord(docSnap.id, docSnap.data()),
  );
}

export async function setTeacherActiveStatus(
  uid: string,
  active: boolean,
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "teachers", uid), {
    active,
    lastLoginAt: serverTimestamp(),
  });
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
