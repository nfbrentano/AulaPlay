"use client";

import {
  checkActionCode,
  isSignInWithEmailLink,
  parseActionCodeURL,
  signInWithCustomToken,
  signInWithEmailLink,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { getFirebaseAuth, getFirebaseFunctions } from "./firebase-client";
import {
  EMAIL_FOR_SIGN_IN_STORAGE_KEY,
  extractFirebaseFunctionErrorInfo,
  validateCompleteSignupInput,
} from "./firebase-auth-shared";
import {
  checkTeacherAccountActive,
  syncTeacherProfile,
  TeacherAccountDisabledError,
} from "./teacher-firestore";

export type InvalidInviteLinkReason =
  | "missing_link"
  | "expired"
  | "consumed"
  | "disabled"
  | "invalid"
  | "network";

export type ActionLinkResolution =
  | {
      status: "ready";
      mode: "token_24h";
      token: string;
      emailHint: string;
      expiresAtIso: string;
    }
  | {
      status: "ready";
      mode: "oob_code";
      oobCode: string;
      emailHint: string;
    }
  | { status: "invalid"; reason: InvalidInviteLinkReason };

export class CompleteSignupDomainError extends Error {
  readonly reason: string;

  constructor(reason: string, message?: string) {
    super(message || reason);
    this.name = "CompleteSignupDomainError";
    this.reason = reason;
  }
}

export interface CompleteSignupDeps {
  auth?: Auth;
  isSignInWithEmailLinkFn?: typeof isSignInWithEmailLink;
  parseActionCodeURLFn?: typeof parseActionCodeURL;
  checkActionCodeFn?: typeof checkActionCode;
  signInWithEmailLinkFn?: typeof signInWithEmailLink;
  signInWithCustomTokenFn?: typeof signInWithCustomToken;
  updateProfileFn?: typeof updateProfile;
  updatePasswordFn?: typeof updatePassword;
  signOutFn?: typeof signOut;
  checkTeacherActiveFn?: typeof checkTeacherAccountActive;
  syncTeacherProfileFn?: typeof syncTeacherProfile;
  validateInviteTokenFn?: (input: { email: string; token: string }) => Promise<
    | { valid: true; emailHint: string; expiresAtIso: string }
    | { valid: false; reason: "invalid" | "expired" | "consumed" | "disabled" }
  >;
  completeInviteSignupFn?: (input: {
    email: string;
    token: string;
    displayName: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{
    uid: string;
    email: string;
    displayName: string;
    customToken: string;
  }>;
  readStoredEmail?: () => string;
  clearStoredEmail?: () => void;
}

function readEmailFromBrowserStorage(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(EMAIL_FOR_SIGN_IN_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function clearEmailFromBrowserStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(EMAIL_FOR_SIGN_IN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function extractAuthErrorCode(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    return (err as { code: string }).code;
  }
  return "";
}

function extractTokenParamsFromHref(href: string): {
  token: string;
  email: string;
} {
  if (!href) return { token: "", email: "" };
  try {
    const parsed = new URL(href);
    return {
      token: parsed.searchParams.get("token")?.trim() ?? "",
      email: parsed.searchParams.get("email")?.trim() ?? "",
    };
  } catch {
    return { token: "", email: "" };
  }
}

function defaultValidateInviteToken(input: { email: string; token: string }) {
  const fn = httpsCallable<
    { email: string; token: string },
    | { valid: true; emailHint: string; expiresAtIso: string }
    | { valid: false; reason: "invalid" | "expired" | "consumed" | "disabled" }
  >(getFirebaseFunctions(), "validateTeacherInviteToken");
  return fn(input).then((res) => res.data);
}

function defaultCompleteInviteSignup(input: {
  email: string;
  token: string;
  displayName: string;
  password: string;
  confirmPassword: string;
}) {
  const fn = httpsCallable<
    typeof input,
    { uid: string; email: string; displayName: string; customToken: string }
  >(getFirebaseFunctions(), "completeTeacherInviteSignup");
  return fn(input).then((res) => res.data);
}

/**
 * Validates the incoming invite link (24h opaque token first, Firebase Email Link oobCode fallback)
 * without consuming it.
 */
export async function resolveCompleteSignupLink(
  href: string,
  deps: CompleteSignupDeps = {},
): Promise<ActionLinkResolution> {
  if (!href) {
    return { status: "invalid", reason: "missing_link" };
  }

  const tokenParams = extractTokenParamsFromHref(href);
  if (tokenParams.token) {
    const validateFn = deps.validateInviteTokenFn ?? defaultValidateInviteToken;
    try {
      const res = await validateFn({
        email: tokenParams.email,
        token: tokenParams.token,
      });
      if (res.valid) {
        return {
          status: "ready",
          mode: "token_24h",
          token: tokenParams.token,
          emailHint: res.emailHint || tokenParams.email,
          expiresAtIso: res.expiresAtIso,
        };
      }
      return { status: "invalid", reason: res.reason };
    } catch {
      return { status: "invalid", reason: "network" };
    }
  }

  const auth = deps.auth ?? getFirebaseAuth();
  const isEmailLink = deps.isSignInWithEmailLinkFn ?? isSignInWithEmailLink;
  const parseCode = deps.parseActionCodeURLFn ?? parseActionCodeURL;
  const verifyCode = deps.checkActionCodeFn ?? checkActionCode;

  if (!isEmailLink(auth, href)) {
    return { status: "invalid", reason: "missing_link" };
  }

  let oobCode = parseCode(href)?.code ?? "";
  if (!oobCode) {
    try {
      oobCode = new URL(href).searchParams.get("oobCode")?.trim() ?? "";
    } catch {
      oobCode = "";
    }
  }

  if (!oobCode) {
    return { status: "invalid", reason: "invalid" };
  }

  try {
    const info = await verifyCode(auth, oobCode);
    const emailFromCode =
      typeof info?.data?.email === "string" ? info.data.email.trim() : "";
    const emailHint =
      emailFromCode || (deps.readStoredEmail ?? readEmailFromBrowserStorage)();
    return { status: "ready", mode: "oob_code", oobCode, emailHint };
  } catch (err) {
    const code = extractAuthErrorCode(err);
    if (code === "auth/expired-action-code") {
      return { status: "invalid", reason: "expired" };
    }
    if (code === "auth/network-request-failed") {
      return { status: "invalid", reason: "network" };
    }
    return { status: "invalid", reason: "invalid" };
  }
}

/**
 * Completes invited teacher signup via 24h Cloud Function token (default) or
 * Firebase Email Link fallback / existing pending session, returning the signed-in User.
 */
export async function submitCompleteSignup(
  input: {
    email: string;
    displayName: string;
    password: string;
    confirmPassword: string;
    href: string;
    token?: string;
    existingUser?: User | null;
  },
  deps: CompleteSignupDeps = {},
): Promise<User> {
  const validation = validateCompleteSignupInput({
    email: input.email,
    displayName: input.displayName,
    password: input.password,
    confirmPassword: input.confirmPassword,
  });
  if (!validation.ok) {
    const err = new Error(validation.errorCode);
    err.name = "CompleteSignupValidationError";
    throw err;
  }

  const auth = deps.auth ?? getFirebaseAuth();
  const clearEmail = deps.clearStoredEmail ?? clearEmailFromBrowserStorage;
  const token =
    input.token?.trim() || extractTokenParamsFromHref(input.href).token;

  if (token && !input.existingUser) {
    const completeFn =
      deps.completeInviteSignupFn ?? defaultCompleteInviteSignup;
    const signInCustom = deps.signInWithCustomTokenFn ?? signInWithCustomToken;

    let completed: {
      uid: string;
      email: string;
      displayName: string;
      customToken: string;
    };
    try {
      completed = await completeFn({
        email: validation.email,
        token,
        displayName: validation.displayName,
        password: validation.password,
        confirmPassword: input.confirmPassword,
      });
    } catch (err) {
      const info = extractFirebaseFunctionErrorInfo(err);
      if (info.reason === "teacher_disabled") {
        throw new TeacherAccountDisabledError();
      }
      if (info.reason) {
        throw new CompleteSignupDomainError(info.reason, info.message);
      }
      throw err;
    }

    const cred = await signInCustom(auth, completed.customToken);
    clearEmail();
    return cred.user;
  }

  const signInLink = deps.signInWithEmailLinkFn ?? signInWithEmailLink;
  const doUpdateProfile = deps.updateProfileFn ?? updateProfile;
  const doUpdatePassword = deps.updatePasswordFn ?? updatePassword;
  const doSignOut = deps.signOutFn ?? signOut;
  const checkActive = deps.checkTeacherActiveFn ?? checkTeacherAccountActive;
  const syncProfile = deps.syncTeacherProfileFn ?? syncTeacherProfile;

  let signedInUser = input.existingUser ?? null;
  if (!signedInUser) {
    const cred = await signInLink(auth, validation.email, input.href);
    signedInUser = cred.user;
  }

  const isActive = await checkActive(signedInUser.uid);
  if (!isActive) {
    await doSignOut(auth).catch(() => {});
    throw new TeacherAccountDisabledError();
  }

  await doUpdateProfile(signedInUser, {
    displayName: validation.displayName,
  });
  await doUpdatePassword(signedInUser, validation.password);
  clearEmail();

  await syncProfile(signedInUser, {
    onboardingCompleted: true,
    displayNameOverride: validation.displayName,
  });

  return signedInUser;
}
