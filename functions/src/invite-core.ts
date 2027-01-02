import crypto from "node:crypto";
import {
  resolveInviteLocale,
  type SendInviteEmailInput,
  type SendInviteEmailResult,
} from "./invite-mailer";

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 5 * 60 * 1000;
export const DEFAULT_APP_ORIGIN = "https://aulaplay-web.web.app";

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/i;

export type InviteErrorCode =
  | "unauthenticated"
  | "permission-denied"
  | "invalid-argument"
  | "not-found"
  | "already-exists"
  | "failed-precondition"
  | "resource-exhausted"
  | "deadline-exceeded"
  | "internal";

export class InviteDomainError extends Error {
  readonly code: InviteErrorCode;
  readonly reason?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    code: InviteErrorCode,
    message: string,
    reason?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "InviteDomainError";
    this.code = code;
    this.reason = reason;
    this.details = details;
  }
}

export interface StoredTeacherInviteDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  provider: "google.com" | "password";
  active: boolean;
  onboardingCompleted: boolean;
  createdBy?: string | null;
  invitedAtMs: number | null;
  expiresAtMs: number | null;
  inviteTokenHash: string | null;
  inviteTokenConsumedAtMs: number | null;
  inviteLastSentAtMs: number | null;
  createdAtMs: number;
  lastLoginAtMs: number;
}

