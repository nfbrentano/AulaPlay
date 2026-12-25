import { describe, expect, it, vi } from "vitest";
import { EN_US_MESSAGES } from "@/lib/i18n/en-us";
import { PT_BR_MESSAGES } from "@/lib/i18n/pt-br";

const firestoreMocks = vi.hoisted(() => ({
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
  updateDoc: vi.fn(),
  collection: vi.fn((_db: unknown, ...parts: string[]) => parts.join("/")),
  doc: vi.fn((_db: unknown, ...parts: string[]) => parts.join("/")),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(() => "SERVER_TS"),
  startAfter: vi.fn(),
  where: vi.fn(),
}));

vi.mock("firebase/firestore", () => firestoreMocks);
vi.mock("@/lib/firebase-client", () => ({ getFirebaseDb: () => ({}) }));

import { removeAuthorName } from "@/lib/library-moderation";

describe("rollback de removeAuthorName", () => {
  it("tenta restaurar todos os nomes e lança erro se algum falhar", async () => {
    const pub1 = { ref: "pub/1", data: () => ({ authorName: "Ana" }) };
    const pub2 = { ref: "pub/2", data: () => ({ authorName: "Ana" }) };

    firestoreMocks.getDoc.mockImplementation(async (path: string) => {
      if (path === "removedAuthors/ana") return { exists: () => false };
      if (path === "teachers/ana") return { data: () => ({ displayName: "Ana" }) };
      return { exists: () => false, data: () => undefined };
    });
    firestoreMocks.getDocs
      .mockResolvedValueOnce({ docs: [{ id: "s1" }] }) // schools
      .mockResolvedValueOnce({ docs: [pub1, pub2] }) // authorUid
      .mockResolvedValueOnce({ docs: [] }); // originalAuthorUid
    firestoreMocks.setDoc.mockResolvedValue(undefined);
    firestoreMocks.deleteDoc.mockResolvedValue(undefined);
    firestoreMocks.updateDoc
      .mockResolvedValueOnce(undefined) // clear pub1
      .mockResolvedValueOnce(undefined) // clear pub2
      .mockRejectedValueOnce(new Error("boom")) // restore pub1 fails
      .mockResolvedValueOnce(undefined); // restore pub2 still attempted

    const undo = await removeAuthorName("ana", {} as never);
    await expect(undo()).rejects.toThrow("failed to restore 1 publication name(s)");
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith("removedAuthors/ana");
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith("pub/2", { authorName: "Ana" });
  });
});

describe("chaves de biblioteca em pt-BR e en-US", () => {
  it("mantém as chaves novas nos dois idiomas", () => {
    expect(Object.keys(PT_BR_MESSAGES.library).sort()).toEqual(
      Object.keys(EN_US_MESSAGES.library).sort(),
    );
    expect(PT_BR_MESSAGES.library.hiddenImages).toContain("{questions}");
    expect(EN_US_MESSAGES.library.hiddenImages).toContain("{questions}");
    expect(PT_BR_MESSAGES.library.clearFilters).toBeTruthy();
    expect(EN_US_MESSAGES.library.clearFilters).toBeTruthy();
    expect(PT_BR_MESSAGES.library.restoreNameFailed).toBeTruthy();
    expect(EN_US_MESSAGES.library.restoreNameFailed).toBeTruthy();
  });
});
