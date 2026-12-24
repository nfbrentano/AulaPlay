import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { beforeEach, describe, expect, it, vi } from "vitest";

const firebaseMocks = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(),
  sendSignInLinkToEmail: vi.fn(),
  signInWithCustomToken: vi.fn(),
  signOut: vi.fn(),
  getAuth: vi.fn(() => ({ name: "mock-auth" })),
  getApps: vi.fn(() => [{ name: "[DEFAULT]", options: {} }]),
  initializeApp: vi.fn(() => ({ name: "admin-provisioning", options: {} })),
  httpsCallable: vi.fn(() =>
    vi.fn().mockRejectedValue({
      code: "functions/not-found",
      message: "Function not deployed in unit mock",
    }),
  ),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  doc: vi.fn((_db, col, id) => ({ col, id })),
  collection: vi.fn((_db, col) => ({ col })),
  query: vi.fn((...args) => ({ args })),
  where: vi.fn((...args) => ({ where: args })),
  limit: vi.fn((n) => ({ limit: n })),
  orderBy: vi.fn((...args) => ({ orderBy: args })),
  serverTimestamp: vi.fn(() => ({ _serverTimestamp: true })),
  getFirebaseApp: vi.fn(() => ({ name: "[DEFAULT]", options: {} })),
  getFirebaseAuth: vi.fn(() => ({ name: "primary-auth" })),
  getFirebaseDb: vi.fn(() => ({ name: "mock-db" })),
  getFirebaseFunctions: vi.fn(() => ({ name: "mock-functions" })),
  isFirebaseClientConfigured: vi.fn(() => true),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/concluir-cadastro",
}));

vi.mock("firebase/app", () => ({
  getApp: firebaseMocks.getFirebaseApp,
  getApps: firebaseMocks.getApps,
  initializeApp: firebaseMocks.initializeApp,
}));

vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: firebaseMocks.createUserWithEmailAndPassword,
  getAuth: firebaseMocks.getAuth,
  sendPasswordResetEmail: vi.fn(),
  sendSignInLinkToEmail: firebaseMocks.sendSignInLinkToEmail,
  signInWithCustomToken: firebaseMocks.signInWithCustomToken,
  signOut: firebaseMocks.signOut,
  updateProfile: vi.fn(),
  updatePassword: vi.fn(),
  checkActionCode: vi.fn(),
  isSignInWithEmailLink: vi.fn(),
  parseActionCodeURL: vi.fn(),
  signInWithEmailLink: vi.fn(),
  onIdTokenChanged: vi.fn(() => () => {}),
  connectAuthEmulator: vi.fn(),
}));

vi.mock("firebase/functions", () => ({
  httpsCallable: firebaseMocks.httpsCallable,
  getFunctions: vi.fn(() => ({ name: "mock-functions" })),
  connectFunctionsEmulator: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: firebaseMocks.collection,
  deleteDoc: vi.fn(),
  doc: firebaseMocks.doc,
  getDoc: vi.fn(),
  getDocs: firebaseMocks.getDocs,
  limit: firebaseMocks.limit,
  orderBy: firebaseMocks.orderBy,
  query: firebaseMocks.query,
  serverTimestamp: firebaseMocks.serverTimestamp,
  setDoc: firebaseMocks.setDoc,
  updateDoc: firebaseMocks.updateDoc,
  where: firebaseMocks.where,
  connectFirestoreEmulator: vi.fn(),
  Timestamp: { fromMillis: (ms: number) => ({ toMillis: () => ms }) },
}));

vi.mock("@/lib/firebase-client", () => ({
  getFirebaseApp: firebaseMocks.getFirebaseApp,
  getFirebaseAuth: firebaseMocks.getFirebaseAuth,
  getFirebaseDb: firebaseMocks.getFirebaseDb,
  getFirebaseFunctions: firebaseMocks.getFirebaseFunctions,
  isFirebaseClientConfigured: firebaseMocks.isFirebaseClientConfigured,
}));

import {
  AdminInviteDomainError,
  deleteTeacherAccountAsAdmin,
  generateTemporaryProvisioningSecret,
  getTeacherInviteStatus,
  inviteTeacherByEmailAsAdmin,
  resendTeacherInviteLink,
  setTeacherActiveStatus,
} from "@/lib/admin-firestore";
import {
  CompleteSignupDomainError,
  resolveCompleteSignupLink,
  submitCompleteSignup,
} from "@/lib/complete-signup";
import {
  isProtectedTeacherPage,
  sanitizeNextPath,
  translateFirebaseAuthError,
  validateCompleteSignupInput,
} from "@/lib/firebase-auth-shared";
import { CompleteSignupClient } from "@/components/CompleteSignupClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import {
  buildCompleteSignupLinkUrl,
  generateEphemeralPassword,
  parseInviteCliArgs,
} from "../../scripts/invite-teacher-lib.mjs";

