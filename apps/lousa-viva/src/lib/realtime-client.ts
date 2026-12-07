export function buildPartyWebSocketUrl(baseWsUrl: string, pin: string): string {
  const cleanBase = baseWsUrl.trim().replace(/\/+$/, "");
  return `${cleanBase}/party/${encodeURIComponent(pin)}`;
}

export interface QrRoomCredentials {
  pin: string;
  hostToken: string;
  realtimeWsUrl: string;
  joinUrl: string;
  qrSvg: string;
}

const QR_ROOM_KEY_PREFIX = "lousa:qr-room:";

export function saveQrRoomCredentials(
  sessionId: string,
  creds: QrRoomCredentials,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${QR_ROOM_KEY_PREFIX}${sessionId}`,
      JSON.stringify(creds),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadQrRoomCredentials(
  sessionId: string,
): QrRoomCredentials | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(
      `${QR_ROOM_KEY_PREFIX}${sessionId}`,
    );
    return raw ? (JSON.parse(raw) as QrRoomCredentials) : null;
  } catch {
    return null;
  }
}
