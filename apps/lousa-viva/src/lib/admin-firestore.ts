"use client";

import { getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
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
  type Timestamp,
} from "firebase/firestore";
import {
  getDefaultModelForProvider,
  type AiProviderId,
} from "./ai-providers";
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
  createdAtIso: string;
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
    createdAtIso: new Date().toISOString(),
  };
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

  return snap.docs.map((docSnap) => {
    const data = docSnap.data() as {
      uid?: string;
      email?: string;
      displayName?: string;
      active?: boolean;
      provider?: string;
      createdAt?: Timestamp;
    };
    return {
      uid: data.uid ?? docSnap.id,
      email: data.email ?? "",
      displayName: data.displayName ?? "Professor",
      active: data.active !== false,
      provider: data.provider ?? "password",
      createdAtIso:
        data.createdAt && typeof data.createdAt.toDate === "function"
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString(),
    };
  });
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
