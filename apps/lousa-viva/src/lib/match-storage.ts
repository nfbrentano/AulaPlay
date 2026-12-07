import type {
  CanonicalLessonSource,
  GameDeck,
  GameSessionSummary,
} from "@lousa-viva/contracts";
import { createInitialMatchState, type MatchState } from "./game-engine";

const MATCH_PREFIX = "lousa:match:";
const SUMMARY_PREFIX = "lousa:summary:";
const STORAGE_INDEX_KEY = "lousa:storage:index";
const MUTE_KEY = "lousa:audio-muted";
const THEME_KEY = "lousa:arena-theme";

export const MAX_LOCAL_STORED_SESSIONS = 15;
export const MAX_LOCAL_STORED_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface StoredSessionIndexEntry {
  sessionId: string;
  updatedAt: number;
}

function removeStorage(storage: Storage | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

export function pruneLocalMatchStorage(
  local: Storage | undefined,
  touchSessionId?: string,
  nowMs: number = Date.now(),
): void {
  if (!local) return;
  let entries: StoredSessionIndexEntry[] = [];
  const raw = readStorage(local, STORAGE_INDEX_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        entries = parsed.filter(
          (item): item is StoredSessionIndexEntry =>
            Boolean(
              item &&
                typeof item === "object" &&
                typeof (item as StoredSessionIndexEntry).sessionId === "string" &&
                typeof (item as StoredSessionIndexEntry).updatedAt === "number",
            ),
        );
      }
    } catch {
      entries = [];
    }
  }

  if (touchSessionId) {
    entries = entries.filter((e) => e.sessionId !== touchSessionId);
    entries.unshift({ sessionId: touchSessionId, updatedAt: nowMs });
  }

  entries.sort((a, b) => b.updatedAt - a.updatedAt);

  const kept: StoredSessionIndexEntry[] = [];
  const evicted: string[] = [];

  for (const entry of entries) {
    const expired = nowMs - entry.updatedAt > MAX_LOCAL_STORED_AGE_MS;
    if (expired || kept.length >= MAX_LOCAL_STORED_SESSIONS) {
      evicted.push(entry.sessionId);
    } else {
      kept.push(entry);
    }
  }

  for (const oldId of evicted) {
    removeStorage(local, `${MATCH_PREFIX}${oldId}`);
    removeStorage(local, `${SUMMARY_PREFIX}${oldId}`);
  }

  writeStorage(local, STORAGE_INDEX_KEY, JSON.stringify(kept));
}

function readStorage(storage: Storage | undefined, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(
  storage: Storage | undefined,
  key: string,
  value: string,
): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore quota / privacy mode failures gracefully
  }
}

function getBrowserStorages(): {
  session?: Storage;
  local?: Storage;
} {
  if (typeof window === "undefined") {
    return {};
  }
  return {
    session: window.sessionStorage,
    local: window.localStorage,
  };
}

export function saveMatchState(
  state: MatchState,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
  nowMs: number = Date.now(),
): void {
  const serialized = JSON.stringify(state);
  const key = `${MATCH_PREFIX}${state.sessionId}`;
  writeStorage(storages.session, key, serialized);
  writeStorage(storages.local, key, serialized);
  pruneLocalMatchStorage(storages.local, state.sessionId, nowMs);
}

export function hydrateMatchFromIngest(
  params: {
    sessionId: string;
    gameDeck: GameDeck;
    source?: CanonicalLessonSource;
    returnUrl?: string;
  },
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): MatchState {
  const nowIso = new Date().toISOString();
  const initialState = createInitialMatchState({
    sessionId: params.sessionId,
    gameDeck: params.gameDeck,
    source: params.source ?? "manual_import",
    ...(params.returnUrl ? { returnUrl: params.returnUrl } : {}),
    createdAt: nowIso,
    expiresAt: nowIso,
  });
  saveMatchState(initialState, storages);
  return initialState;
}

export function loadMatchState(
  sessionId: string,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): MatchState | null {
  const key = `${MATCH_PREFIX}${sessionId}`;
  const raw =
    readStorage(storages.session, key) ?? readStorage(storages.local, key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as MatchState;
  } catch {
    return null;
  }
}

export function saveMatchSummary(
  summary: GameSessionSummary,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
  nowMs: number = Date.now(),
): void {
  const serialized = JSON.stringify(summary);
  const key = `${SUMMARY_PREFIX}${summary.sessionId}`;
  writeStorage(storages.session, key, serialized);
  writeStorage(storages.local, key, serialized);
  pruneLocalMatchStorage(storages.local, summary.sessionId, nowMs);
}

export function loadMatchSummary(
  sessionId: string,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): GameSessionSummary | null {
  const key = `${SUMMARY_PREFIX}${sessionId}`;
  const raw =
    readStorage(storages.session, key) ?? readStorage(storages.local, key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as GameSessionSummary;
  } catch {
    return null;
  }
}

export function loadAudioMutedPreference(
  storages: { local?: Storage } = getBrowserStorages(),
): boolean {
  return readStorage(storages.local, MUTE_KEY) === "true";
}

export function saveAudioMutedPreference(
  muted: boolean,
  storages: { local?: Storage } = getBrowserStorages(),
): void {
  writeStorage(storages.local, MUTE_KEY, muted ? "true" : "false");
}

export function loadArenaThemePreference(
  storages: { local?: Storage } = getBrowserStorages(),
): "light" | "dark" {
  const stored = readStorage(storages.local, THEME_KEY);
  return stored === "dark" ? "dark" : "light";
}

export function saveArenaThemePreference(
  theme: "light" | "dark",
  storages: { local?: Storage } = getBrowserStorages(),
): void {
  writeStorage(storages.local, THEME_KEY, theme);
}
