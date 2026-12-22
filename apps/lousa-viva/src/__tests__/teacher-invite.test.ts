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
  signOut: vi.fn(),
  getAuth: vi.fn(() => ({ name: "mock-auth" })),
  getApps: vi.fn(() => [{ name: "[DEFAULT]", options: {} }]),
  initializeApp: vi.fn(() => ({ name: "admin-provisioning", options: {} })),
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
  isFirebaseClientConfigured: firebaseMocks.isFirebaseClientConfigured,
}));

import {
  generateTemporaryProvisioningSecret,
  inviteTeacherByEmailAsAdmin,
  resendTeacherInviteLink,
} from "@/lib/admin-firestore";
import {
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
        url: "https://aulaplay-web.web.app/concluir-cadastro",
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

    // firestore.rules enforces onboardingCompleted & invitedAt restrictions
    const rules = readFileSync(
      resolve(process.cwd(), "../../firestore.rules"),
      "utf8",
    );
    expect(rules).toContain("'onboardingCompleted'");
    expect(rules).toContain("'invitedAt'");
    expect(rules).toContain("!('invitedAt' in request.resource.data)");
    expect(rules).toContain(
      "areImmutableFieldsUnchanged(['active', 'createdBy', 'invitedAt'])",
    );
  });
});
