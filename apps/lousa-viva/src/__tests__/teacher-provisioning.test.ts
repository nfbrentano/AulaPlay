import type { User } from "firebase/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

const firestore = vi.hoisted(() => ({
  existingPaths: new Set<string>(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  doc: (_db: unknown, ...segments: string[]) => segments.join("/"),
  getDoc: async (path: string) => ({
    exists: () => firestore.existingPaths.has(path),
    data: () => ({}),
  }),
  setDoc: firestore.setDoc,
  updateDoc: firestore.updateDoc,
  serverTimestamp: () => "now",
}));

vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
  getFirebaseAuth: () => ({ currentUser: null }),
}));

import {
  checkTeacherAccountActive,
  syncTeacherProfile,
  TeacherAccountDisabledError,
} from "@/lib/teacher-firestore";

const user = {
  uid: "u1",
  email: "u1@escola.test",
  providerData: [],
} as unknown as User;

describe("teacher provisioning", () => {
  beforeEach(() => {
    firestore.existingPaths.clear();
    firestore.setDoc.mockClear();
    firestore.updateDoc.mockClear();
  });

  it("rejects an account nobody provisioned, without writing a profile", async () => {
    await expect(checkTeacherAccountActive("u1")).resolves.toBe(false);
    await expect(syncTeacherProfile(user)).rejects.toBeInstanceOf(
      TeacherAccountDisabledError,
    );
    expect(firestore.setDoc).not.toHaveBeenCalled();
  });

  it("lets an admin without a profile in and creates it", async () => {
    firestore.existingPaths.add("admins/u1");
    await expect(checkTeacherAccountActive("u1")).resolves.toBe(true);
    await syncTeacherProfile(user);
    expect(firestore.setDoc).toHaveBeenCalledOnce();
  });

  it("updates the profile of a provisioned teacher", async () => {
    firestore.existingPaths.add("teachers/u1");
    await expect(checkTeacherAccountActive("u1")).resolves.toBe(true);
    await syncTeacherProfile(user);
    expect(firestore.updateDoc).toHaveBeenCalledOnce();
  });
});
