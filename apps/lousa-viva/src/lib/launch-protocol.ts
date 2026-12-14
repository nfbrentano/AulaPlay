export const MAX_FRAGMENT_PAYLOAD_BYTES = 512 * 1024;

export function encodePayloadToBase64Url(payload: unknown): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodePayloadFromBase64Url(
  encoded: string,
): { ok: true; payload: unknown } | { ok: false; error: string } {
  const trimmed = encoded.trim();
  if (!trimmed) {
    return { ok: false, error: "Payload vazio no fragmento da URL." };
  }
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(trimmed)) {
    return { ok: false, error: "Formato base64url inválido no fragmento." };
  }

  try {
    const padded = trimmed
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(trimmed.length / 4) * 4, "=");
    const binary = atob(padded);
    if (binary.length > MAX_FRAGMENT_PAYLOAD_BYTES) {
      return {
        ok: false,
        error: "O payload enviado no fragmento excede o limite de 512 KB.",
      };
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonText = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, payload: JSON.parse(jsonText) as unknown };
  } catch {
    return {
      ok: false,
      error: "Não foi possível decodificar os slides enviados no fragmento.",
    };
  }
}

export function extractFragmentPayloadFromHash(
  hash: string,
): { present: false } | { present: true; ok: true; payload: unknown } | { present: true; ok: false; error: string } {
  const normalizedHash = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!normalizedHash) {
    return { present: false };
  }
  const hashParams = new URLSearchParams(normalizedHash);
  if (!hashParams.has("payload")) {
    return { present: false };
  }
  const rawValue = hashParams.get("payload") ?? "";
  const decoded = decodePayloadFromBase64Url(rawValue);
  if (!decoded.ok) {
    return { present: true, ok: false, error: decoded.error };
  }
  return { present: true, ok: true, payload: decoded.payload };
}

export function isOriginAllowed(
  rawOrigin: string,
  allowedOrigins: string[],
): boolean {
  const normalizedOrigin = rawOrigin.trim().toLowerCase().replace(/\/+$/, "");
  if (!normalizedOrigin) {
    return false;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(normalizedOrigin);
  } catch {
    return false;
  }

  for (const rawPattern of allowedOrigins) {
    const pattern = rawPattern.trim().toLowerCase().replace(/\/+$/, "");
    if (!pattern) {
      continue;
    }
    if (normalizedOrigin === pattern) {
      return true;
    }

    const wildcardMatch = pattern.match(/^(https?):\/\/\*\.(.+)$/);
    if (wildcardMatch) {
      const scheme = wildcardMatch[1]!;
      const baseHost = wildcardMatch[2]!;
      if (
        parsedOrigin.protocol === `${scheme}:` &&
        parsedOrigin.port === "" &&
        parsedOrigin.hostname.endsWith(`.${baseHost}`) &&
        parsedOrigin.hostname.length > baseHost.length + 1
      ) {
        return true;
      }
    }
  }

  return false;
}

export function isValidPostMessagePayloadEvent(
  event: { origin: string; data: unknown },
  expectedNonce: string,
  allowedOrigins: string[],
): { ok: true; payload: unknown } | { ok: false } {
  if (!isOriginAllowed(event.origin, allowedOrigins)) {
    return { ok: false };
  }

  const data = event.data as
    | { type?: unknown; nonce?: unknown; payload?: unknown }
    | null
    | undefined;

  if (
    !data ||
    data.type !== "STACY_LESSON_PAYLOAD" ||
    data.nonce !== expectedNonce ||
    data.payload === undefined
  ) {
    return { ok: false };
  }

  return { ok: true, payload: data.payload };
}

export function extractTokenFromLocation(search: string, hash: string): string {
  const searchParams = new URLSearchParams(search);
  const queryToken = searchParams.get("token")?.trim();
  if (queryToken) {
    return queryToken;
  }

  const normalizedHash = hash.startsWith("#") ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(normalizedHash);
  return hashParams.get("token")?.trim() ?? "";
}

export function stripSensitiveParamsFromUrl(currentHref: string): string {
  const parsed = new URL(currentHref);
  parsed.searchParams.delete("token");
  parsed.searchParams.delete("payload");

  if (parsed.hash) {
    const rawHash = parsed.hash.slice(1);
    const hashParams = new URLSearchParams(rawHash);
    let mutated = false;
    if (hashParams.has("token")) {
      hashParams.delete("token");
      mutated = true;
    }
    if (hashParams.has("payload")) {
      hashParams.delete("payload");
      mutated = true;
    }
    if (mutated) {
      const remainingHash = hashParams.toString();
      parsed.hash = remainingHash ? `#${remainingHash}` : "";
    }
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function validateReturnUrl(
  rawUrl: string | undefined,
  allowedOrigins: string[],
  isDev: boolean = process.env.NODE_ENV !== "production",
): string | undefined {
  if (!rawUrl) {
    return undefined;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (parsed.username || parsed.password) {
    return undefined;
  }

  const isLocalDevHttp =
    isDev &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

  if (parsed.protocol !== "https:" && !isLocalDevHttp) {
    return undefined;
  }

  if (!isOriginAllowed(parsed.origin, allowedOrigins)) {
    return undefined;
  }

  return parsed.toString();
}
