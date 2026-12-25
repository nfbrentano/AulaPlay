"use client";

import {
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type DocumentData,
  type Transaction,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseClientConfigured } from "./firebase-client";
import { LIVE_ROOM_TTL_MS } from "./live-room-firestore";
import {
  parseTeamCount,
  pickSmallestTeam,
  planShuffle,
  teamIdAt,
  teamIndex,
} from "./live-room-teams";

/**
 * Team writes of the teacher screen. Each one is a transaction over the students
 * and the size of each team, kept in the room, so two open tabs cannot unbalance
 * the teams or assign a student twice.
 */

/** Students assigned per transaction. */
const ASSIGN_CHUNK = 100;

interface RoomTeams {
  phase: string;
  sizes: number[];
}

async function readRoomTeams(
  tx: Transaction,
  pin: string,
): Promise<RoomTeams | null> {
  const snap = await tx.get(doc(getFirebaseDb(), "liveRooms", pin));
  const data = snap.data();
  const teamCount = parseTeamCount(data?.teamCount);
  if (!data || !teamCount) return null;
  const stored = Array.isArray(data.teamSizes) ? data.teamSizes : [];
  return {
    phase: String(data.phase),
    sizes: Array.from({ length: teamCount }, (_, i) => Number(stored[i]) || 0),
  };
}

function writeSizes(tx: Transaction, pin: string, sizes: number[]): void {
  tx.update(doc(getFirebaseDb(), "liveRooms", pin), {
    teamSizes: sizes.map((size) => Math.max(0, size)),
    updatedAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + LIVE_ROOM_TTL_MS),
  });
}

function playerRef(pin: string, playerId: string) {
  return doc(getFirebaseDb(), "liveRooms", pin, "players", playerId);
}

async function readPlayers(
  tx: Transaction,
  pin: string,
  playerIds: readonly string[],
): Promise<Array<{ playerId: string; data: DocumentData }>> {
  const snaps = await Promise.all(
    playerIds.map((id) => tx.get(playerRef(pin, id))),
  );
  return snaps.flatMap((snap, i) => {
    const data = snap.data();
    return data ? [{ playerId: playerIds[i]!, data }] : [];
  });
}

/** Whether this student is included in the size of their team. */
function isCounted(data: DocumentData): boolean {
  return teamIndex(data.teamId) >= 0 && data.teamReleased !== true;
}

/** Puts students without a team in one of the smallest ones. */
export async function assignLiveRoomTeams(
  pin: string,
  playerIds: readonly string[],
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  for (let start = 0; start < playerIds.length; start += ASSIGN_CHUNK) {
    const chunk = playerIds.slice(start, start + ASSIGN_CHUNK);
    await runTransaction(getFirebaseDb(), async (tx) => {
      const room = await readRoomTeams(tx, pin);
      if (!room || room.phase === "FINISHED") return;
      const pending = (await readPlayers(tx, pin, chunk)).filter(
        ({ data }) => !data.teamId && !data.kicked && !data.left,
      );
      if (pending.length === 0) return;
      for (const { playerId } of pending) {
        const index = pickSmallestTeam(room.sizes);
        room.sizes[index]! += 1;
        tx.update(playerRef(pin, playerId), {
          teamId: teamIdAt(index),
          teamReleased: false,
        });
      }
      writeSizes(tx, pin, room.sizes);
    });
  }
}

/** Only before the match starts. */
export async function moveLiveRoomPlayer(
  pin: string,
  playerId: string,
  teamId: string,
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  await runTransaction(getFirebaseDb(), async (tx) => {
    const room = await readRoomTeams(tx, pin);
    const target = teamIndex(teamId);
    if (!room || room.phase !== "LOBBY") return;
    if (target < 0 || target >= room.sizes.length) return;
    const [player] = await readPlayers(tx, pin, [playerId]);
    if (!player || player.data.teamId === teamId) return;
    if (isCounted(player.data)) room.sizes[teamIndex(player.data.teamId)]! -= 1;
    room.sizes[target]! += 1;
    tx.update(playerRef(pin, playerId), { teamId, teamReleased: false });
    writeSizes(tx, pin, room.sizes);
  });
}

/** Draws everyone again, all or nothing. Only before the match starts. */
export async function shuffleLiveRoomTeams(
  pin: string,
  playerIds: readonly string[],
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  await runTransaction(getFirebaseDb(), async (tx) => {
    const room = await readRoomTeams(tx, pin);
    if (!room || room.phase !== "LOBBY") return;
    const present = (await readPlayers(tx, pin, playerIds)).filter(
      ({ data }) => !data.kicked && !data.left,
    );
    const plan = planShuffle(
      present.map((p) => p.playerId),
      room.sizes.length,
    );
    for (const [playerId, index] of plan.assignments) {
      tx.update(playerRef(pin, playerId), {
        teamId: teamIdAt(index),
        teamReleased: false,
      });
    }
    writeSizes(tx, pin, plan.sizes);
  });
}

/** Removes a student of a team room and frees their place. */
export async function removeLiveRoomTeamPlayer(
  pin: string,
  playerId: string,
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  await runTransaction(getFirebaseDb(), async (tx) => {
    const room = await readRoomTeams(tx, pin);
    const [player] = await readPlayers(tx, pin, [playerId]);
    if (!room || !player) return;
    const counted = isCounted(player.data);
    tx.update(playerRef(pin, playerId), {
      kicked: true,
      lastActiveAt: serverTimestamp(),
      ...(counted ? { teamReleased: true } : {}),
    });
    if (counted) {
      room.sizes[teamIndex(player.data.teamId)]! -= 1;
      writeSizes(tx, pin, room.sizes);
    }
  });
}

/** Frees the place of students who left without answering anything. */
export async function releaseLiveRoomTeamPlaces(
  pin: string,
  playerIds: readonly string[],
): Promise<void> {
  if (!isFirebaseClientConfigured() || playerIds.length === 0) return;
  await runTransaction(getFirebaseDb(), async (tx) => {
    const room = await readRoomTeams(tx, pin);
    if (!room || room.phase === "FINISHED") return;
    const leaving = (await readPlayers(tx, pin, playerIds)).filter(
      ({ data }) => data.left === true && isCounted(data),
    );
    if (leaving.length === 0) return;
    for (const { playerId, data } of leaving) {
      room.sizes[teamIndex(data.teamId)]! -= 1;
      tx.update(playerRef(pin, playerId), { teamReleased: true });
    }
    writeSizes(tx, pin, room.sizes);
  });
}
