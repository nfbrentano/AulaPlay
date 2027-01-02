import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import { SERVER_PROXY_KEY_SENTINEL } from "@/lib/ai-proxy-client";

const getDocs = vi.hoisted(() => vi.fn());

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: () => ({}),
  where: () => ({}),
  limit: () => ({}),
  query: () => ({}),
  getDocs,
}));
vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
  getFirebaseAuth: () => ({ currentUser: { getIdToken: async () => "token" } }),
  assertListReachedServer: () => {},
}));

describe("server AI proxy switch", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    getDocs.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_AI_PROXY_URL", "");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("CA01: off by default, reads the key directly and never calls the server", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SERVER_AI_PROXY", "");
    const data = { keyId: "k1", apiKey: "real-key", scope: "teacher", active: true, provider: "gemini" };
    getDocs.mockResolvedValue({ docs: [{ id: "k1", data: () => data }] });
    await expect(resolveActiveAiKeyForTeacher("t1")).resolves.toMatchObject({
      status: "ok",
      key: { keyId: "k1", apiKey: "real-key" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("CA02: when on, asks the server and never reads the real key", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SERVER_AI_PROXY", "true");
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: "ok", keyId: "k1", provider: "gemini", scopeType: "teacher" })),
    );
    await expect(resolveActiveAiKeyForTeacher("t1")).resolves.toMatchObject({
      status: "ok",
      key: { apiKey: SERVER_PROXY_KEY_SENTINEL },
    });
    expect(getDocs).not.toHaveBeenCalled();
  });
});
