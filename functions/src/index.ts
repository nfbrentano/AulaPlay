import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  getFirestore,
  Timestamp,
  type DocumentData,
} from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import {
  completeInviteSignup24hCore,
  constantTimeTokenMatch,
  deleteTeacherAccountCore,
  InviteDomainError,
  inviteTeacher24hCore,
  resendTeacherInvite24hCore,
  setTeacherActive24hCore,
  validateInviteToken24hCore,
  type AuthAdminAdapter,
  type InviteStoreAdapter,
  type StoredTeacherInviteDoc,
} from "./invite-core";
import { sendInviteEmailWithEnv } from "./invite-mailer";

if (getApps().length === 0) {
  initializeApp();
}

function timestampToMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === "function") {
      return fn.call(value) as number;
    }
  }
  return null;
}

function mapSnapshotToDoc(uid: string, data: DocumentData): StoredTeacherInviteDoc {
  return {
    uid: typeof data.uid === "string" ? data.uid : uid,
    email: typeof data.email === "string" ? data.email : "",
    displayName: typeof data.displayName === "string" ? data.displayName : "",
    photoURL: typeof data.photoURL === "string" ? data.photoURL : null,
    provider: data.provider === "google.com" ? "google.com" : "password",
    active: data.active !== false,
    onboardingCompleted: data.onboardingCompleted !== false,
    createdBy: typeof data.createdBy === "string" ? data.createdBy : null,
    invitedAtMs: timestampToMs(data.invitedAt),
    expiresAtMs: timestampToMs(data.expiresAt),
    inviteTokenHash:
      typeof data.inviteTokenHash === "string" ? data.inviteTokenHash : null,
    inviteTokenConsumedAtMs: timestampToMs(data.inviteTokenConsumedAt),
    inviteLastSentAtMs: timestampToMs(data.inviteLastSentAt),
    createdAtMs: timestampToMs(data.createdAt) ?? Date.now(),
    lastLoginAtMs: timestampToMs(data.lastLoginAt) ?? Date.now(),
  };
}

