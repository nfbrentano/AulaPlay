import { createSessionStore, type SessionStore } from "@lousa-viva/contracts";

declare global {
  var __lousaSessionStore: SessionStore | undefined;
}

export function getSessionStore(): SessionStore {
  if (!globalThis.__lousaSessionStore) {
    globalThis.__lousaSessionStore = createSessionStore({
      redisUrl: process.env.REDIS_URL,
    });
  }
  return globalThis.__lousaSessionStore;
}
