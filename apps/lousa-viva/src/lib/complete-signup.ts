"use client";

import {
  checkActionCode,
  isSignInWithEmailLink,
  parseActionCodeURL,
  signInWithEmailLink,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "./firebase-client";
import {
  EMAIL_FOR_SIGN_IN_STORAGE_KEY,
  validateCompleteSignupInput,
} from "./firebase-auth-shared";
import {
  checkTeacherAccountActive,
  syncTeacherProfile,
  TeacherAccountDisabledError,
} from "./teacher-firestore";

export type ActionLinkResolution =
  | { status: "ready"; oobCode: string; emailHint: string }
  | { status: "invalid"; reason: "missing_link" | "expired" | "invalid" | "network" };

export interface CompleteSignupDeps {
  auth?: Auth;
  isSignInWithEmailLinkFn?: typeof isSignInWithEmailLink;
  parseActionCodeURLFn?: typeof parseActionCodeURL;
  checkActionCodeFn?: typeof checkActionCode;
  signInWithEmailLinkFn?: typeof signInWithEmailLink;
  updateProfileFn?: typeof updateProfile;
  updatePasswordFn?: typeof updatePassword;
  signOutFn?: typeof signOut;
  checkTeacherActiveFn?: typeof checkTeacherAccountActive;
  syncTeacherProfileFn?: typeof syncTeacherProfile;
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

/**
 * Validates the incoming email sign-in link using Firebase Auth without consuming the oobCode.
 */
export async function resolveCompleteSignupLink(
  href: string,
  deps: CompleteSignupDeps = {},
): Promise<ActionLinkResolution> {
  const auth = deps.auth ?? getFirebaseAuth();
  const isEmailLink = deps.isSignInWithEmailLinkFn ?? isSignInWithEmailLink;
  const parseCode = deps.parseActionCodeURLFn ?? parseActionCodeURL;
  const verifyCode = deps.checkActionCodeFn ?? checkActionCode;

  if (!href || !isEmailLink(auth, href)) {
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
    return { status: "ready", oobCode, emailHint };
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
 * Signs the invited teacher in with the email link (or uses an existing pending session),
 * sets displayName and password in Firebase Auth, and marks onboardingCompleted in Firestore.
 */
export async function submitCompleteSignup(
  input: {
    email: string;
    displayName: string;
    password: string;
    confirmPassword: string;
    href: string;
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
  const signInLink = deps.signInWithEmailLinkFn ?? signInWithEmailLink;
  const doUpdateProfile = deps.updateProfileFn ?? updateProfile;
  const doUpdatePassword = deps.updatePasswordFn ?? updatePassword;
  const doSignOut = deps.signOutFn ?? signOut;
  const checkActive = deps.checkTeacherActiveFn ?? checkTeacherAccountActive;
  const syncProfile = deps.syncTeacherProfileFn ?? syncTeacherProfile;
  const clearEmail = deps.clearStoredEmail ?? clearEmailFromBrowserStorage;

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
