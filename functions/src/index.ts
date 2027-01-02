import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  getFirestore,
  Timestamp,
  type CollectionReference,
  type DocumentData,
} from "firebase-admin/firestore";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  handleAiProxyRequest,
  type AiProxyAuthAdapter,
  type AiProxyStoreAdapter,
  type StoredAiKeyDoc,
  type StoredSchoolQuotaDoc,
} from "./ai-proxy-core";
import {
  cleanupExpiredLiveRoomsCore,
  type CleanupStoreAdapter,
} from "./cleanup-core";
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

const REGION = "us-central1";
const BATCH_DELETE_SIZE = 400;

function timestampToMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === "function") {
      return fn.call(value) as number;
    }
  }
  return null;
}

async function deleteCollectionInBatches(
  colRef: CollectionReference,
  batchSize: number = BATCH_DELETE_SIZE,
): Promise<number> {
  const db = getFirestore();
  let deleted = 0;
  while (true) {
    const snap = await colRef.limit(batchSize).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    deleted += snap.size;
    if (snap.size < batchSize) break;
  }
  return deleted;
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

function mapAiKeySnapshot(keyId: string, data: DocumentData): StoredAiKeyDoc {
  return {
    keyId: typeof data.keyId === "string" ? data.keyId : keyId,
    label: typeof data.label === "string" ? data.label : "",
    provider: data.provider === "nvidia_nim" ? "nvidia_nim" : "gemini",
    model: typeof data.model === "string" ? data.model : "",
    apiKey: typeof data.apiKey === "string" ? data.apiKey : "",
    scope:
      data.scope === "school"
        ? "school"
        : data.scope === "teacher"
          ? "teacher"
          : "all_teachers",
    assignedToUid:
      typeof data.assignedToUid === "string" ? data.assignedToUid : null,
    schoolId: typeof data.schoolId === "string" ? data.schoolId : null,
    active: data.active === true,
    isFallback: data.isFallback === true,
    updatedAtMs: timestampToMs(data.updatedAt) ?? 0,
  };
}

function mapSchoolQuotaSnapshot(
  schoolId: string,
  data: DocumentData,
): StoredSchoolQuotaDoc {
  const rawLimit = data.monthlyAiLimitUses;
  const monthlyAiLimitUses =
    typeof rawLimit === "number" && Number.isInteger(rawLimit) && rawLimit >= 1
      ? rawLimit
      : null;
  const rawImageLimit = data.monthlyAiImageLimit;
  const monthlyAiImageLimit =
    typeof rawImageLimit === "number" &&
    Number.isInteger(rawImageLimit) &&
    rawImageLimit >= 1
      ? rawImageLimit
      : null;
  return {
    schoolId,
    name: typeof data.name === "string" ? data.name : schoolId,
    active: data.active !== false,
    monthlyAiLimitUses,
    enforceMonthlyAiHardLimit: data.enforceMonthlyAiHardLimit === true,
    allowAiRasterImages: data.allowAiRasterImages === true,
    monthlyAiImageLimit,
    aiRasterModel:
      typeof data.aiRasterModel === "string" ? data.aiRasterModel : null,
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
    async markAuthorRemoved(uid, nowMs) {
      await db.collection("removedAuthors").doc(uid).set({
        uid,
        removedAt: Timestamp.fromMillis(nowMs),
      });
    },
    async anonymizeTeacherPublications(uid) {
      let updatedCount = 0;
      const schoolPageSize = 50;
      let cursor: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      while (true) {
        let schoolsQuery = db
          .collection("schools")
          .orderBy("nameKey")
          .limit(schoolPageSize);
        if (cursor) {
          schoolsQuery = schoolsQuery.startAfter(cursor);
        }
        const schoolsSnap = await schoolsQuery.get();
        if (schoolsSnap.empty) break;

        for (const schoolDoc of schoolsSnap.docs) {
          const pubsRef = schoolDoc.ref.collection("publications");
          const pairs = [
            ["authorUid", "authorName"],
            ["originalAuthorUid", "originalAuthorName"],
          ] as const;

          for (const [uidField, nameField] of pairs) {
            let pubCursor: FirebaseFirestore.QueryDocumentSnapshot | null = null;
            while (true) {
              let pubQuery = pubsRef
                .where(uidField, "==", uid)
                .limit(BATCH_DELETE_SIZE);
              if (pubCursor) {
                pubQuery = pubQuery.startAfter(pubCursor);
              }
              const pubSnap = await pubQuery.get();
              if (pubSnap.empty) break;

              const batch = db.batch();
              let batchOps = 0;
              for (const pubDoc of pubSnap.docs) {
                if (pubDoc.data()[nameField] !== null) {
                  batch.update(pubDoc.ref, { [nameField]: null });
                  batchOps += 1;
                }
              }
              if (batchOps > 0) {
                await batch.commit();
                updatedCount += batchOps;
              }
              if (pubSnap.size < BATCH_DELETE_SIZE) break;
              pubCursor = pubSnap.docs[pubSnap.docs.length - 1] ?? null;
            }
          }
        }

        if (schoolsSnap.size < schoolPageSize) break;
        cursor = schoolsSnap.docs[schoolsSnap.docs.length - 1] ?? null;
      }
      return updatedCount;
    },
    async deleteTeacherSubcollections(uid, subcollections) {
      let totalDeleted = 0;
      const teacherRef = db.collection("teachers").doc(uid);
      for (const name of subcollections) {
        totalDeleted += await deleteCollectionInBatches(
          teacherRef.collection(name),
          BATCH_DELETE_SIZE,
        );
      }
      return totalDeleted;
    },
  };
}

function createAiProxyStore(): AiProxyStoreAdapter {
  const db = getFirestore();
  return {
    async getTeacherProfile(uid) {
      const snap = await db.collection("teachers").doc(uid).get();
      if (!snap.exists) return null;
      const data = snap.data() ?? {};
      const schoolIds = Array.isArray(data.schoolIds)
        ? data.schoolIds.filter((s): s is string => typeof s === "string" && s.length > 0)
        : [];
      return {
        uid,
        active: data.active !== false,
        schoolIds,
      };
    },
    async getSchoolsByIds(schoolIds) {
      if (schoolIds.length === 0) return [];
      const unique = [...new Set(schoolIds)].slice(0, 10);
      const refs = unique.map((id) => db.collection("schools").doc(id));
      const snaps = await db.getAll(...refs);
      const out: StoredSchoolQuotaDoc[] = [];
      for (const snap of snaps) {
        if (snap.exists) {
          out.push(mapSchoolQuotaSnapshot(snap.id, snap.data() ?? {}));
        }
      }
      return out;
    },
    async listActiveKeysForTeacher(uid) {
      const snap = await db
        .collection("aiKeys")
        .where("active", "==", true)
        .where("scope", "==", "teacher")
        .where("assignedToUid", "==", uid)
        .limit(10)
        .get();
      return snap.docs.map((d) => mapAiKeySnapshot(d.id, d.data()));
    },
    async listActiveKeysForSchool(schoolId) {
      const snap = await db
        .collection("aiKeys")
        .where("active", "==", true)
        .where("scope", "==", "school")
        .where("schoolId", "==", schoolId)
        .limit(10)
        .get();
      return snap.docs.map((d) => mapAiKeySnapshot(d.id, d.data()));
    },
    async listActiveGeneralKeys() {
      const snap = await db
        .collection("aiKeys")
        .where("active", "==", true)
        .where("scope", "==", "all_teachers")
        .limit(10)
        .get();
      return snap.docs.map((d) => mapAiKeySnapshot(d.id, d.data()));
    },
    async countSchoolMonthlyUses(schoolId, month) {
      const agg = await db
        .collection("aiUsage")
        .where("month", "==", month)
        .where("schoolId", "==", schoolId)
        .count()
        .get();
      return agg.data().count;
    },
    async countSchoolMonthlyImageUses(schoolId, month) {
      const agg = await db
        .collection("aiUsage")
        .where("month", "==", month)
        .where("schoolId", "==", schoolId)
        .where("usageType", "==", "generate_image_raster")
        .count()
        .get();
      return agg.data().count;
    },
    async recordAiUsage(input) {
      await db.collection("aiUsage").doc(input.usageId).set({
        usageId: input.usageId,
        month: input.month,
        schoolId: input.scopeType === "school" ? input.schoolId : null,
        scopeType: input.scopeType,
        teacherUid: input.teacherUid,
        keyId: input.keyId,
        provider: input.provider,
        model: input.model,
        usageType: input.usageType,
        uses: 1,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        createdAt: FieldValue.serverTimestamp(),
      });
    },
  };
}

function createAiProxyAuth(): AiProxyAuthAdapter {
  const auth = getAuth();
  return {
    async verifyIdToken(token: string) {
      const decoded = await auth.verifyIdToken(token, true);
      return { uid: decoded.uid, email: decoded.email };
    },
  };
}

function createCleanupStore(): CleanupStoreAdapter {
  const db = getFirestore();
  return {
    async listExpiredLiveRoomPins(cutoffMs, limitCount) {
      const snap = await db
        .collection("liveRooms")
        .where("expiresAt", "<", Timestamp.fromMillis(cutoffMs))
        .limit(limitCount)
        .get();
      return snap.docs.map((d) => d.id);
    },
    async deleteLiveRoomWithSubcollections(pin, subcollections) {
      const roomRef = db.collection("liveRooms").doc(pin);
      for (const name of subcollections) {
        await deleteCollectionInBatches(
          roomRef.collection(name),
          BATCH_DELETE_SIZE,
        );
      }
      await roomRef.delete();
    },
    async listExpiredPublicRoomPins(cutoffMs, limitCount) {
      const snap = await db
        .collection("publicRooms")
        .where("expiresAt", "<", Timestamp.fromMillis(cutoffMs))
        .limit(limitCount)
        .get();
      return snap.docs.map((d) => d.id);
    },
    async deletePublicRoom(pin) {
      await db.collection("publicRooms").doc(pin).delete();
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
  region: REGION,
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
    const result = await deleteTeacherAccountCore(
      {
        adminUid: request.auth?.uid,
        uid: typeof data.uid === "string" ? data.uid : "",
      },
      createDeps(),
    );
    return { ok: true, ...result };
  } catch (err) {
    throw mapErrorToHttpsError(err);
  }
});

export const aiGenerateProxy = onRequest(
  {
    region: REGION,
    cors: true,
    maxInstances: 20,
    timeoutSeconds: 60,
  },
  async (req, res) => {
    const parsedRate = Number(process.env.AI_PROXY_RATE_LIMIT_PER_HOUR ?? "");
    const rateLimitPerHour =
      Number.isInteger(parsedRate) && parsedRate > 0 ? parsedRate : undefined;
    const rawBodyByteLength = req.rawBody ? req.rawBody.byteLength : undefined;

    const result = await handleAiProxyRequest(
      {
        method: req.method,
        authorizationHeader:
          typeof req.headers.authorization === "string"
            ? req.headers.authorization
            : undefined,
        rawBodyByteLength,
        body: req.body,
      },
      {
        store: createAiProxyStore(),
        auth: createAiProxyAuth(),
        rateLimitPerHour,
      },
    );

    if (result.headers) {
      for (const [header, value] of Object.entries(result.headers)) {
        res.setHeader(header, value);
      }
    }
    if (result.status === 204) {
      res.status(204).end();
      return;
    }
    res.status(result.status).json(result.body);
  },
);

export const cleanupExpiredLiveRooms = onSchedule(
  {
    region: REGION,
    schedule: "every 24 hours",
    timeoutSeconds: 300,
  },
  async () => {
    await cleanupExpiredLiveRoomsCore(createCleanupStore());
  },
);

export { FieldValue };
