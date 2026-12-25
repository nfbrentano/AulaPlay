"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";
import {
  connectFunctionsEmulator,
  getFunctions,
  type Functions,
} from "firebase/functions";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? "",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "",
};

let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedFunctions: Functions | null = null;
let emulatorsConnected = false;
let functionsEmulatorConnected = false;

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  );
}

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseClientConfigured()) {
    throw new Error(
      "Configuração do Firebase ausente. Defina NEXT_PUBLIC_FIREBASE_* em apps/lousa-viva/.env.local.",
    );
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

function maybeConnectEmulators(auth: Auth, db: Firestore): void {
  if (emulatorsConnected) return;
  if (
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    emulatorsConnected = true;
  }
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    const app = getFirebaseApp();
    cachedAuth = getAuth(app);
    if (!cachedDb) {
      cachedDb = getFirestore(app);
    }
    maybeConnectEmulators(cachedAuth, cachedDb);
  }
  return cachedAuth;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    const app = getFirebaseApp();
    cachedDb = getFirestore(app);
    if (!cachedAuth) {
      cachedAuth = getAuth(app);
    }
    maybeConnectEmulators(cachedAuth, cachedDb);
  }
  return cachedDb;
}

/**
 * With no connection Firestore answers a list query with an empty cache instead
 * of failing. Call this before showing "nothing here" to the user.
 */
export function assertListReachedServer(snap: {
  docs: readonly unknown[];
  metadata?: { fromCache: boolean };
}): void {
  if (snap.docs.length === 0 && snap.metadata?.fromCache) {
    throw new Error("offline: list not loaded");
  }
}

export function getFirebaseFunctions(): Functions {
  if (!cachedFunctions) {
    const app = getFirebaseApp();
    cachedFunctions = getFunctions(app, "us-central1");
    if (
      !functionsEmulatorConnected &&
      typeof window !== "undefined" &&
      process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      connectFunctionsEmulator(cachedFunctions, "127.0.0.1", 5001);
      functionsEmulatorConnected = true;
    }
  }
  return cachedFunctions;
}
