export const LIVE_ROOM_SUBCOLLECTIONS = [
  "players",
  "answers",
  "secrets",
  "hackRequests",
  "events",
] as const;

export const EXPIRED_ROOM_GRACE_MS = 60 * 60 * 1000; // 1 hour grace window (CA07)
export const CLEANUP_PAGE_SIZE = 100;

export interface CleanupStoreAdapter {
  listExpiredLiveRoomPins(cutoffMs: number, limit: number): Promise<string[]>;
  deleteLiveRoomWithSubcollections(
    pin: string,
    subcollections: readonly string[],
  ): Promise<void>;
  listExpiredPublicRoomPins(cutoffMs: number, limit: number): Promise<string[]>;
  deletePublicRoom(pin: string): Promise<void>;
}

export interface CleanupSummary {
  cutoffMs: number;
  deletedLiveRooms: string[];
  deletedPublicRooms: string[];
}

export async function cleanupExpiredLiveRoomsCore(
  store: CleanupStoreAdapter,
  options: { nowMs?: number; graceMs?: number; maxIterations?: number } = {},
): Promise<CleanupSummary> {
  const nowMs = options.nowMs ?? Date.now();
  const graceMs = options.graceMs ?? EXPIRED_ROOM_GRACE_MS;
  const maxIterations = options.maxIterations ?? 50;
  const cutoffMs = nowMs - graceMs;

  const deletedLiveRooms: string[] = [];
  const deletedPublicSet = new Set<string>();

  for (let i = 0; i < maxIterations; i += 1) {
    const expiredPins = await store.listExpiredLiveRoomPins(
      cutoffMs,
      CLEANUP_PAGE_SIZE,
    );
    if (expiredPins.length === 0) break;
    for (const pin of expiredPins) {
      await store.deleteLiveRoomWithSubcollections(
        pin,
        LIVE_ROOM_SUBCOLLECTIONS,
      );
      await store.deletePublicRoom(pin);
      deletedLiveRooms.push(pin);
      deletedPublicSet.add(pin);
    }
    if (expiredPins.length < CLEANUP_PAGE_SIZE) break;
  }

  for (let i = 0; i < maxIterations; i += 1) {
    const expiredPublicPins = await store.listExpiredPublicRoomPins(
      cutoffMs,
      CLEANUP_PAGE_SIZE,
    );
    if (expiredPublicPins.length === 0) break;
    let progressed = 0;
    for (const pin of expiredPublicPins) {
      if (deletedPublicSet.has(pin)) continue;
      await store.deletePublicRoom(pin);
      deletedPublicSet.add(pin);
      progressed += 1;
    }
    if (expiredPublicPins.length < CLEANUP_PAGE_SIZE || progressed === 0) break;
  }

  return {
    cutoffMs,
    deletedLiveRooms,
    deletedPublicRooms: [...deletedPublicSet],
  };
}
