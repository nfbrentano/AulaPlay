import { randomInt, randomUUID } from "node:crypto";
import type { GameSession, SessionStore } from "@lousa-viva/contracts";
import QRCode from "qrcode";
import { getPublicAppUrl, getRealtimeWsUrl } from "./env";
import { validatePin } from "./pin";
import { getSessionStore } from "./session-store";

export const ROOM_TTL_SECONDS = 4 * 60 * 60; // 4 hours

export interface StoredRoomRecord {
  pin: string;
  sessionId: string;
  hostToken: string;
  createdAt: string;
}

export interface ProvisionRoomResult {
  pin: string;
  joinUrl: string;
  qrSvg: string;
  hostToken: string;
  realtimeWsUrl: string;
}

export async function provisionRealtimeRoom(
  sessionId: string,
  deps: {
    sessionStore?: SessionStore;
    appUrl?: string;
    realtimeWsUrl?: string;
    randomPin?: () => string;
  } = {},
): Promise<ProvisionRoomResult | null> {
  const store = deps.sessionStore ?? getSessionStore();
  const session = await store.get<GameSession>(`session:${sessionId}`);
  if (!session) {
    return null;
  }

  let pin = "";
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate =
      deps.randomPin?.() ?? String(randomInt(100_000, 1_000_000));
    const existing = await store.get<StoredRoomRecord>(`room:${candidate}`);
    if (!existing) {
      pin = candidate;
      break;
    }
  }

  if (!pin) {
    throw new Error("Could not allocate a unique 6-digit room PIN");
  }

  const hostToken = randomUUID();
  const appUrl = (deps.appUrl ?? getPublicAppUrl()).replace(/\/+$/, "");
  const realtimeWsUrl = (deps.realtimeWsUrl ?? getRealtimeWsUrl()).replace(
    /\/+$/,
    "",
  );
  const joinUrl = `${appUrl}/j/${pin}`;
  const qrSvg = await QRCode.toString(joinUrl, {
    type: "svg",
    width: 280,
    margin: 2,
  });

  const record: StoredRoomRecord = {
    pin,
    sessionId,
    hostToken,
    createdAt: new Date().toISOString(),
  };

  await store.set(`room:${pin}`, record, ROOM_TTL_SECONDS);

  return {
    pin,
    joinUrl,
    qrSvg,
    hostToken,
    realtimeWsUrl,
  };
}

export async function lookupRealtimeRoom(
  rawPin: string,
  deps: { sessionStore?: SessionStore; realtimeWsUrl?: string } = {},
): Promise<{ exists: true; pin: string; realtimeWsUrl: string } | null> {
  const pin = validatePin(rawPin);
  if (!pin) {
    return null;
  }
  const store = deps.sessionStore ?? getSessionStore();
  const record = await store.get<StoredRoomRecord>(`room:${pin}`);
  if (!record) {
    return null;
  }
  return {
    exists: true,
    pin: record.pin,
    realtimeWsUrl: (deps.realtimeWsUrl ?? getRealtimeWsUrl()).replace(
      /\/+$/,
      "",
    ),
  };
}
