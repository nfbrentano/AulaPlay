import type { GameSessionSummary, PublicGameSession } from "@lousa-viva/contracts";
import { pickDeckLanguages } from "./content-language";
import type { MatchState } from "./game-engine";
import { deleteMatchSourceRoom } from "./live-room-firestore";
import {
  loadDeviceRecord,
  removeDeviceMatch,
  saveDeviceRecord,
  saveMatchSummary,
  type DeviceMatchRecord,
} from "./match-storage";
import {
  assertMatchReachable,
  createMatchRecord,
  deleteTeacherMatch,
  type SavedTeacherSessionEntry,
} from "./teacher-firestore";

export function createMatchId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Deterministic, so finishing the same room twice cannot create two records. */
export function roomMatchId(room: { pin: string; createdAtMs: number }): string {
  return `r-${room.pin}-${room.createdAtMs.toString(36)}`;
}

/** Old records use the lobby code as their id and keep the old address. */
export function matchReportPath(sessionCode: string, matchId: string): string {
  const base = `/results/${encodeURIComponent(sessionCode)}`;
  return matchId === sessionCode ? base : `${base}?partida=${encodeURIComponent(matchId)}`;
}

export function sessionFromMatchState(state: MatchState): PublicGameSession {
  const startedAt = new Date(state.startedAtMs ?? Date.now()).toISOString();
  return {
    sessionId: state.sessionId,
    source: state.source,
    gameDeck: {
      deckId: state.deckId,
      lessonId: state.lessonId,
      contentHash: "local",
      title: state.lessonTitle,
      metadata: {
        subject: state.subject,
        grade: state.grade,
        ...pickDeckLanguages(state),
        bnccCodes: state.bnccCodes,
        extractionMode: "deterministic",
      },
      questions: state.questions,
      createdAt: startedAt,
    },
    createdAt: startedAt,
    expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
    ...(state.returnUrl ? { returnUrl: state.returnUrl } : {}),
  };
}

const inFlight = new Map<string, Promise<DeviceMatchRecord>>();

/** The save still running for this match, if this page started one. */
export function pendingMatchSave(matchId: string): Promise<DeviceMatchRecord> | null {
  return inFlight.get(matchId) ?? null;
}

/** Sends a device record to the account. Used at the end of the game and by "Try again". */
export function saveMatchToAccount(
  uid: string,
  record: DeviceMatchRecord,
): Promise<DeviceMatchRecord> {
  const running = inFlight.get(record.matchId);
  if (running) return running;

  saveDeviceRecord({ ...record, save: "pending" });
  const task = createMatchRecord(uid, record)
    .then((result) => {
      const rest = { ...record };
      delete rest.failure;
      const next: DeviceMatchRecord = result.ok
        ? { ...rest, save: "saved" }
        : { ...rest, save: "failed", failure: result.reason };
      saveDeviceRecord(next);
      return next;
    })
    .finally(() => inFlight.delete(record.matchId));
  inFlight.set(record.matchId, task);
  return task;
}

/**
 * The only place a finished match is written: opening a report never does it.
 * Without a login the match stays on this device.
 *
 * Wait for it before leaving the game screen: in the static export the change to
 * the report reloads the page, which would cut the save off.
 */
export function recordFinishedMatch(
  uid: string | null,
  input: {
    matchId: string;
    session: PublicGameSession;
    summary: GameSessionSummary;
    classGroup?: string;
    room?: { pin: string; createdAtMs: number };
  },
): Promise<unknown> {
  saveMatchSummary(input.summary);
  if (loadDeviceRecord(input.matchId)) {
    return pendingMatchSave(input.matchId) ?? Promise.resolve();
  }
  const record: DeviceMatchRecord = { ...input, save: uid ? "pending" : "none" };
  saveDeviceRecord(record);
  return uid ? saveMatchToAccount(uid, record) : Promise.resolve();
}

/**
 * Deletes the source room (nicknames and answers), then the record, then the
 * copy on this device. Throws without removing the record when a step fails.
 */
export async function deleteMatch(
  uid: string,
  entry: SavedTeacherSessionEntry,
): Promise<void> {
  await assertMatchReachable(uid, entry.sessionId);
  if (entry.room) await deleteMatchSourceRoom(uid, entry.room);
  await deleteTeacherMatch(uid, entry.sessionId);
  removeDeviceMatch(entry.sessionId, entry.session.sessionId, entry.summary?.completedAt);
}
