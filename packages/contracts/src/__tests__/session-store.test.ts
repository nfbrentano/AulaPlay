import { describe, expect, it, vi } from "vitest";
import {
  InMemorySessionStore,
  RedisSessionStore,
  type RedisLikeClient,
} from "../index.js";

describe("SessionStore", () => {
  it("CT09: expires values automatically after configured TTL in InMemorySessionStore", async () => {
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    try {
      await store.set("session:test", { deckId: "deck_123" }, 1);

      const immediate = await store.get<{ deckId: string }>("session:test");
      expect(immediate).toEqual({ deckId: "deck_123" });

      await new Promise((resolve) => setTimeout(resolve, 1200));

      const afterExpiry = await store.get<{ deckId: string }>("session:test");
      expect(afterExpiry).toBeNull();
    } finally {
      store.dispose();
    }
  });

  it("supports RedisSessionStore TTL semantics via RedisLikeClient", async () => {
    const backing = new Map<string, string>();
    const mockClient: RedisLikeClient = {
      get: vi.fn(async (key: string) => backing.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        backing.set(key, value);
        return "OK";
      }),
      del: vi.fn(async (key: string) => (backing.delete(key) ? 1 : 0)),
      incr: vi.fn(async (key: string) => {
        const next = Number(backing.get(key) ?? "0") + 1;
        backing.set(key, String(next));
        return next;
      }),
      expire: vi.fn(async () => 1),
    };

    const store = new RedisSessionStore(mockClient);
    await store.set("session:abc", { ok: true }, 60);

    expect(mockClient.set).toHaveBeenCalledWith(
      "lousa:session:abc",
      JSON.stringify({ ok: true }),
      "EX",
      60,
    );
    expect(await store.get<{ ok: boolean }>("session:abc")).toEqual({
      ok: true,
    });

    await store.delete("session:abc");
    expect(await store.get("session:abc")).toBeNull();
  });
});
