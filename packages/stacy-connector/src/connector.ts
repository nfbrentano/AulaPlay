export const DEFAULT_LOUSA_ORIGIN = "https://lousa.stacy-addons.app";
export const CONNECTOR_CLEANUP_TIMEOUT_MS = 15_000;
export const MAX_INLINE_FRAGMENT_CHARS = 240_000;

export interface LousaReadyMessage {
  type: "LOUSA_READY";
  nonce: string;
}

export interface LousaAckMessage {
  type: "LOUSA_ACK";
  nonce: string;
}

export interface StacyLessonPayloadMessage {
  type: "STACY_LESSON_PAYLOAD";
  nonce: string;
  payload: unknown;
}

export interface LaunchHandle {
  nonce: string;
  cancel: () => void;
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function generateNonce(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function encodePayloadFragment(payload: unknown): string | null {
  try {
    const json = JSON.stringify(payload);
    if (!json) {
      return null;
    }
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const encoded = btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return encoded.length <= MAX_INLINE_FRAGMENT_CHARS ? encoded : null;
  } catch {
    return null;
  }
}

export function buildFragmentLaunchUrl(
  lessonPayload: unknown,
  lousaOrigin: string = DEFAULT_LOUSA_ORIGIN,
  returnUrl?: string,
): string | null {
  const encoded = encodePayloadFragment(lessonPayload);
  if (!encoded) {
    return null;
  }
  const targetOrigin = normalizeOrigin(lousaOrigin);
  const query = new URLSearchParams({ mode: "fragment" });
  if (returnUrl) {
    query.set("returnUrl", returnUrl);
  }
  return `${targetOrigin}/launch?${query.toString()}#payload=${encoded}`;
}

/**
 * Opens Lousa Viva in a new tab and completes the secure Level 1 handshake.
 * Attaches a `#payload=<base64url>` fragment when <= 240 KB so the launch
 * succeeds even if `Cross-Origin-Opener-Policy` severs `window.opener`,
 * while keeping the `postMessage` listener active for larger payloads.
 */
export function launchLousaViva(
  lessonPayload: unknown,
  lousaOrigin: string = DEFAULT_LOUSA_ORIGIN,
  win: Window = window,
): LaunchHandle {
  const targetOrigin = normalizeOrigin(lousaOrigin);
  const nonce = generateNonce();
  const openerOrigin = encodeURIComponent(win.location.origin);
  const encodedFragment = encodePayloadFragment(lessonPayload);
  const fragmentSuffix = encodedFragment ? `#payload=${encodedFragment}` : "";
  const targetUrl = `${targetOrigin}/launch?mode=postmessage&nonce=${encodeURIComponent(nonce)}&openerOrigin=${openerOrigin}${fragmentSuffix}`;

  const openedWindow = win.open(targetUrl, "_blank");
  if (!openedWindow) {
    throw new Error("Pop-up bloqueado pelo navegador.");
  }

  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;
    win.removeEventListener("message", onMessage);
    clearTimeout(timeoutId);
  };

  const onMessage = (event: MessageEvent<unknown>) => {
    if (event.origin !== targetOrigin) {
      return;
    }
    const data = event.data as
      | { type?: unknown; nonce?: unknown }
      | null
      | undefined;
    if (!data || data.nonce !== nonce) {
      return;
    }

    if (data.type === "LOUSA_READY") {
      const reply: StacyLessonPayloadMessage = {
        type: "STACY_LESSON_PAYLOAD",
        nonce,
        payload: lessonPayload,
      };
      openedWindow.postMessage(reply, targetOrigin);
    } else if (data.type === "LOUSA_ACK") {
      cleanup();
    }
  };

  win.addEventListener("message", onMessage);
  const timeoutId = setTimeout(cleanup, CONNECTOR_CLEANUP_TIMEOUT_MS);

  return { nonce, cancel: cleanup };
}
