import { createHmac, timingSafeEqual } from "node:crypto";
import { lookup as nodeDnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { getAllowedMediaHosts, getMediaProxySecret } from "./env";
import { MEDIA_PROXY_SECURITY_HEADERS } from "./security-headers";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MEDIA_CACHE_CONTROL = "public, max-age=86400, immutable";
const MAX_REDIRECTS = 3;
const UPSTREAM_TIMEOUT_MS = 8_000;

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export interface DnsAddressRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (
  hostname: string,
  options: { all: true },
) => Promise<DnsAddressRecord[]>;

export interface MediaProxyDependencies {
  fetchImpl?: typeof fetch;
  dnsLookup?: DnsLookupFn;
  secret?: string;
  allowedHosts?: string[];
}

export class MediaProxyForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaProxyForbiddenError";
  }
}

export function createMediaSignature(rawUrl: string, secret: string): string {
  return createHmac("sha256", secret).update(rawUrl).digest("base64url");
}

export function verifyMediaSignature(
  rawUrl: string,
  signature: string,
  secret: string,
): boolean {
  if (!rawUrl || !signature || !secret) {
    return false;
  }
  const expected = createMediaSignature(rawUrl, secret);
  const actualBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Generates a signed `/api/media-proxy` path for server-side ingestion layers.
 */
export function signMediaUrl(rawUrl: string, secret?: string): string {
  const trimmedUrl = rawUrl.trim();
  if (!trimmedUrl) {
    throw new Error("Cannot sign an empty media URL");
  }
  const resolvedSecret = secret?.trim() || getMediaProxySecret();
  const sig = createMediaSignature(trimmedUrl, resolvedSecret);
  return `/api/media-proxy?url=${encodeURIComponent(trimmedUrl)}&sig=${encodeURIComponent(sig)}`;
}

function isPrivateIpv4Tuple(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function parseIpv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const val = Number(part);
    if (val < 0 || val > 255) {
      return null;
    }
    nums.push(val);
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function expandIpv6Hextets(rawIp: string): number[] | null {
  const withoutZone = rawIp.split("%")[0]?.toLowerCase() ?? "";
  let working = withoutZone;

  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const ipv4Part = working.slice(lastColon + 1);
    const octets = parseIpv4(ipv4Part);
    if (!octets) {
      return null;
    }
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${high}:${low}`;
  }

  const doubleColonIndex = working.indexOf("::");
  if (doubleColonIndex !== -1) {
    if (working.indexOf("::", doubleColonIndex + 2) !== -1) {
      return null;
    }
    const leftRaw = working.slice(0, doubleColonIndex);
    const rightRaw = working.slice(doubleColonIndex + 2);
    const left = leftRaw ? leftRaw.split(":") : [];
    const right = rightRaw ? rightRaw.split(":") : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      return null;
    }
    const expanded = [
      ...left,
      ...Array.from({ length: missing }, () => "0"),
      ...right,
    ];
    return expanded.map((group) => Number.parseInt(group, 16));
  }

  const groups = working.split(":");
  if (groups.length !== 8) {
    return null;
  }
  return groups.map((group) => Number.parseInt(group, 16));
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleanIp = ip.trim().replace(/^\[|\]$/g, "");
  const version = isIP(cleanIp);
  if (version === 4) {
    const tuple = parseIpv4(cleanIp);
    return tuple ? isPrivateIpv4Tuple(tuple) : true;
  }
  if (version === 6) {
    const hextets = expandIpv6Hextets(cleanIp);
    if (!hextets || hextets.some((part) => Number.isNaN(part))) {
      return true;
    }
    const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    // :: (unspecified) and ::1 (loopback)
    if (
      h0 === 0 &&
      h1 === 0 &&
      h2 === 0 &&
      h3 === 0 &&
      h4 === 0 &&
      h5 === 0 &&
      h6 === 0 &&
      (h7 === 0 || h7 === 1)
    ) {
      return true;
    }
    // IPv4-mapped ::ffff:0:0/96 or IPv4-compatible ::/96
    if (
      h0 === 0 &&
      h1 === 0 &&
      h2 === 0 &&
      h3 === 0 &&
      h4 === 0 &&
      (h5 === 0xffff || h5 === 0)
    ) {
      return isPrivateIpv4Tuple([
        (h6 >> 8) & 0xff,
        h6 & 0xff,
        (h7 >> 8) & 0xff,
        h7 & 0xff,
      ]);
    }
    // fc00::/7 (Unique Local Addresses)
    if ((h0 & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (Link-local)
    if ((h0 & 0xffc0) === 0xfe80) return true;
    // ff00::/8 (Multicast)
    if ((h0 & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 (Documentation)
    if (h0 === 0x2001 && h1 === 0x0db8) return true;
    // 100::/64 (Discard-Only)
    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;
    return false;
  }
  return true;
}

export function isHostAllowed(hostname: string, allowedHosts: string[]): boolean {
  const normalizedHost = hostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalizedHost || allowedHosts.length === 0) {
    return false;
  }

  for (const pattern of allowedHosts) {
    const normalizedPattern = pattern.trim().toLowerCase().replace(/\.+$/, "");
    if (!normalizedPattern) {
      continue;
    }
    if (normalizedPattern.startsWith("*.")) {
      const suffix = normalizedPattern.slice(1); // ".example.com"
      if (normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length) {
        return true;
      }
    } else if (normalizedHost === normalizedPattern) {
      return true;
    }
  }
  return false;
}

const defaultDnsLookup: DnsLookupFn = async (hostname) => {
  const records = await nodeDnsLookup(hostname, { all: true });
  return records.map((record) => ({
    address: record.address,
    family: record.family,
  }));
};

export async function validateMediaTargetUrl(
  rawUrl: string,
  allowedHosts: string[],
  dnsLookup: DnsLookupFn = defaultDnsLookup,
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new MediaProxyForbiddenError("Invalid target URL");
  }

  if (parsed.protocol !== "https:") {
    throw new MediaProxyForbiddenError("Only HTTPS URLs are allowed");
  }
  if (parsed.username || parsed.password) {
    throw new MediaProxyForbiddenError("Credentials in URL are not allowed");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new MediaProxyForbiddenError("Missing hostname");
  }
  if (isIP(hostname) !== 0) {
    throw new MediaProxyForbiddenError("Direct IP hostnames are not allowed");
  }
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new MediaProxyForbiddenError("Internal hostnames are not allowed");
  }

  if (!isHostAllowed(hostname, allowedHosts)) {
    throw new MediaProxyForbiddenError("Target host is not in allowlist");
  }

  let addresses: DnsAddressRecord[];
  try {
    addresses = await dnsLookup(hostname, { all: true });
  } catch {
    throw new MediaProxyForbiddenError("DNS resolution failed for target host");
  }

  if (addresses.length === 0) {
    throw new MediaProxyForbiddenError("Target host resolved to no addresses");
  }

  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new MediaProxyForbiddenError("Target host resolved to a private IP");
    }
  }

  return parsed;
}

function isRedirectStatus(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  );
}

async function readResponseWithLimit(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array | null> {
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    return buffer.byteLength > maxBytes ? null : buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function jsonError(status: number, error: string, message: string): Response {
  return Response.json(
    { error, message },
    {
      status,
      headers: MEDIA_PROXY_SECURITY_HEADERS,
    },
  );
}

export async function handleMediaProxyRequest(
  request: Request,
  deps: MediaProxyDependencies = {},
): Promise<Response> {
  let secret: string;
  try {
    secret = deps.secret ?? getMediaProxySecret();
  } catch {
    return jsonError(500, "PROXY_MISCONFIGURED", "Media proxy secret is not configured");
  }

  const allowedHosts = deps.allowedHosts ?? getAllowedMediaHosts();
  const dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
  const fetchImpl = deps.fetchImpl ?? fetch;

  const requestUrl = new URL(request.url);
  const rawTargetUrl = requestUrl.searchParams.get("url") ?? "";
  const sig = requestUrl.searchParams.get("sig") ?? "";

  if (!verifyMediaSignature(rawTargetUrl, sig, secret)) {
    return jsonError(403, "FORBIDDEN", "Invalid or missing media signature");
  }

  let currentUrl: URL;
  try {
    currentUrl = await validateMediaTargetUrl(rawTargetUrl, allowedHosts, dnsLookup);
  } catch (error) {
    const message =
      error instanceof MediaProxyForbiddenError
        ? error.message
        : "Forbidden media target";
    return jsonError(403, "FORBIDDEN", message);
  }

  let upstreamResponse: Response;
  try {
    let redirectsFollowed = 0;
    while (true) {
      upstreamResponse = await fetchImpl(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (!isRedirectStatus(upstreamResponse.status)) {
        break;
      }

      await upstreamResponse.body?.cancel();
      redirectsFollowed += 1;
      if (redirectsFollowed > MAX_REDIRECTS) {
        return jsonError(403, "FORBIDDEN", "Too many redirects");
      }

      const location = upstreamResponse.headers.get("location");
      if (!location) {
        return jsonError(502, "UPSTREAM_ERROR", "Redirect response missing Location");
      }

      let nextUrlRaw: string;
      try {
        nextUrlRaw = new URL(location, currentUrl).toString();
      } catch {
        return jsonError(403, "FORBIDDEN", "Invalid redirect URL");
      }

      try {
        currentUrl = await validateMediaTargetUrl(nextUrlRaw, allowedHosts, dnsLookup);
      } catch (error) {
        const message =
          error instanceof MediaProxyForbiddenError
            ? error.message
            : "Redirect target forbidden";
        return jsonError(403, "FORBIDDEN", message);
      }
    }
  } catch {
    return jsonError(502, "UPSTREAM_ERROR", "Failed to fetch upstream media");
  }

  if (!upstreamResponse.ok) {
    await upstreamResponse.body?.cancel();
    return jsonError(
      502,
      "UPSTREAM_ERROR",
      `Upstream returned status ${upstreamResponse.status}`,
    );
  }

  const rawContentType = upstreamResponse.headers.get("content-type") ?? "";
  const normalizedContentType =
    rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";

  if (!ALLOWED_IMAGE_CONTENT_TYPES.has(normalizedContentType)) {
    await upstreamResponse.body?.cancel();
    return jsonError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Unsupported media content type",
    );
  }

  const contentLengthHeader = upstreamResponse.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
      await upstreamResponse.body?.cancel();
      return jsonError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Media payload exceeds 5 MB limit",
      );
    }
  }

  const bodyBytes = await readResponseWithLimit(upstreamResponse, MAX_IMAGE_BYTES);
  if (bodyBytes === null) {
    return jsonError(413, "PAYLOAD_TOO_LARGE", "Media payload exceeds 5 MB limit");
  }

  return new Response(Buffer.from(bodyBytes), {
    status: 200,
    headers: {
      "Content-Type": normalizedContentType,
      "Content-Length": String(bodyBytes.byteLength),
      "Cache-Control": MEDIA_CACHE_CONTROL,
      ...MEDIA_PROXY_SECURITY_HEADERS,
    },
  });
}
