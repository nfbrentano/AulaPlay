import { describe, expect, it, vi } from "vitest";
import {
  completeInviteSignup24hCore,
  constantTimeTokenMatch,
  deleteTeacherAccountCore,
  hashInviteToken,
  INVITE_TTL_MS,
  InviteDomainError,
  inviteTeacher24hCore,
  RESEND_COOLDOWN_MS,
  resendTeacherInvite24hCore,
  setTeacherActive24hCore,
  validateInviteToken24hCore,
  type AuthAdminAdapter,
  type InviteStoreAdapter,
  type StoredTeacherInviteDoc,
} from "../invite-core";
import { buildInviteEmailMessage, sendInviteEmailWithEnv } from "../invite-mailer";

function createInMemoryHarness(initialAdmins: string[] = ["admin_1"]) {
  const admins = new Set(initialAdmins);
  const docs = new Map<string, StoredTeacherInviteDoc>();
  const authUsers = new Map<
    string,
    {
      uid: string;
      email: string;
      password: string;
      displayName?: string;
      emailVerified: boolean;
      disabled: boolean;
    }
  >();
  let uidCounter = 1;
  let currentNowMs = Date.UTC(2026, 11, 22, 12, 0, 0);
  const sentEmails: Array<{ to: string; inviteLink: string; locale?: string }> = [];

  const store: InviteStoreAdapter = {
    async isAdmin(uid) {
      return admins.has(uid);
    },
    async getTeacherByUid(uid) {
      const doc = docs.get(uid);
      return doc ? { ...doc } : null;
    },
    async getTeacherByEmail(email) {
      for (const doc of docs.values()) {
        if (doc.email === email) return { ...doc };
      }
      return null;
    },
    async saveNewInvitedTeacher(doc) {
      docs.set(doc.uid, { ...doc });
    },
    async updateTeacherInviteFields(uid, patch) {
      const existing = docs.get(uid);
      if (!existing) throw new Error("Missing doc");
      docs.set(uid, { ...existing, ...patch });
    },
    async claimInviteTokenTransaction({ uid, token, nowMs }) {
      const current = docs.get(uid);
      if (!current) {
        throw new InviteDomainError("permission-denied", "Invalid", "invite_invalid");
      }
      if (!current.active) {
        throw new InviteDomainError("permission-denied", "Disabled", "teacher_disabled");
      }
      if (current.onboardingCompleted || current.inviteTokenConsumedAtMs !== null) {
        throw new InviteDomainError("failed-precondition", "Consumed", "invite_consumed");
      }
      if (!constantTimeTokenMatch(token, current.inviteTokenHash)) {
        throw new InviteDomainError("permission-denied", "Invalid", "invite_invalid");
      }
      if (current.expiresAtMs === null || nowMs > current.expiresAtMs) {
        throw new InviteDomainError("deadline-exceeded", "Expired", "invite_expired");
      }
      const next: StoredTeacherInviteDoc = {
        ...current,
        inviteTokenHash: null,
        inviteTokenConsumedAtMs: nowMs,
      };
      docs.set(uid, next);
      return { ...current };
    },
    async finalizeTeacherOnboarding({ uid, displayName, nowMs }) {
      const existing = docs.get(uid);
      if (!existing) throw new Error("Missing doc");
      docs.set(uid, {
        ...existing,
        displayName,
        onboardingCompleted: true,
        lastLoginAtMs: nowMs,
      });
    },
    async setTeacherActive(uid, active, nowMs) {
      const existing = docs.get(uid);
      if (!existing) throw new Error("Missing doc");
      docs.set(uid, { ...existing, active, lastLoginAtMs: nowMs });
    },
    async deleteTeacherDoc(uid) {
      docs.delete(uid);
    },
  };

  const auth: AuthAdminAdapter = {
    async createUser(input) {
      const uid = `uid_t_${uidCounter++}`;
      authUsers.set(uid, {
        uid,
        email: input.email,
        password: input.password,
        emailVerified: input.emailVerified,
        disabled: false,
      });
      return { uid };
    },
    async getUserByEmail(email) {
      for (const user of authUsers.values()) {
        if (user.email === email) return { uid: user.uid };
      }
      return null;
    },
    async updateUser(uid, input) {
      const user = authUsers.get(uid);
      if (!user) throw new Error("auth/user-not-found");
      if (input.displayName !== undefined) user.displayName = input.displayName;
      if (input.password !== undefined) user.password = input.password;
      if (input.emailVerified !== undefined) user.emailVerified = input.emailVerified;
      if (input.disabled !== undefined) user.disabled = input.disabled;
    },
    async createCustomToken(uid) {
      return `custom-token:${uid}`;
    },
    async deleteUser(uid) {
      authUsers.delete(uid);
    },
  };

  const mailer = {
    async sendInviteEmail(input: { to: string; inviteLink: string; locale?: string }) {
      sentEmails.push(input);
      return { sent: true as const, provider: "resend" as const };
    },
  };

  return {
    docs,
    authUsers,
    sentEmails,
    getNow: () => currentNowMs,
    advanceMs: (deltaMs: number) => {
      currentNowMs += deltaMs;
    },
    deps: {
      store,
      auth,
      mailer,
      now: () => currentNowMs,
    },
  };
}