export interface AdminTeacherSummary {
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

export interface InviteStoreAdapter {
  isAdmin(uid: string): Promise<boolean>;
  getTeacherByUid(uid: string): Promise<StoredTeacherInviteDoc | null>;
  getTeacherByEmail(email: string): Promise<StoredTeacherInviteDoc | null>;
  saveNewInvitedTeacher(doc: StoredTeacherInviteDoc): Promise<void>;
  updateTeacherInviteFields(
    uid: string,
    patch: Partial<StoredTeacherInviteDoc>,
  ): Promise<void>;
  claimInviteTokenTransaction(input: {
    uid: string;
    token: string;
    nowMs: number;
  }): Promise<StoredTeacherInviteDoc>;
  finalizeTeacherOnboarding(input: {
    uid: string;
    displayName: string;
    nowMs: number;
  }): Promise<void>;
  setTeacherActive(uid: string, active: boolean, nowMs: number): Promise<void>;
  deleteTeacherDoc(uid: string): Promise<void>;
  markAuthorRemoved?(uid: string, nowMs: number): Promise<void>;
  anonymizeTeacherPublications?(uid: string): Promise<number>;
  deleteTeacherSubcollections?(
    uid: string,
    subcollections: readonly string[],
  ): Promise<number>;
}

export const TEACHER_SUBCOLLECTIONS = [
  "decks",
  "sessions",
  "preferences",
] as const;

export interface AuthAdminAdapter {
  createUser(input: {
    email: string;
    password: string;
    emailVerified: boolean;
  }): Promise<{ uid: string }>;
  getUserByEmail(email: string): Promise<{ uid: string } | null>;
  updateUser(
    uid: string,
    input: {
      displayName?: string;
      password?: string;
      emailVerified?: boolean;
      disabled?: boolean;
    },
  ): Promise<void>;
  createCustomToken(uid: string): Promise<string>;
  deleteUser(uid: string): Promise<void>;
}

export interface MailerAdapter {
  sendInviteEmail(input: SendInviteEmailInput): Promise<SendInviteEmailResult>;
}

export interface InviteCoreDeps {
  store: InviteStoreAdapter;
  auth: AuthAdminAdapter;
  mailer: MailerAdapter;
  now?: () => number;
  defaultOrigin?: string;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidInviteEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= 320 && BASIC_EMAIL_PATTERN.test(email);
}

/**
 * Generates an opaque single-use invite token (>= 256 bits of entropy).
 */
export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * Generates an ephemeral cryptographically random password used only when
 * pre-provisioning Firebase Auth accounts before invite completion.
 */
export function generateEphemeralAuthPassword(): string {
  return `Aa1!${crypto.randomBytes(24).toString("base64url")}`;
}

export function hashInviteToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Compares a plaintext token with a stored SHA-256 hex digest in constant time.
 */
export function constantTimeTokenMatch(
  plaintextToken: string,
  expectedHashHex: string | null | undefined,
): boolean {
  const token = plaintextToken.trim();
  const hashHex = (expectedHashHex ?? "").trim();
  if (!token || !SHA256_HEX_PATTERN.test(hashHex)) {
    return false;
  }
  const actualBuf = crypto.createHash("sha256").update(token, "utf8").digest();
  const expectedBuf = Buffer.from(hashHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sanitizeInviteOrigin(
  rawOrigin?: string,
  fallbackOrigin: string = DEFAULT_APP_ORIGIN,
): string {
  const cleanFallback = fallbackOrigin.replace(/\/+$/, "");
  const candidate = (rawOrigin ?? "").trim();
  if (!candidate) {
    return cleanFallback;
  }
  try {
    const parsed = new URL(candidate);
    const parsedOrigin = parsed.origin.replace(/\/+$/, "");
    let fallbackOriginNormalized = "";
    try {
      fallbackOriginNormalized = new URL(cleanFallback).origin.replace(/\/+$/, "");
    } catch {
      fallbackOriginNormalized = "";
    }
    const host = parsed.hostname.toLowerCase();
    const isAllowedLocal =
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (host === "localhost" || host === "127.0.0.1");
    const isAllowedFirebase =
      parsed.protocol === "https:" &&
      (host === "aulaplay-web.web.app" ||
        host === "aulaplay-web.firebaseapp.com" ||
        host.endsWith(".web.app") ||
        host.endsWith(".firebaseapp.com"));
    const isConfiguredFallback =
      Boolean(fallbackOriginNormalized) && parsedOrigin === fallbackOriginNormalized;
    if (isAllowedLocal || isAllowedFirebase || isConfiguredFallback) {
      return parsedOrigin;
    }
  } catch {
    // Fall back to canonical origin
  }
  return cleanFallback;
}

export function buildInviteUrl(input: {
  origin?: string;
  defaultOrigin?: string;
  email: string;
  token: string;
  locale?: string;
}): string {
  const baseOrigin = sanitizeInviteOrigin(input.origin, input.defaultOrigin);
  const url = new URL(`${baseOrigin}/concluir-cadastro`);
  url.searchParams.set("email", normalizeEmail(input.email));
  url.searchParams.set("token", input.token);
  url.searchParams.set("lang", resolveInviteLocale(input.locale));
  return url.toString();
}

export function toAdminTeacherSummary(
  doc: StoredTeacherInviteDoc,
): AdminTeacherSummary {
  return {
    uid: doc.uid,
    email: doc.email,
    displayName: doc.displayName,
    active: doc.active,
    provider: doc.provider,
    onboardingCompleted: doc.onboardingCompleted,
    invitedAtIso:
      doc.invitedAtMs !== null ? new Date(doc.invitedAtMs).toISOString() : null,
    expiresAtIso:
      doc.expiresAtMs !== null ? new Date(doc.expiresAtMs).toISOString() : null,
    inviteLastSentAtIso:
      doc.inviteLastSentAtMs !== null
        ? new Date(doc.inviteLastSentAtMs).toISOString()
        : null,
    createdAtIso: new Date(doc.createdAtMs).toISOString(),
  };
}

async function assertCallerIsAdmin(
  store: InviteStoreAdapter,
  adminUid: string | undefined,
): Promise<string> {
  if (!adminUid) {
    throw new InviteDomainError(
      "unauthenticated",
      "Autenticação obrigatória para gerenciar convites.",
      "unauthenticated",
    );
  }
  const ok = await store.isAdmin(adminUid);
  if (!ok) {
    throw new InviteDomainError(
      "permission-denied",
      "Apenas administradores podem executar esta operação.",
      "permission_denied",
    );
  }
  return adminUid;
}

async function tryDeliverInviteEmail(
  mailer: MailerAdapter,
  input: { to: string; inviteLink: string; locale?: string },
): Promise<SendInviteEmailResult> {
  try {
    return await mailer.sendInviteEmail(input);
  } catch {
    return {
      sent: false,
      provider: "none",
      reason: "delivery_failed",
    };
  }
}

export type InviteTeacherCoreResult =
  | {
      status: "invited";
      teacher: AdminTeacherSummary;
      inviteLink: string;
      emailSent: boolean;
      emailProvider: SendInviteEmailResult["provider"];
    }
  | { status: "already_pending"; teacher: AdminTeacherSummary }
  | { status: "already_completed"; teacher: AdminTeacherSummary | null };

export async function inviteTeacher24hCore(
  input: {
    adminUid: string | undefined;
    email: string;
    origin?: string;
    locale?: string;
  },
  deps: InviteCoreDeps,
): Promise<InviteTeacherCoreResult> {
  const adminUid = await assertCallerIsAdmin(deps.store, input.adminUid);
  const cleanEmail = normalizeEmail(input.email ?? "");
  if (!isValidInviteEmail(cleanEmail)) {
    throw new InviteDomainError(
      "invalid-argument",
      "Informe um e-mail válido para o professor.",
      "invalid_email",
    );
  }

  const existing = await deps.store.getTeacherByEmail(cleanEmail);
  if (existing) {
    return existing.onboardingCompleted
      ? { status: "already_completed", teacher: toAdminTeacherSummary(existing) }
      : { status: "already_pending", teacher: toAdminTeacherSummary(existing) };
  }

  const existingAuthUser = await deps.auth.getUserByEmail(cleanEmail);
  if (existingAuthUser) {
    const byUid = await deps.store.getTeacherByUid(existingAuthUser.uid);
    if (byUid) {
      return byUid.onboardingCompleted
        ? { status: "already_completed", teacher: toAdminTeacherSummary(byUid) }
        : { status: "already_pending", teacher: toAdminTeacherSummary(byUid) };
    }
    return { status: "already_completed", teacher: null };
  }

  const nowMs = (deps.now ?? Date.now)();
  const expiresAtMs = nowMs + INVITE_TTL_MS;
  const rawToken = generateInviteToken();
  const inviteTokenHash = hashInviteToken(rawToken);

  const createdAuth = await deps.auth.createUser({
    email: cleanEmail,
    password: generateEphemeralAuthPassword(),
    emailVerified: false,
  });

  const teacherDoc: StoredTeacherInviteDoc = {
    uid: createdAuth.uid,
    email: cleanEmail,
    displayName: "",
    photoURL: null,
    provider: "password",
    active: true,
    onboardingCompleted: false,
    createdBy: adminUid,
    invitedAtMs: nowMs,
    expiresAtMs,
    inviteTokenHash,
    inviteTokenConsumedAtMs: null,
    inviteLastSentAtMs: nowMs,
    createdAtMs: nowMs,
    lastLoginAtMs: nowMs,
  };

  await deps.store.saveNewInvitedTeacher(teacherDoc);

  const inviteLink = buildInviteUrl({
    origin: input.origin,
    defaultOrigin: deps.defaultOrigin,
    email: cleanEmail,
    token: rawToken,
    locale: input.locale,
  });

  const mailResult = await tryDeliverInviteEmail(deps.mailer, {
    to: cleanEmail,
    inviteLink,
    locale: input.locale,
  });

  return {
    status: "invited",
    teacher: toAdminTeacherSummary(teacherDoc),
    inviteLink,
    emailSent: mailResult.sent,
    emailProvider: mailResult.provider,
  };
}

export async function resendTeacherInvite24hCore(
  input: {
    adminUid: string | undefined;
    uid: string;
    origin?: string;
    locale?: string;
  },
  deps: InviteCoreDeps,
): Promise<{
  teacher: AdminTeacherSummary;
  inviteLink: string;
  emailSent: boolean;
  emailProvider: SendInviteEmailResult["provider"];
}> {
  await assertCallerIsAdmin(deps.store, input.adminUid);
  const uid = (input.uid ?? "").trim();
  if (!uid) {
    throw new InviteDomainError(
      "invalid-argument",
      "UID do professor é obrigatório.",
      "uid_required",
    );
  }

  const existing = await deps.store.getTeacherByUid(uid);
  if (!existing) {
    throw new InviteDomainError(
      "not-found",
      "Professor não encontrado.",
      "teacher_not_found",
    );
  }
  if (existing.onboardingCompleted) {
    throw new InviteDomainError(
      "failed-precondition",
      "Este professor já concluiu o cadastro e não precisa de reenvio.",
      "already_completed",
    );
  }
  if (!isValidInviteEmail(existing.email)) {
    throw new InviteDomainError(
      "invalid-argument",
      "O registro do professor não possui um e-mail válido.",
      "invalid_email",
    );
  }

  const nowMs = (deps.now ?? Date.now)();
  if (
    existing.inviteLastSentAtMs !== null &&
    nowMs - existing.inviteLastSentAtMs < RESEND_COOLDOWN_MS
  ) {
    const remainingSec = Math.max(
      1,
      Math.ceil((RESEND_COOLDOWN_MS - (nowMs - existing.inviteLastSentAtMs)) / 1000),
    );
    const retryMinutes = Math.ceil(remainingSec / 60);
    throw new InviteDomainError(
      "resource-exhausted",
      `Aguarde ${retryMinutes} min antes de reenviar o convite para este e-mail.`,
      "resend_rate_limited",
      { retryMinutes },
    );
  }

  const rawToken = generateInviteToken();
  const inviteTokenHash = hashInviteToken(rawToken);
  const expiresAtMs = nowMs + INVITE_TTL_MS;

  await deps.store.updateTeacherInviteFields(uid, {
    invitedAtMs: nowMs,
    expiresAtMs,
    inviteTokenHash,
    inviteTokenConsumedAtMs: null,
    inviteLastSentAtMs: nowMs,
  });

  const updatedDoc: StoredTeacherInviteDoc = {
    ...existing,
    invitedAtMs: nowMs,
    expiresAtMs,
    inviteTokenHash,
    inviteTokenConsumedAtMs: null,
    inviteLastSentAtMs: nowMs,
  };

  const inviteLink = buildInviteUrl({
    origin: input.origin,
    defaultOrigin: deps.defaultOrigin,
    email: existing.email,
    token: rawToken,
    locale: input.locale,
  });

  const mailResult = await tryDeliverInviteEmail(deps.mailer, {
    to: existing.email,
    inviteLink,
    locale: input.locale,
  });

  return {
    teacher: toAdminTeacherSummary(updatedDoc),
    inviteLink,
    emailSent: mailResult.sent,
    emailProvider: mailResult.provider,
  };
}

export type ValidateInviteTokenResult =
  | {
      valid: true;
      emailHint: string;
      expiresAtIso: string;
    }
  | {
      valid: false;
      reason: "invalid" | "expired" | "consumed" | "disabled";
    };

export async function validateInviteToken24hCore(
  input: {
    email: string;
    token: string;
  },
  deps: Pick<InviteCoreDeps, "store" | "now">,
): Promise<ValidateInviteTokenResult> {
  const cleanEmail = normalizeEmail(input.email ?? "");
  const token = (input.token ?? "").trim();
  if (!isValidInviteEmail(cleanEmail) || !token) {
    return { valid: false, reason: "invalid" };
  }

  const teacher = await deps.store.getTeacherByEmail(cleanEmail);
  if (!teacher) {
    return { valid: false, reason: "invalid" };
  }

  if (!teacher.active) {
    return { valid: false, reason: "disabled" };
  }

  if (teacher.onboardingCompleted || teacher.inviteTokenConsumedAtMs !== null) {
    return { valid: false, reason: "consumed" };
  }

  if (!constantTimeTokenMatch(token, teacher.inviteTokenHash)) {
    return { valid: false, reason: "invalid" };
  }

  const nowMs = (deps.now ?? Date.now)();
  if (teacher.expiresAtMs === null || nowMs > teacher.expiresAtMs) {
    return { valid: false, reason: "expired" };
  }

  return {
    valid: true,
    emailHint: teacher.email,
    expiresAtIso: new Date(teacher.expiresAtMs).toISOString(),
  };
}

export async function completeInviteSignup24hCore(
  input: {
    email: string;
    token: string;
    displayName: string;
    password: string;
    confirmPassword: string;
  },
  deps: Pick<InviteCoreDeps, "store" | "auth" | "now">,
): Promise<{
  uid: string;
  email: string;
  displayName: string;
  customToken: string;
}> {
  const cleanEmail = normalizeEmail(input.email ?? "");
  const token = (input.token ?? "").trim();
  const cleanName = (input.displayName ?? "").trim();
  const password = input.password ?? "";
  const confirmPassword = input.confirmPassword ?? "";

  if (!isValidInviteEmail(cleanEmail)) {
    throw new InviteDomainError("invalid-argument", "invalid_email", "invalid_email");
  }
  if (cleanName.length < 2 || cleanName.length > 120) {
    throw new InviteDomainError("invalid-argument", "invalid_name", "invalid_name");
  }
  if (password.length < 6) {
    throw new InviteDomainError("invalid-argument", "weak_password", "weak_password");
  }
  if (password !== confirmPassword) {
    throw new InviteDomainError(
      "invalid-argument",
      "password_mismatch",
      "password_mismatch",
    );
  }
  if (!token) {
    throw new InviteDomainError(
      "invalid-argument",
      "Token de convite inválido.",
      "invite_invalid",
    );
  }

  const teacher = await deps.store.getTeacherByEmail(cleanEmail);
  if (!teacher) {
    throw new InviteDomainError(
      "permission-denied",
      "Convite inválido ou expirado.",
      "invite_invalid",
    );
  }

  const nowMs = (deps.now ?? Date.now)();
  await deps.store.claimInviteTokenTransaction({
    uid: teacher.uid,
    token,
    nowMs,
  });

  await deps.auth.updateUser(teacher.uid, {
    displayName: cleanName,
    password,
    emailVerified: true,
    disabled: false,
  });

  await deps.store.finalizeTeacherOnboarding({
    uid: teacher.uid,
    displayName: cleanName,
    nowMs,
  });

  const customToken = await deps.auth.createCustomToken(teacher.uid);
  return {
    uid: teacher.uid,
    email: teacher.email,
    displayName: cleanName,
    customToken,
  };
}

export async function setTeacherActive24hCore(
  input: {
    adminUid: string | undefined;
    uid: string;
    active: boolean;
  },
  deps: Pick<InviteCoreDeps, "store" | "auth" | "now">,
): Promise<void> {
  await assertCallerIsAdmin(deps.store, input.adminUid);
  const uid = (input.uid ?? "").trim();
  if (!uid) {
    throw new InviteDomainError(
      "invalid-argument",
      "UID do professor é obrigatório.",
      "uid_required",
    );
  }
  const existing = await deps.store.getTeacherByUid(uid);
  if (!existing) {
    throw new InviteDomainError(
      "not-found",
      "Professor não encontrado.",
      "teacher_not_found",
    );
  }

  const nowMs = (deps.now ?? Date.now)();
  await deps.auth.updateUser(uid, { disabled: !input.active });
  await deps.store.setTeacherActive(uid, input.active, nowMs);
}

export async function deleteTeacherAccountCore(
  input: {
    adminUid: string | undefined;
    uid: string;
  },
  deps: Pick<InviteCoreDeps, "store" | "auth" | "now">,
): Promise<{ anonymizedPublications: number; deletedSubcollectionDocs: number }> {
  const adminUid = await assertCallerIsAdmin(deps.store, input.adminUid);
  const uid = (input.uid ?? "").trim();
  if (!uid) {
    throw new InviteDomainError(
      "invalid-argument",
      "UID do professor é obrigatório.",
      "uid_required",
    );
  }
  if (uid === adminUid) {
    throw new InviteDomainError(
      "invalid-argument",
      "Você não pode excluir a própria conta administrativa em uso.",
      "cannot_delete_self",
    );
  }

  const nowMs = (deps.now ?? Date.now)();

  // 1. Mark author removed first so concurrent publishes cannot restore the name.
  if (deps.store.markAuthorRemoved) {
    await deps.store.markAuthorRemoved(uid, nowMs);
  }

  // 2. Anonymize authorName / originalAuthorName across school publications.
  const anonymizedPublications = deps.store.anonymizeTeacherPublications
    ? await deps.store.anonymizeTeacherPublications(uid)
    : 0;

  // 3. Recursively remove teacher subcollections (decks, sessions, preferences).
  const deletedSubcollectionDocs = deps.store.deleteTeacherSubcollections
    ? await deps.store.deleteTeacherSubcollections(uid, TEACHER_SUBCOLLECTIONS)
    : 0;

  // 4. Delete teacher root doc and Firebase Auth user.
  await deps.store.deleteTeacherDoc(uid);
  await deps.auth.deleteUser(uid);

  return { anonymizedPublications, deletedSubcollectionDocs };
}