function createFirestoreInviteStore(): InviteStoreAdapter {
  const db = getFirestore();
  return {
    async isAdmin(uid: string): Promise<boolean> {
      if (!uid) return false;
      const snap = await db.collection("admins").doc(uid).get();
      return snap.exists;
    },
    async getTeacherByUid(uid: string): Promise<StoredTeacherInviteDoc | null> {
      const snap = await db.collection("teachers").doc(uid).get();
      if (!snap.exists) return null;
      return mapSnapshotToDoc(snap.id, snap.data() ?? {});
    },
    async getTeacherByEmail(email: string): Promise<StoredTeacherInviteDoc | null> {
      const snap = await db
        .collection("teachers")
        .where("email", "==", email)
        .limit(1)
        .get();
      const first = snap.docs[0];
      if (!first) return null;
      return mapSnapshotToDoc(first.id, first.data());
    },
    async saveNewInvitedTeacher(docData: StoredTeacherInviteDoc): Promise<void> {
      await db.collection("teachers").doc(docData.uid).set({
        uid: docData.uid,
        email: docData.email.slice(0, 320),
        displayName: docData.displayName,
        photoURL: docData.photoURL,
        provider: docData.provider,
        active: docData.active,
        onboardingCompleted: false,
        createdBy: docData.createdBy ?? null,
        invitedAt: Timestamp.fromMillis(docData.invitedAtMs ?? Date.now()),
        expiresAt: Timestamp.fromMillis(docData.expiresAtMs ?? Date.now()),
        inviteTokenHash: docData.inviteTokenHash,
        inviteTokenConsumedAt: null,
        inviteLastSentAt: Timestamp.fromMillis(
          docData.inviteLastSentAtMs ?? Date.now(),
        ),
        createdAt: Timestamp.fromMillis(docData.createdAtMs),
        lastLoginAt: Timestamp.fromMillis(docData.lastLoginAtMs),
      });
    },
    async updateTeacherInviteFields(uid, patch): Promise<void> {
      const payload: Record<string, unknown> = {};
      if (patch.invitedAtMs !== undefined && patch.invitedAtMs !== null) {
        payload.invitedAt = Timestamp.fromMillis(patch.invitedAtMs);
      }
      if (patch.expiresAtMs !== undefined && patch.expiresAtMs !== null) {
        payload.expiresAt = Timestamp.fromMillis(patch.expiresAtMs);
      }
      if (patch.inviteTokenHash !== undefined) {
        payload.inviteTokenHash = patch.inviteTokenHash;
      }
      if (patch.inviteTokenConsumedAtMs !== undefined) {
        payload.inviteTokenConsumedAt =
          patch.inviteTokenConsumedAtMs === null
            ? null
            : Timestamp.fromMillis(patch.inviteTokenConsumedAtMs);
      }
      if (
        patch.inviteLastSentAtMs !== undefined &&
        patch.inviteLastSentAtMs !== null
      ) {
        payload.inviteLastSentAt = Timestamp.fromMillis(patch.inviteLastSentAtMs);
      }
      await db.collection("teachers").doc(uid).update(payload);
    },
    async claimInviteTokenTransaction({ uid, token, nowMs }) {
      const ref = db.collection("teachers").doc(uid);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          throw new InviteDomainError(
            "permission-denied",
            "Convite inválido.",
            "invite_invalid",
          );
        }
        const current = mapSnapshotToDoc(snap.id, snap.data() ?? {});
        if (!current.active) {
          throw new InviteDomainError(
            "permission-denied",
            "Esta conta de professor foi desativada pelo administrador.",
            "teacher_disabled",
          );
        }
        if (current.onboardingCompleted || current.inviteTokenConsumedAtMs !== null) {
          throw new InviteDomainError(
            "failed-precondition",
            "Este link de convite já foi utilizado.",
            "invite_consumed",
          );
        }
        if (!constantTimeTokenMatch(token, current.inviteTokenHash)) {
          throw new InviteDomainError(
            "permission-denied",
            "Link de convite inválido.",
            "invite_invalid",
          );
        }
        if (current.expiresAtMs === null || nowMs > current.expiresAtMs) {
          throw new InviteDomainError(
            "deadline-exceeded",
            "Este link de convite expirou.",
            "invite_expired",
          );
        }
        tx.update(ref, {
          inviteTokenHash: null,
          inviteTokenConsumedAt: Timestamp.fromMillis(nowMs),
        });
        return current;
      });
    },
    async finalizeTeacherOnboarding({ uid, displayName, nowMs }) {
      await db.collection("teachers").doc(uid).update({
        displayName: displayName.slice(0, 120),
        onboardingCompleted: true,
        lastLoginAt: Timestamp.fromMillis(nowMs),
      });
    },
    async setTeacherActive(uid, active, nowMs) {
      await db.collection("teachers").doc(uid).update({
        active,
        lastLoginAt: Timestamp.fromMillis(nowMs),
      });
    },
    async deleteTeacherDoc(uid) {
      await db.collection("teachers").doc(uid).delete();
    },
  };
}

function createFirebaseAuthAdminAdapter(): AuthAdminAdapter {
  const auth = getAuth();
  return {
    async createUser(input) {
      const record = await auth.createUser({
        email: input.email,
        password: input.password,
        emailVerified: input.emailVerified,
      });
      return { uid: record.uid };
    },
    async getUserByEmail(email) {
      try {
        const record = await auth.getUserByEmail(email);
        return { uid: record.uid };
      } catch (err) {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: unknown }).code ?? "")
            : "";
        if (code === "auth/user-not-found") {
          return null;
        }
        throw err;
      }
    },
    async updateUser(uid, input) {
      await auth.updateUser(uid, input);
    },
    async createCustomToken(uid) {
      return auth.createCustomToken(uid);
    },
    async deleteUser(uid) {
      try {
        await auth.deleteUser(uid);
      } catch (err) {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: unknown }).code ?? "")
            : "";
        if (code === "auth/user-not-found") {
          return;
        }
        throw err;
      }
    },
  };
}

function createDeps() {
  return {
    store: createFirestoreInviteStore(),
    auth: createFirebaseAuthAdminAdapter(),
    mailer: {
      sendInviteEmail: (input: { to: string; inviteLink: string; locale?: string }) =>
        sendInviteEmailWithEnv(input),
    },
    defaultOrigin: process.env.APP_ORIGIN?.trim() || undefined,
  };
}