describe("24h Teacher Invite Cloud Functions core", () => {
  it("CT01: creates 24h invite window, hashes opaque token, builds link without exposing hash", async () => {
    const h = createInMemoryHarness();
    const res = await inviteTeacher24hCore(
      {
        adminUid: "admin_1",
        email: " Prof.Ana@Escola.EDU.BR ",
        origin: "https://aulaplay-web.web.app/",
        locale: "pt-BR",
      },
      h.deps,
    );

    expect(res.status).toBe("invited");
    if (res.status !== "invited") return;

    const saved = h.docs.get(res.teacher.uid)!;
    expect(saved.email).toBe("prof.ana@escola.edu.br");
    expect(saved.onboardingCompleted).toBe(false);
    expect(saved.expiresAtMs! - saved.invitedAtMs!).toBe(INVITE_TTL_MS);

    const parsed = new URL(res.inviteLink);
    expect(parsed.origin).toBe("https://aulaplay-web.web.app");
    expect(parsed.pathname).toBe("/concluir-cadastro");
    expect(parsed.searchParams.get("lang")).toMatch(/^(pt-BR|en-US)$/);
    const rawToken = parsed.searchParams.get("token")!;
    expect(rawToken.length).toBeGreaterThanOrEqual(32);
    expect(saved.inviteTokenHash).toBe(hashInviteToken(rawToken));
    expect(saved.inviteTokenHash).not.toContain(rawToken);
    expect(res.inviteLink).not.toContain(saved.inviteTokenHash!);
    expect(constantTimeTokenMatch(rawToken, saved.inviteTokenHash)).toBe(true);
    expect(constantTimeTokenMatch("wrong-token", saved.inviteTokenHash)).toBe(false);
    expect(h.sentEmails).toHaveLength(1);
  });

  it("CT02 & CT04: validates & completes signup at +23h59, authenticates with customToken, and rejects token replay", async () => {
    const h = createInMemoryHarness();
    const invited = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "docente@escola.br" },
      h.deps,
    );
    if (invited.status !== "invited") throw new Error("Expected invited");
    const rawToken = new URL(invited.inviteLink).searchParams.get("token")!;

    // Advance 23h59m: still inside the 24h window
    h.advanceMs(23 * 60 * 60 * 1000 + 59 * 60 * 1000);

    const validation = await validateInviteToken24hCore(
      { email: "docente@escola.br", token: rawToken },
      h.deps,
    );
    expect(validation).toMatchObject({
      valid: true,
      emailHint: "docente@escola.br",
    });

    const completed = await completeInviteSignup24hCore(
      {
        email: "docente@escola.br",
        token: rawToken,
        displayName: "Prof. Ana Beatriz",
        password: "Password123",
        confirmPassword: "Password123",
      },
      h.deps,
    );

    expect(completed.customToken).toBe(`custom-token:${invited.teacher.uid}`);
    const saved = h.docs.get(invited.teacher.uid)!;
    expect(saved.onboardingCompleted).toBe(true);
    expect(saved.displayName).toBe("Prof. Ana Beatriz");
    expect(saved.inviteTokenHash).toBeNull();
    expect(saved.inviteTokenConsumedAtMs).not.toBeNull();

    const authRecord = h.authUsers.get(invited.teacher.uid)!;
    expect(authRecord.password).toBe("Password123");
    expect(authRecord.displayName).toBe("Prof. Ana Beatriz");
    expect(authRecord.emailVerified).toBe(true);

    // CT04: Single-use enforcement (second validation & submission fail)
    const replayValidation = await validateInviteToken24hCore(
      { email: "docente@escola.br", token: rawToken },
      h.deps,
    );
    expect(replayValidation).toEqual({ valid: false, reason: "consumed" });

    await expect(
      completeInviteSignup24hCore(
        {
          email: "docente@escola.br",
          token: rawToken,
          displayName: "Hacker",
          password: "Password999",
          confirmPassword: "Password999",
        },
        h.deps,
      ),
    ).rejects.toMatchObject({
      code: "failed-precondition",
      reason: "invite_consumed",
    });
  });

  it("CT03: refuses link opened after 24h (+25h) without modifying teacher record", async () => {
    const h = createInMemoryHarness();
    const invited = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "atrasado@escola.br" },
      h.deps,
    );
    if (invited.status !== "invited") throw new Error("Expected invited");
    const rawToken = new URL(invited.inviteLink).searchParams.get("token")!;

    h.advanceMs(25 * 60 * 60 * 1000);

    const validation = await validateInviteToken24hCore(
      { email: "atrasado@escola.br", token: rawToken },
      h.deps,
    );
    expect(validation).toEqual({ valid: false, reason: "expired" });

    await expect(
      completeInviteSignup24hCore(
        {
          email: "atrasado@escola.br",
          token: rawToken,
          displayName: "Prof. Atrasado",
          password: "Password123",
          confirmPassword: "Password123",
        },
        h.deps,
      ),
    ).rejects.toMatchObject({
      code: "deadline-exceeded",
      reason: "invite_expired",
    });

    expect(h.docs.get(invited.teacher.uid)!.onboardingCompleted).toBe(false);
  });

  it("CT05, CT06 & CT10: handles duplicates, 5-minute resend rate limit, and window renewal", async () => {
    const h = createInMemoryHarness();
    const first = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "pendente@escola.br" },
      h.deps,
    );
    if (first.status !== "invited") throw new Error("Expected invited");
    const oldToken = new URL(first.inviteLink).searchParams.get("token")!;

    // Duplicate pending invite returns already_pending without sending extra email
    const dup = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "pendente@escola.br" },
      h.deps,
    );
    expect(dup.status).toBe("already_pending");
    expect(h.sentEmails).toHaveLength(1);

    // CT10: Resend within 5 minutes is blocked
    h.advanceMs(2 * 60 * 1000);
    await expect(
      resendTeacherInvite24hCore(
        { adminUid: "admin_1", uid: first.teacher.uid },
        h.deps,
      ),
    ).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(h.sentEmails).toHaveLength(1);

    // Advance past 5 minutes -> resend regenerates token and shifts expiresAt +24h
    h.advanceMs(RESEND_COOLDOWN_MS);
    const resent = await resendTeacherInvite24hCore(
      { adminUid: "admin_1", uid: first.teacher.uid, locale: "en-US" },
      h.deps,
    );
    const newToken = new URL(resent.inviteLink).searchParams.get("token")!;
    expect(newToken).not.toBe(oldToken);
    expect(new URL(resent.inviteLink).searchParams.get("lang")).toBe("en-US");
    expect(h.sentEmails).toHaveLength(2);

    // Old token invalidated immediately
    expect(
      await validateInviteToken24hCore(
        { email: "pendente@escola.br", token: oldToken },
        h.deps,
      ),
    ).toEqual({ valid: false, reason: "invalid" });

    // Complete with new token, then verify resend & duplicate invite fail cleanly
    await completeInviteSignup24hCore(
      {
        email: "pendente@escola.br",
        token: newToken,
        displayName: "Prof. Renovado",
        password: "Password123",
        confirmPassword: "Password123",
      },
      h.deps,
    );

    const dupDone = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "pendente@escola.br" },
      h.deps,
    );
    expect(dupDone.status).toBe("already_completed");

    await expect(
      resendTeacherInvite24hCore(
        { adminUid: "admin_1", uid: first.teacher.uid },
        h.deps,
      ),
    ).rejects.toMatchObject({ code: "failed-precondition" });
  });

  it("CT08 & CT11: blocks disabled teacher signup, restores on reactivate, and deletes Auth+Firestore cleanly", async () => {
    const h = createInMemoryHarness();
    const invited = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "desativado@escola.br" },
      h.deps,
    );
    if (invited.status !== "invited") throw new Error("Expected invited");
    const token = new URL(invited.inviteLink).searchParams.get("token")!;

    await setTeacherActive24hCore(
      { adminUid: "admin_1", uid: invited.teacher.uid, active: false },
      h.deps,
    );
    expect(h.authUsers.get(invited.teacher.uid)!.disabled).toBe(true);
    expect(
      await validateInviteToken24hCore(
        { email: "desativado@escola.br", token },
        h.deps,
      ),
    ).toEqual({ valid: false, reason: "disabled" });

    await expect(
      completeInviteSignup24hCore(
        {
          email: "desativado@escola.br",
          token,
          displayName: "Bloqueado",
          password: "Password123",
          confirmPassword: "Password123",
        },
        h.deps,
      ),
    ).rejects.toMatchObject({ code: "permission-denied" });

    // Reactivate allows completion
    await setTeacherActive24hCore(
      { adminUid: "admin_1", uid: invited.teacher.uid, active: true },
      h.deps,
    );
    expect(h.authUsers.get(invited.teacher.uid)!.disabled).toBe(false);
    await completeInviteSignup24hCore(
      {
        email: "desativado@escola.br",
        token,
        displayName: "Reativado",
        password: "Password123",
        confirmPassword: "Password123",
      },
      h.deps,
    );

    // CT11: Delete cleans up both Auth and Firestore
    await deleteTeacherAccountCore(
      { adminUid: "admin_1", uid: invited.teacher.uid },
      h.deps,
    );
    expect(h.docs.has(invited.teacher.uid)).toBe(false);
    expect(h.authUsers.has(invited.teacher.uid)).toBe(false);
  });

  it("enforces admin authorization and bilingual 24h email templates with safe mailer fallback", async () => {
    const h = createInMemoryHarness(["admin_1"]);
    await expect(
      inviteTeacher24hCore(
        { adminUid: "teacher_non_admin", email: "x@escola.br" },
        h.deps,
      ),
    ).rejects.toMatchObject({ code: "permission-denied" });

    const ptMail = buildInviteEmailMessage({
      locale: "pt-BR",
      inviteLink: "https://aulaplay-web.web.app/concluir-cadastro?email=a&token=t",
    });
    const enMail = buildInviteEmailMessage({
      locale: "en-US",
      inviteLink: "https://aulaplay-web.web.app/concluir-cadastro?email=a&token=t",
    });
    expect(ptMail.subject).toContain("24 horas");
    expect(ptMail.html).toContain("Concluir meu cadastro");
    expect(enMail.subject).toContain("24 hours");
    expect(enMail.html).toContain("Complete my registration");

    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const resendOk = await sendInviteEmailWithEnv(
      {
        to: "ana@escola.br",
        inviteLink: "https://aulaplay-web.web.app/concluir-cadastro?email=a&token=t",
        locale: "pt-BR",
      },
      { RESEND_API_KEY: "re_test_key" },
      fetchSpy as unknown as typeof fetch,
    );
    expect(resendOk).toEqual({ sent: true, provider: "resend" });

    const unconfigured = await sendInviteEmailWithEnv(
      {
        to: "ana@escola.br",
        inviteLink: "https://aulaplay-web.web.app/concluir-cadastro?email=a&token=t",
      },
      {},
    );
    expect(unconfigured).toEqual({
      sent: false,
      provider: "none",
      reason: "mailer_not_configured",
    });

    // Resilient fallback when mailer delivery throws inside inviteTeacher24hCore
    const hFail = createInMemoryHarness(["admin_1"]);
    const failingInvite = await inviteTeacher24hCore(
      { adminUid: "admin_1", email: "sem-smtp@escola.br" },
      {
        ...hFail.deps,
        mailer: {
          async sendInviteEmail() {
            throw new Error("SMTP offline");
          },
        },
      },
    );
    expect(failingInvite.status).toBe("invited");
    if (failingInvite.status === "invited") {
      expect(failingInvite.emailSent).toBe(false);
      expect(failingInvite.emailProvider).toBe("none");
      expect(failingInvite.inviteLink).toContain("/concluir-cadastro?email=");
    }
  });
});
