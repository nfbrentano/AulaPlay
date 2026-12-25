import type {
  CanonicalLessonSource,
  GameDeck,
  GameSessionSummary,
  PublicGameSession,
} from "@lousa-viva/contracts";
import { createInitialMatchState, type MatchState } from "./game-engine";
import { normalizeQuestionType } from "./question-rules";

const MATCH_PREFIX = "lousa:match:";
const SUMMARY_PREFIX = "lousa:summary:";
const RECORD_PREFIX = "lousa:record:";
const STORAGE_INDEX_KEY = "lousa:storage:index";
const MUTE_KEY = "lousa:audio-muted";

export const MAX_LOCAL_STORED_SESSIONS = 15;
export const MAX_LOCAL_STORED_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface StoredSessionIndexEntry {
  sessionId: string;
  updatedAt: number;
  /** Has edits not saved to an account: counted apart from played sessions. */
  draft?: boolean;
}

function readIndex(local: Storage): StoredSessionIndexEntry[] {
  const raw = readStorage(local, STORAGE_INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredSessionIndexEntry =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof (item as StoredSessionIndexEntry).sessionId === "string" &&
            typeof (item as StoredSessionIndexEntry).updatedAt === "number",
        ),
    );
  } catch {
    return [];
  }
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
  /** Leave out to keep what the entry already says. */
  draft?: boolean,
): void {
  if (!local) return;
  let entries = readIndex(local);

  if (touchSessionId) {
    const isDraft =
      draft ??
      entries.find((e) => e.sessionId === touchSessionId)?.draft ??
      false;
    entries = entries.filter((e) => e.sessionId !== touchSessionId);
    entries.unshift({
      sessionId: touchSessionId,
      updatedAt: nowMs,
      ...(isDraft ? { draft: true } : {}),
    });
  }

  entries.sort((a, b) => b.updatedAt - a.updatedAt);

  const kept: StoredSessionIndexEntry[] = [];
  const evicted: string[] = [];
  let drafts = 0;
  let others = 0;

  for (const entry of entries) {
    const expired = nowMs - entry.updatedAt > MAX_LOCAL_STORED_AGE_MS;
    const count = entry.draft ? drafts : others;
    if (expired || count >= MAX_LOCAL_STORED_SESSIONS) {
      evicted.push(entry.sessionId);
    } else {
      kept.push(entry);
      if (entry.draft) drafts += 1;
      else others += 1;
    }
  }

  for (const oldId of evicted) {
    removeStorage(local, `${MATCH_PREFIX}${oldId}`);
    removeStorage(local, `${SUMMARY_PREFIX}${oldId}`);
    removeStorage(local, `${RECORD_PREFIX}${oldId}`);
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
  pruneLocalMatchStorage(
    storages.local,
    state.sessionId,
    nowMs,
    Boolean(state.edited),
  );
}

export interface DraftSummary {
  sessionId: string;
  title: string;
  questionCount: number;
  updatedAt: number;
  expiresAt: number;
}

/** Games with unsaved edits of this account (null: created signed out). */
export function listDraftMatches(
  ownerUid: string | null,
  storages: { local?: Storage } = getBrowserStorages(),
  nowMs: number = Date.now(),
): DraftSummary[] {
  const local = storages.local;
  if (!local) return [];
  return readIndex(local).flatMap((entry) => {
    if (!entry.draft || nowMs - entry.updatedAt > MAX_LOCAL_STORED_AGE_MS) {
      return [];
    }
    const state = loadMatchState(entry.sessionId, { local });
    if (!state?.edited || (state.ownerUid ?? null) !== ownerUid) return [];
    return [
      {
        sessionId: entry.sessionId,
        title: state.lessonTitle,
        questionCount: state.questions.length,
        updatedAt: entry.updatedAt,
        expiresAt: entry.updatedAt + MAX_LOCAL_STORED_AGE_MS,
      },
    ];
  });
}

export function discardMatch(
  sessionId: string,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): void {
  const key = `${MATCH_PREFIX}${sessionId}`;
  removeStorage(storages.session, key);
  removeStorage(storages.local, key);
  if (storages.local) {
    writeStorage(
      storages.local,
      STORAGE_INDEX_KEY,
      JSON.stringify(
        readIndex(storages.local).filter((e) => e.sessionId !== sessionId),
      ),
    );
  }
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
    const state = JSON.parse(raw) as MatchState;
    return Array.isArray(state.questions)
      ? { ...state, questions: state.questions.map(normalizeQuestionType) }
      : state;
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

/** A finished match kept on this device until (and after) it reaches the account. */
export interface DeviceMatchRecord {
  matchId: string;
  session: PublicGameSession;
  summary: GameSessionSummary;
  classGroup?: string;
  room?: { pin: string; createdAtMs: number };
  /** "none": played without login, stays only on the device. */
  save: "pending" | "saved" | "failed" | "none";
  failure?: "too_large" | "network";
}

export function saveDeviceRecord(
  record: DeviceMatchRecord,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
  nowMs: number = Date.now(),
): void {
  const serialized = JSON.stringify(record);
  const key = `${RECORD_PREFIX}${record.matchId}`;
  writeStorage(storages.session, key, serialized);
  writeStorage(storages.local, key, serialized);
  pruneLocalMatchStorage(storages.local, record.matchId, nowMs);
}

export function loadDeviceRecord(
  matchId: string,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): DeviceMatchRecord | null {
  const key = `${RECORD_PREFIX}${matchId}`;
  const raw =
    readStorage(storages.session, key) ?? readStorage(storages.local, key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DeviceMatchRecord;
  } catch {
    return null;
  }
}

/**
 * Removes a deleted match from this device. The "last result of this lobby"
 * summary is only removed when it belongs to the same match.
 */
export function removeDeviceMatch(
  matchId: string,
  sessionCode: string,
  completedAt: string | undefined,
  storages: { session?: Storage; local?: Storage } = getBrowserStorages(),
): void {
  const last = loadMatchSummary(sessionCode, storages);
  for (const storage of [storages.session, storages.local]) {
    removeStorage(storage, `${RECORD_PREFIX}${matchId}`);
    if (matchId === sessionCode || last?.completedAt === completedAt) {
      removeStorage(storage, `${SUMMARY_PREFIX}${sessionCode}`);
    }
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

const OPEN_EDITOR_PREFIX = "lousa:open-editor:";

/** Asks the lobby of this session to open with the question editor showing. */
export function requestOpenEditor(sessionId: string): void {
  writeStorage(
    getBrowserStorages().session,
    `${OPEN_EDITOR_PREFIX}${sessionId}`,
    "1",
  );
}

export function consumeOpenEditorRequest(sessionId: string): boolean {
  const { session } = getBrowserStorages();
  const key = `${OPEN_EDITOR_PREFIX}${sessionId}`;
  const requested = readStorage(session, key) === "1";
  if (requested) removeStorage(session, key);
  return requested;
}
