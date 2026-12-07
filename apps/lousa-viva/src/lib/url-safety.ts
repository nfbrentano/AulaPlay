import { isOriginAllowed } from "./launch-protocol";
import { isHostAllowed, signMediaUrl } from "./media-proxy";
export { validatePin } from "./pin";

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

export function validateCallbackWebhookUrl(
  rawUrl: string,
  allowedWebhookHosts: string[],
  isDev: boolean = process.env.NODE_ENV !== "production",
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const isLocalDevHttp =
    isDev &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

  if (parsed.protocol !== "https:" && !isLocalDevHttp) {
    return false;
  }

  return (
    isLocalDevHttp || isHostAllowed(parsed.hostname, allowedWebhookHosts)
  );
}

/**
 * Preserves safe local `/demos/...` assets, signs allowed external media hosts
 * with `/api/media-proxy`, and silently discards unauthorized hosts.
 */
export function processSlideImageUrl(
  rawUrl: string | undefined,
  allowedMediaHosts: string[],
  secret?: string,
): string | undefined {
  if (!rawUrl) {
    return undefined;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return undefined;
  }

  if (
    trimmed.startsWith("/demos/") &&
    !trimmed.includes("..") &&
    !trimmed.includes("\\") &&
    !trimmed.includes("//") &&
    !trimmed.includes("\0")
  ) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== "https:") {
    return undefined;
  }

  if (!isHostAllowed(parsed.hostname, allowedMediaHosts)) {
    return undefined;
  }

  if (!secret?.trim()) {
    return undefined;
  }

  return signMediaUrl(parsed.toString(), secret);
}
