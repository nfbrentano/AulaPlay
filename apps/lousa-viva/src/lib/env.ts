export function parseCommaSeparatedList(rawValue: string | undefined): string[] {
  if (!rawValue) {
    return [];
  }
  return rawValue
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

export function getMediaProxySecret(): string {
  const secret = process.env.MEDIA_PROXY_SECRET?.trim();
  if (!secret) {
    throw new Error("MEDIA_PROXY_SECRET environment variable is not configured");
  }
  return secret;
}

export function getAllowedMediaHosts(): string[] {
  return parseCommaSeparatedList(process.env.ALLOWED_MEDIA_HOSTS);
}

export function getAllowedStacyOrigins(): string[] {
  const configured = parseCommaSeparatedList(process.env.ALLOWED_STACY_ORIGINS);
  if (configured.length > 0) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return [
      "https://beta.e-stacy.com.br",
      "https://app.e-stacy.com.br",
      "https://e-stacy.com.br",
      "https://*.e-stacy.com.br",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ];
  }
  return [
    "https://beta.e-stacy.com.br",
    "https://app.e-stacy.com.br",
    "https://e-stacy.com.br",
    "https://*.e-stacy.com.br",
  ];
}

export function getStacyApiBaseUrl(): string {
  return (
    process.env.STACY_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:3000/api/dev/mock-stacy"
  );
}

export function isStacySimulatorEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ENABLE_STACY_SIMULATOR === "true"
  );
}

export function getIngestRateLimitMax(): number {
  const raw = Number(process.env.INGEST_RATE_LIMIT_MAX);
  return Number.isInteger(raw) && raw > 0 ? raw : 20;
}

export function getIngestRateLimitWindowSeconds(): number {
  const raw = Number(process.env.INGEST_RATE_LIMIT_WINDOW_SECONDS);
  return Number.isInteger(raw) && raw > 0 ? raw : 600;
}

export function getAiProxyServerKeyRateLimit(): number {
  const raw = Number(process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT);
  return Number.isInteger(raw) && raw > 0 ? raw : 20;
}

export function getTrustedProxyCount(): number {
  const rawValue = process.env.TRUSTED_PROXY_COUNT?.trim();
  if (!rawValue) {
    return 1;
  }
  const parsed = Number(rawValue);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 1;
}

export function getAllowedWebhookHosts(): string[] {
  const configured = parseCommaSeparatedList(process.env.ALLOWED_WEBHOOK_HOSTS);
  if (configured.length > 0) {
    return configured;
  }
  return ["api.e-stacy.com.br", "beta.e-stacy.com.br"];
}

export function getPublicAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:3000"
  );
}

export function getRealtimeWsUrl(): string {
  return (
    process.env.NEXT_PUBLIC_REALTIME_WS_URL?.trim().replace(/\/+$/, "") ||
    "ws://127.0.0.1:1999"
  );
}