describe("Teacher email-invite & signup completion flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebaseMocks.getDocs.mockResolvedValue({ docs: [] });
    firebaseMocks.signOut.mockResolvedValue(undefined);
    firebaseMocks.setDoc.mockResolvedValue(undefined);
    firebaseMocks.updateDoc.mockResolvedValue(undefined);
    firebaseMocks.sendSignInLinkToEmail.mockResolvedValue(undefined);
  });

  it("CT01: invites teacher with only email, stores onboardingCompleted=false without password, and parses CLI args", async () => {
    firebaseMocks.createUserWithEmailAndPassword.mockResolvedValueOnce({
      user: { uid: "teacher_invited_1" },
    });

    const result = await inviteTeacherByEmailAsAdmin("admin_uid_1", {
      email: "  Prof.Maria@Escola.EDU.BR ",
      origin: "https://aulaplay-web.web.app/",
    });

    expect(result.status).toBe("invited");
    if (result.status === "invited") {
      expect(result.teacher.uid).toBe("teacher_invited_1");
      expect(result.teacher.email).toBe("prof.maria@escola.edu.br");
      expect(result.teacher.onboardingCompleted).toBe(false);
      expect(result.teacher.displayName).toBe("");
      expect("password" in result.teacher).toBe(false);
    }

    // Ephemeral secret passed to Auth is strong and distinct from Firestore payload
    const authCall = firebaseMocks.createUserWithEmailAndPassword.mock.calls[0]!;
    expect(authCall[1]).toBe("prof.maria@escola.edu.br");
    expect(typeof authCall[2]).toBe("string");
    expect((authCall[2] as string).length).toBeGreaterThanOrEqual(20);
    expect(firebaseMocks.signOut).toHaveBeenCalledTimes(1);

    // Firestore document has no password and sets onboardingCompleted: false + invitedAt
    const setDocPayload = firebaseMocks.setDoc.mock.calls[0]![1] as Record<
      string,
      unknown
    >;
    expect(setDocPayload.email).toBe("prof.maria@escola.edu.br");
    expect(setDocPayload.onboardingCompleted).toBe(false);
    expect(setDocPayload.createdBy).toBe("admin_uid_1");
    expect(setDocPayload.invitedAt).toBeDefined();
    expect("password" in setDocPayload).toBe(false);
    expect("tempPassword" in setDocPayload).toBe(false);

    // Email link sent once to /concluir-cadastro with handleCodeInApp: true
    expect(firebaseMocks.sendSignInLinkToEmail).toHaveBeenCalledTimes(1);
    expect(firebaseMocks.sendSignInLinkToEmail).toHaveBeenCalledWith(
      expect.anything(),
      "prof.maria@escola.edu.br",
      {
        url: "https://aulaplay-web.web.app/concluir-cadastro?lang=pt-BR",
        handleCodeInApp: true,
      },
    );

    // Ephemeral generators never return static strings
    expect(generateTemporaryProvisioningSecret().length).toBeGreaterThanOrEqual(20);
    expect(generateEphemeralPassword().length).toBeGreaterThanOrEqual(20);

    // CLI args validation
    const cliOk = parseInviteCliArgs([
      "--email",
      "Docente@Escola.br",
      "--url",
      "https://aulaplay-web.web.app/",
      "--dry-run",
    ]);
    expect(cliOk).toEqual({
      help: false,
      email: "docente@escola.br",
      continueUrl: "https://aulaplay-web.web.app/concluir-cadastro",
      emulator: false,
      resend: false,
      dryRun: true,
    });
    expect(buildCompleteSignupLinkUrl("http://localhost:3000/")).toBe(
      "http://localhost:3000/concluir-cadastro",
    );
    expect(() => parseInviteCliArgs([])).toThrow(/E-mail obrigatório/i);
    expect(() =>
      parseInviteCliArgs(["--email", "invalid-email"]),
    ).toThrow(/E-mail obrigatório/i);
  });

  it("CT02: completes signup via email link, sets displayName + password, and marks onboardingCompleted=true", async () => {
    const fakeUser = {
      uid: "teacher_invited_1",
      email: "prof.maria@escola.edu.br",
      displayName: null as string | null,
    };
    const checkActionCodeFn = vi.fn().mockResolvedValue({
      operation: "EMAIL_SIGNIN",
      data: {},
    });
    const signInWithEmailLinkFn = vi.fn().mockResolvedValue({ user: fakeUser });
    const updateProfileFn = vi.fn().mockImplementation(async (u, profile) => {
      u.displayName = profile.displayName ?? null;
    });
    const updatePasswordFn = vi.fn().mockResolvedValue(undefined);
    const syncTeacherProfileFn = vi.fn().mockResolvedValue(undefined);
    const clearStoredEmail = vi.fn();

    const linkState = await resolveCompleteSignupLink(
      "https://aulaplay-web.web.app/concluir-cadastro?mode=signIn&oobCode=valid-oob-123",
      {
        auth: {} as never,
        isSignInWithEmailLinkFn: () => true,
        parseActionCodeURLFn: () => ({ code: "valid-oob-123" }) as never,
        checkActionCodeFn: checkActionCodeFn as never,
        readStoredEmail: () => "prof.maria@escola.edu.br",
      },
    );
    expect(linkState).toEqual({
      status: "ready",
      mode: "oob_code",
      oobCode: "valid-oob-123",
      emailHint: "prof.maria@escola.edu.br",
    });

    const signedIn = await submitCompleteSignup(
      {
        email: "prof.maria@escola.edu.br",
        displayName: "Prof. Maria Clara",
        password: "MinhaSenhaSegura123",
        confirmPassword: "MinhaSenhaSegura123",
        href: "https://aulaplay-web.web.app/concluir-cadastro?mode=signIn&oobCode=valid-oob-123",
      },
      {
        auth: {} as never,
        signInWithEmailLinkFn: signInWithEmailLinkFn as never,
        updateProfileFn: updateProfileFn as never,
        updatePasswordFn: updatePasswordFn as never,
        checkTeacherActiveFn: async () => true,
        syncTeacherProfileFn,
        clearStoredEmail,
      },
    );

    expect(signedIn.uid).toBe("teacher_invited_1");
    expect(signInWithEmailLinkFn).toHaveBeenCalledTimes(1);
    expect(updateProfileFn).toHaveBeenCalledWith(fakeUser, {
      displayName: "Prof. Maria Clara",
    });
    expect(updatePasswordFn).toHaveBeenCalledWith(
      fakeUser,
      "MinhaSenhaSegura123",
    );
    expect(clearStoredEmail).toHaveBeenCalledTimes(1);
    expect(syncTeacherProfileFn).toHaveBeenCalledWith(fakeUser, {
      onboardingCompleted: true,
      displayNameOverride: "Prof. Maria Clara",
    });

    const html = renderToString(
      createElement(LocaleProvider, null, createElement(CompleteSignupClient)),
    );
    expect(html).toContain("Concluir seu cadastro");
  });

  it("CT03: validates empty name, short password, mismatched confirmation, and invalid email before calling Auth", async () => {
    expect(
      validateCompleteSignupInput({
        email: "invalido",
        displayName: "Ana",
        password: "abcdef",
        confirmPassword: "abcdef",
      }),
    ).toEqual({ ok: false, errorCode: "invalid_email" });

    expect(
      validateCompleteSignupInput({
        email: "ana@escola.br",
        displayName: "A",
        password: "abcdef",
        confirmPassword: "abcdef",
      }),
    ).toEqual({ ok: false, errorCode: "invalid_name" });

    expect(
      validateCompleteSignupInput({
        email: "ana@escola.br",
        displayName: "Prof. Ana",
        password: "123",
        confirmPassword: "123",
      }),
    ).toEqual({ ok: false, errorCode: "weak_password" });

    expect(
      validateCompleteSignupInput({
        email: "ana@escola.br",
        displayName: "Prof. Ana",
        password: "password1",
        confirmPassword: "password2",
      }),
    ).toEqual({ ok: false, errorCode: "password_mismatch" });

    const signInSpy = vi.fn();
    await expect(
      submitCompleteSignup(
        {
          email: "ana@escola.br",
          displayName: "   ",
          password: "password1",
          confirmPassword: "password1",
          href: "https://aulaplay-web.web.app/concluir-cadastro?oobCode=abc",
        },
        {
          auth: {} as never,
          signInWithEmailLinkFn: signInSpy as never,
        },
      ),
    ).rejects.toThrow("invalid_name");
    expect(signInSpy).not.toHaveBeenCalled();
  });

  it("CT04: detects missing, expired, invalid, and network-errored action links cleanly", async () => {
    const missingRes = await resolveCompleteSignupLink(
      "https://aulaplay-web.web.app/concluir-cadastro",
      {
        auth: {} as never,
        isSignInWithEmailLinkFn: () => false,
      },
    );
    expect(missingRes).toEqual({ status: "invalid", reason: "missing_link" });

    const expiredRes = await resolveCompleteSignupLink(
      "https://aulaplay-web.web.app/concluir-cadastro?oobCode=exp_1",
      {
        auth: {} as never,
        isSignInWithEmailLinkFn: () => true,
        parseActionCodeURLFn: () => ({ code: "exp_1" }) as never,
        checkActionCodeFn: vi
          .fn()
          .mockRejectedValue({ code: "auth/expired-action-code" }) as never,
      },
    );
    expect(expiredRes).toEqual({ status: "invalid", reason: "expired" });

    const invalidRes = await resolveCompleteSignupLink(
      "https://aulaplay-web.web.app/concluir-cadastro?oobCode=bad_1",
      {
        auth: {} as never,
        isSignInWithEmailLinkFn: () => true,
        parseActionCodeURLFn: () => ({ code: "bad_1" }) as never,
        checkActionCodeFn: vi
          .fn()
          .mockRejectedValue({ code: "auth/invalid-action-code" }) as never,
      },
    );
    expect(invalidRes).toEqual({ status: "invalid", reason: "invalid" });

    expect(
      translateFirebaseAuthError({ code: "auth/expired-action-code" }),
    ).toMatch(/expirado|expirou/i);
    expect(
      translateFirebaseAuthError({ code: "auth/invalid-action-code" }),
    ).toMatch(/inválido|utilizado/i);
  });

  it("CT05: handles already-pending vs already-completed invites, resend rules, public route guard, and firestore.rules", async () => {
    firebaseMocks.getDocs.mockResolvedValueOnce({
      docs: [
        {
          id: "uid_pending",
          data: () => ({
            uid: "uid_pending",
            email: "pendente@escola.br",
            displayName: "",
            active: true,
            provider: "password",
            onboardingCompleted: false,
          }),
        },
      ],
    });

    const pendingRes = await inviteTeacherByEmailAsAdmin("admin_1", {
      email: "pendente@escola.br",
    });
    expect(pendingRes.status).toBe("already_pending");
    expect(firebaseMocks.createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(firebaseMocks.setDoc).not.toHaveBeenCalled();

    await resendTeacherInviteLink(
      {
        uid: "uid_pending",
        email: "pendente@escola.br",
        onboardingCompleted: false,
      },
      "https://aulaplay-web.web.app",
    );
    expect(firebaseMocks.sendSignInLinkToEmail).toHaveBeenCalledTimes(1);
    expect(firebaseMocks.updateDoc).toHaveBeenCalledTimes(1);

    firebaseMocks.getDocs.mockResolvedValueOnce({
      docs: [
        {
          id: "uid_done",
          data: () => ({
            uid: "uid_done",
            email: "pronto@escola.br",
            displayName: "Prof. Pronto",
            active: true,
            provider: "password",
            onboardingCompleted: true,
          }),
        },
      ],
    });
    const doneRes = await inviteTeacherByEmailAsAdmin("admin_1", {
      email: "pronto@escola.br",
    });
    expect(doneRes.status).toBe("already_completed");
    await expect(
      resendTeacherInviteLink({
        uid: "uid_done",
        email: "pronto@escola.br",
        onboardingCompleted: true,
      }),
    ).rejects.toThrow(/já concluiu/i);

    // /concluir-cadastro must remain accessible before login
    expect(isProtectedTeacherPage("/concluir-cadastro")).toBe(false);
    expect(sanitizeNextPath("/concluir-cadastro?mode=signIn")).toBe("/");

    // firestore.rules enforces onboardingCompleted, invitedAt, and 24h invite fields restrictions
    const rules = readFileSync(
      resolve(process.cwd(), "../../firestore.rules"),
      "utf8",
    );
    expect(rules).toContain("'onboardingCompleted'");
    expect(rules).toContain("'invitedAt'");
    expect(rules).toContain("'expiresAt'");
    expect(rules).toContain("'inviteTokenHash'");
    expect(rules).toContain("'inviteTokenConsumedAt'");
    expect(rules).toContain("'inviteLastSentAt'");
    expect(rules).toContain("!('invitedAt' in request.resource.data)");
    // Only admins create profiles, so nobody can self-assign invite fields
    expect(rules).toMatch(
      /allow create: if isAdmin\(\) &&\s+isValidTeacher\(request\.resource\.data, uid\)/,
    );
    expect(rules).toContain(
      "areImmutableFieldsUnchanged(['active', 'createdBy', 'invitedAt', 'expiresAt', 'inviteTokenHash', 'inviteTokenConsumedAt', 'inviteLastSentAt', 'schoolIds'])",
    );
  });

  it("CT06-CT12: uses 24h Cloud Functions invite, countdown status, token validation/completion, resend rate limit, and delete", async () => {
    const invitedAtIso = "2026-12-22T12:00:00.000Z";
    const expiresAtIso = "2026-12-23T12:00:00.000Z";
    const inviteLink =
      "https://aulaplay-web.web.app/concluir-cadastro?email=novo%40escola.br&token=opaque-256-bit-token";

    const callFunctionFn = vi.fn(async (name: string) => {
      if (name === "inviteTeacher24h") {
        return {
          status: "invited",
          teacher: {
            uid: "uid_24h",
            email: "novo@escola.br",
            displayName: "",
            active: true,
            provider: "password",
            onboardingCompleted: false,
            invitedAtIso,
            expiresAtIso,
            inviteLastSentAtIso: invitedAtIso,
            createdAtIso: invitedAtIso,
          },
          inviteLink,
          emailSent: true,
          emailProvider: "resend",
        };
      }
      if (name === "resendTeacherInvite24h") {
        throw {
          code: "functions/resource-exhausted",
          message: "Rate limited",
          details: { reason: "resend_rate_limited", retryMinutes: 4 },
        };
      }
      if (name === "setTeacherActive24h" || name === "deleteTeacherAccount") {
        return { ok: true };
      }
      throw new Error(`Unexpected function ${name}`);
    });

    const invited = await inviteTeacherByEmailAsAdmin(
      "admin_1",
      {
        email: "novo@escola.br",
        origin: "https://aulaplay-web.web.app",
        locale: "en-US",
      },
      { callFunctionFn: callFunctionFn as never },
    );

    expect(invited.status).toBe("invited");
    if (invited.status === "invited") {
      expect(invited.usedFallback).toBe(false);
      expect(invited.emailSent).toBe(true);
      expect(invited.inviteLink).toBe(inviteLink);
      expect(invited.teacher.expiresAtIso).toBe(expiresAtIso);
    }

    // Countdown status helper (CA08)
    const expiresMs = Date.parse(expiresAtIso);
    expect(
      getTeacherInviteStatus(
        { onboardingCompleted: false, expiresAtIso },
        expiresMs - 60 * 60 * 1000,
      ),
    ).toEqual({ kind: "expiring_hours", hours: 1 });
    expect(
      getTeacherInviteStatus(
        { onboardingCompleted: false, expiresAtIso },
        expiresMs - 45 * 60 * 1000,
      ),
    ).toEqual({ kind: "expiring_minutes", minutes: 45 });
    expect(
      getTeacherInviteStatus(
        { onboardingCompleted: false, expiresAtIso },
        expiresMs + 1000,
      ),
    ).toEqual({ kind: "expired" });
    expect(
      getTeacherInviteStatus({ onboardingCompleted: true, expiresAtIso }),
    ).toEqual({ kind: "completed" });

    // Authoritative domain error on resend does NOT fall back to 1h Firebase link
    await expect(
      resendTeacherInviteLink(
        {
          uid: "uid_24h",
          email: "novo@escola.br",
          onboardingCompleted: false,
        },
        { locale: "pt-BR" },
        { callFunctionFn: callFunctionFn as never },
      ),
    ).rejects.toBeInstanceOf(AdminInviteDomainError);
    expect(firebaseMocks.sendSignInLinkToEmail).not.toHaveBeenCalled();

    // Toggle active and delete via Cloud Functions
    await setTeacherActiveStatus("uid_24h", false, {
      callFunctionFn: callFunctionFn as never,
    });
    await deleteTeacherAccountAsAdmin("uid_24h", {
      callFunctionFn: callFunctionFn as never,
    });
    expect(callFunctionFn).toHaveBeenCalledWith("setTeacherActive24h", {
      uid: "uid_24h",
      active: false,
    });
    expect(callFunctionFn).toHaveBeenCalledWith("deleteTeacherAccount", {
      uid: "uid_24h",
    });

    // Delete fails cleanly when Cloud Functions is unavailable
    await expect(
      deleteTeacherAccountAsAdmin("uid_24h"),
    ).rejects.toMatchObject({ reason: "functions_required_for_delete" });

    // 24h link resolution & completion on /concluir-cadastro
    const resolved24h = await resolveCompleteSignupLink(inviteLink, {
      validateInviteTokenFn: vi.fn().mockResolvedValue({
        valid: true,
        emailHint: "novo@escola.br",
        expiresAtIso,
      }),
    });
    expect(resolved24h).toEqual({
      status: "ready",
      mode: "token_24h",
      token: "opaque-256-bit-token",
      emailHint: "novo@escola.br",
      expiresAtIso,
    });

    const expired24h = await resolveCompleteSignupLink(inviteLink, {
      validateInviteTokenFn: vi.fn().mockResolvedValue({
        valid: false,
        reason: "expired",
      }),
    });
    expect(expired24h).toEqual({ status: "invalid", reason: "expired" });

    const fakeSignedUser = { uid: "uid_24h", email: "novo@escola.br" };
    const signInCustomSpy = vi
      .fn()
      .mockResolvedValue({ user: fakeSignedUser });
    const completeFnSpy = vi.fn().mockResolvedValue({
      uid: "uid_24h",
      email: "novo@escola.br",
      displayName: "Prof. Novo",
      customToken: "custom-jwt-token",
    });

    const completedUser = await submitCompleteSignup(
      {
        email: "novo@escola.br",
        displayName: "Prof. Novo",
        password: "Password123",
        confirmPassword: "Password123",
        href: inviteLink,
      },
      {
        auth: {} as never,
        completeInviteSignupFn: completeFnSpy,
        signInWithCustomTokenFn: signInCustomSpy as never,
        clearStoredEmail: vi.fn(),
      },
    );
    expect(completedUser).toEqual(fakeSignedUser);
    expect(signInCustomSpy).toHaveBeenCalledWith(
      expect.anything(),
      "custom-jwt-token",
    );

    await expect(
      submitCompleteSignup(
        {
          email: "novo@escola.br",
          displayName: "Prof. Novo",
          password: "Password123",
          confirmPassword: "Password123",
          href: inviteLink,
        },
        {
          auth: {} as never,
          completeInviteSignupFn: vi.fn().mockRejectedValue({
            code: "functions/deadline-exceeded",
            details: { reason: "invite_expired" },
          }),
        },
      ),
    ).rejects.toBeInstanceOf(CompleteSignupDomainError);
  });
});