function mapErrorToHttpsError(err: unknown): HttpsError {
  if (err instanceof HttpsError) {
    return err;
  }
  if (err instanceof InviteDomainError) {
    return new HttpsError(err.code, err.message, {
      reason: err.reason ?? null,
      ...(err.details ?? {}),
    });
  }
  const message =
    err instanceof Error ? err.message : "Erro interno ao processar convite.";
  return new HttpsError("internal", message);
}

const CALLABLE_OPTIONS = {
  region: "us-central1",
  cors: true,
} as const;

export const inviteTeacher24h = onCall(CALLABLE_OPTIONS, async (request) => {
  try {
    const data = (request.data ?? {}) as {
      email?: unknown;
      origin?: unknown;
      locale?: unknown;
    };
    return await inviteTeacher24hCore(
      {
        adminUid: request.auth?.uid,
        email: typeof data.email === "string" ? data.email : "",
        origin: typeof data.origin === "string" ? data.origin : undefined,
        locale: typeof data.locale === "string" ? data.locale : undefined,
      },
      createDeps(),
    );
  } catch (err) {
    throw mapErrorToHttpsError(err);
  }
});

export const resendTeacherInvite24h = onCall(
  CALLABLE_OPTIONS,
  async (request) => {
    try {
      const data = (request.data ?? {}) as {
        uid?: unknown;
        origin?: unknown;
        locale?: unknown;
      };
      return await resendTeacherInvite24hCore(
        {
          adminUid: request.auth?.uid,
          uid: typeof data.uid === "string" ? data.uid : "",
          origin: typeof data.origin === "string" ? data.origin : undefined,
          locale: typeof data.locale === "string" ? data.locale : undefined,
        },
        createDeps(),
      );
    } catch (err) {
      throw mapErrorToHttpsError(err);
    }
  },
);

export const validateTeacherInviteToken = onCall(
  CALLABLE_OPTIONS,
  async (request) => {
    try {
      const data = (request.data ?? {}) as {
        email?: unknown;
        token?: unknown;
      };
      return await validateInviteToken24hCore(
        {
          email: typeof data.email === "string" ? data.email : "",
          token: typeof data.token === "string" ? data.token : "",
        },
        createDeps(),
      );
    } catch (err) {
      throw mapErrorToHttpsError(err);
    }
  },
);

export const completeTeacherInviteSignup = onCall(
  CALLABLE_OPTIONS,
  async (request) => {
    try {
      const data = (request.data ?? {}) as {
        email?: unknown;
        token?: unknown;
        displayName?: unknown;
        password?: unknown;
        confirmPassword?: unknown;
      };
      return await completeInviteSignup24hCore(
        {
          email: typeof data.email === "string" ? data.email : "",
          token: typeof data.token === "string" ? data.token : "",
          displayName:
            typeof data.displayName === "string" ? data.displayName : "",
          password: typeof data.password === "string" ? data.password : "",
          confirmPassword:
            typeof data.confirmPassword === "string" ? data.confirmPassword : "",
        },
        createDeps(),
      );
    } catch (err) {
      throw mapErrorToHttpsError(err);
    }
  },
);

export const setTeacherActive24h = onCall(CALLABLE_OPTIONS, async (request) => {
  try {
    const data = (request.data ?? {}) as {
      uid?: unknown;
      active?: unknown;
    };
    await setTeacherActive24hCore(
      {
        adminUid: request.auth?.uid,
        uid: typeof data.uid === "string" ? data.uid : "",
        active: Boolean(data.active),
      },
      createDeps(),
    );
    return { ok: true };
  } catch (err) {
    throw mapErrorToHttpsError(err);
  }
});

export const deleteTeacherAccount = onCall(CALLABLE_OPTIONS, async (request) => {
  try {
    const data = (request.data ?? {}) as {
      uid?: unknown;
    };
    await deleteTeacherAccountCore(
      {
        adminUid: request.auth?.uid,
        uid: typeof data.uid === "string" ? data.uid : "",
      },
      createDeps(),
    );
    return { ok: true };
  } catch (err) {
    throw mapErrorToHttpsError(err);
  }
});

export { FieldValue };