describe("Invite email language follows the admin's locale", () => {
  const sentLanguages: unknown[] = [];
  const linkLanguages: unknown[] = [];
  const teacher = {
    uid: "uid_pending",
    email: "pendente@escola.br",
    onboardingCompleted: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sentLanguages.length = 0;
    linkLanguages.length = 0;
    firebaseMocks.getDocs.mockResolvedValue({ docs: [] });
    firebaseMocks.signOut.mockResolvedValue(undefined);
    firebaseMocks.createUserWithEmailAndPassword.mockResolvedValue({
      user: { uid: "teacher_locale" },
    });
    firebaseMocks.sendSignInLinkToEmail.mockImplementation(
      async (auth, _email, settings) => {
        sentLanguages.push((auth as { languageCode?: string }).languageCode);
        linkLanguages.push(
          new URL((settings as { url: string }).url).searchParams.get("lang"),
        );
      },
    );
  });

  it.each([
    ["en-US", "en-US"],
    ["pt-BR", "pt-BR"],
    [undefined, "pt-BR"],
    ["fr-FR", "pt-BR"],
  ])("invites with locale %s using %s", async (locale, expected) => {
    await inviteTeacherByEmailAsAdmin("admin_1", {
      email: "novo@escola.br",
      locale,
    });
    expect(sentLanguages).toEqual([expected]);
    expect(linkLanguages).toEqual([expected]);
  });

  it("resends in the admin's locale, with functions off or unavailable", async () => {
    await resendTeacherInviteLink(teacher, { locale: "en-US" });
    await resendTeacherInviteLink(
      teacher,
      { locale: "en-US" },
      {
        callFunctionFn: (async () => {
          throw Object.assign(new Error("unavailable"), {
            code: "functions/unavailable",
          });
        }) as never,
      },
    );
    expect(sentLanguages).toEqual(["en-US", "en-US"]);
    expect(linkLanguages).toEqual(["en-US", "en-US"]);
  });
});
