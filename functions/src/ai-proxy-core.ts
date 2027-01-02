import crypto from "node:crypto";

export type AiProviderId = "gemini" | "nvidia_nim";
export type AiUsageScopeType = "school" | "teacher" | "all_teachers";
export type AiUsageType =
  | "import_text"
  | "import_file"
  | "import_images"
  | "regenerate"
  | "reinforcement"
  | "translate"
  | "fact_search"
  | "shorten_anagram"
  | "generate_diagram_svg"
  | "generate_image_raster";

export const VALID_USAGE_TYPES = new Set<AiUsageType>([
  "import_text",
  "import_file",
  "import_images",
  "regenerate",
  "reinforcement",
  "translate",
  "fact_search",
  "shorten_anagram",
  "generate_diagram_svg",
  "generate_image_raster",
]);

export const NVIDIA_CHAT_COMPLETIONS_URL =
  "https://integrate.api.nvidia.com/v1/chat/completions";
export const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_API_REVISION = "2026-06-01";
export const DEFAULT_RASTER_OUTPUT_TOKENS = 1120;
export const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

export const MAX_TEXT_PAYLOAD_BYTES = 256 * 1024;
export const MAX_MULTIMODAL_PAYLOAD_BYTES = 10 * 1024 * 1024;
export const DEFAULT_RATE_LIMIT_PER_HOUR = 120;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 35_000;

export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
] as const;

export interface StoredAiKeyDoc {
  keyId: string;
  label: string;
  provider: AiProviderId;
  model: string;
  apiKey: string;
  scope: AiUsageScopeType;
  assignedToUid: string | null;
  schoolId: string | null;
  active: boolean;
  isFallback?: boolean;
  updatedAtMs: number;
}

export interface StoredSchoolQuotaDoc {
  schoolId: string;
  name: string;
  active: boolean;
  monthlyAiLimitUses: number | null;
  enforceMonthlyAiHardLimit: boolean;
  allowAiRasterImages: boolean;
  monthlyAiImageLimit: number | null;
  aiRasterModel: string | null;
}

export interface StoredTeacherProfile {
  uid: string;
  active: boolean;
  schoolIds: string[];
}

export interface ServerAiUsageInput {
  usageId: string;
  month: string;
  schoolId: string | null;
  scopeType: AiUsageScopeType;
  teacherUid: string;
  keyId: string;
  provider: AiProviderId;
  model: string;
  usageType: AiUsageType;
  inputTokens: number;
  outputTokens: number;
}

export interface AiProxyStoreAdapter {
  getTeacherProfile(uid: string): Promise<StoredTeacherProfile | null>;
  getSchoolsByIds(schoolIds: string[]): Promise<StoredSchoolQuotaDoc[]>;
  listActiveKeysForTeacher(uid: string): Promise<StoredAiKeyDoc[]>;
  listActiveKeysForSchool(schoolId: string): Promise<StoredAiKeyDoc[]>;
  listActiveGeneralKeys(): Promise<StoredAiKeyDoc[]>;
  countSchoolMonthlyUses(schoolId: string, month: string): Promise<number>;
  countSchoolMonthlyImageUses(schoolId: string, month: string): Promise<number>;
  recordAiUsage(input: ServerAiUsageInput): Promise<void>;
}

export interface AiProxyAuthAdapter {
  verifyIdToken(token: string): Promise<{ uid: string; email?: string } | null>;
}

export interface AiProxyDeps {
  store: AiProxyStoreAdapter;
  auth: AiProxyAuthAdapter;
  fetchImpl?: typeof fetch;
  now?: () => number;
  rateLimitPerHour?: number;
  rateLimiter?: InMemoryRateLimiter;
}

export interface HttpResponseResult {
  status: number;
  headers?: Record<string, string>;
  body: Record<string, unknown>;
}

export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  check(
    key: string,
    maxRequests: number,
    nowMs: number,
    windowMs: number = RATE_LIMIT_WINDOW_MS,
  ): { allowed: boolean; retryAfterSeconds: number } {
    if (maxRequests <= 0) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const cutoff = nowMs - windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + windowMs - nowMs) / 1000),
      );
      this.buckets.set(key, active);
      return { allowed: false, retryAfterSeconds };
    }
    active.push(nowMs);
    this.buckets.set(key, active);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export function redactAiSecrets(text: string, extraSecret?: string): string {
  let out = text
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/g, "nvapi-[REDACTED]")
    .replace(/AIza[A-Za-z0-9_-]{12,}/g, "AIza[REDACTED]")
    .replace(/\bAQ[A-Za-z0-9._-]{10,}/g, "AQ[REDACTED]")
    .replace(/([?&]key=)[A-Za-z0-9._-]{8,}/gi, "$1[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, "Bearer [REDACTED]");
  const cleanedExtra = extraSecret?.trim();
  if (cleanedExtra && cleanedExtra.length >= 6 && out.includes(cleanedExtra)) {
    out = out.split(cleanedExtra).join("[REDACTED]");
  }
  return out;
}

export function stripMarkdownCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

export function getUsageMonthUtc(nowMs: number): string {
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function buildUsageId(raw?: unknown): string {
  if (typeof raw === "string") {
    const cleaned = raw.trim();
    if (/^[a-zA-Z0-9_-]{1,80}$/.test(cleaned)) {
      return cleaned;
    }
  }
  return `use_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

function extractBearerToken(headerValue: string | undefined): string | null {
  if (!headerValue) return null;
  const match = headerValue.match(/^Bearer\s+(\S+)$/i);
  return match?.[1]?.trim() || null;
}

function sortKeysDeterministic(keys: readonly StoredAiKeyDoc[]): StoredAiKeyDoc[] {
  return [...keys]
    .filter((k) => k.active && k.apiKey.trim().length >= 10)
    .sort((a, b) => {
      const aFb = a.isFallback === true ? 1 : 0;
      const bFb = b.isFallback === true ? 1 : 0;
      if (aFb !== bFb) return aFb - bFb;
      if (a.updatedAtMs !== b.updatedAtMs) return b.updatedAtMs - a.updatedAtMs;
      return a.keyId.localeCompare(b.keyId);
    });
}

export type ResolvedKeyChain =
  | {
      status: "ok";
      primary: StoredAiKeyDoc;
      fallbacks: StoredAiKeyDoc[];
      scopeType: AiUsageScopeType;
      school: StoredSchoolQuotaDoc | null;
    }
  | {
      status: "missing_school_key";
      school: StoredSchoolQuotaDoc;
    }
  | {
      status: "missing_key";
    };

export async function resolveKeyChainForTeacher(
  store: AiProxyStoreAdapter,
  teacher: StoredTeacherProfile,
  requestedSchoolId?: string | null,
): Promise<ResolvedKeyChain> {
  // 1. Personal teacher key wins over school and general keys.
  const personalKeys = sortKeysDeterministic(
    await store.listActiveKeysForTeacher(teacher.uid),
  );
  if (personalKeys[0]) {
    return {
      status: "ok",
      primary: personalKeys[0],
      fallbacks: personalKeys.slice(1),
      scopeType: "teacher",
      school: null,
    };
  }

  // 2. Linked schools: resolve for active school in use; NEVER fall back to general.
  if (teacher.schoolIds.length > 0) {
    const schools = await store.getSchoolsByIds(teacher.schoolIds);
    const activeSchools = schools.filter((s) => s.active);
    if (activeSchools.length > 0) {
      const requested = requestedSchoolId
        ? activeSchools.find((s) => s.schoolId === requestedSchoolId)
        : undefined;
      const effectiveSchool = requested ?? activeSchools[0]!;
      const schoolKeys = sortKeysDeterministic(
        await store.listActiveKeysForSchool(effectiveSchool.schoolId),
      );
      if (schoolKeys[0]) {
        return {
          status: "ok",
          primary: schoolKeys[0],
          fallbacks: schoolKeys.slice(1),
          scopeType: "school",
          school: effectiveSchool,
        };
      }
      return {
        status: "missing_school_key",
        school: effectiveSchool,
      };
    }
    // Teacher has linked schools, none active -> do not fall back to general key.
    return { status: "missing_key" };
  }

  // 3. General key applies only to teachers without linked schools.
  const generalKeys = sortKeysDeterministic(
    await store.listActiveGeneralKeys(),
  );
  if (generalKeys[0]) {
    return {
      status: "ok",
      primary: generalKeys[0],
      fallbacks: generalKeys.slice(1),
      scopeType: "all_teachers",
      school: null,
    };
  }

  return { status: "missing_key" };
}

type ContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface AiProxyRequestPayload {
  action?: unknown;
  schoolId?: unknown;
  usageType?: unknown;
  usageId?: unknown;
  parts?: unknown;
  temperature?: unknown;
  maxTokens?: unknown;
  responseMimeType?: unknown;
  modelOverride?: unknown;
  promptText?: unknown;
  messages?: unknown;
  // Raster image generation
  input?: unknown;
  aspectRatio?: unknown;
  imageSize?: unknown;
  // Embeddings
  texts?: unknown;
  text?: unknown;
  taskType?: unknown;
  outputDimensionality?: unknown;
  embeddingModel?: unknown;
}

function isContentPartArray(value: unknown): value is ContentPart[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const obj = item as Record<string, unknown>;
    if (typeof obj.text === "string") return true;
    if (obj.inlineData && typeof obj.inlineData === "object") {
      const inline = obj.inlineData as Record<string, unknown>;
      return (
        typeof inline.mimeType === "string" &&
        /^image\/[a-zA-Z0-9.+-]+$/.test(inline.mimeType) &&
        typeof inline.data === "string" &&
        inline.data.length > 0
      );
    }
    return false;
  });
}

function hasInlineImage(parts: readonly ContentPart[]): boolean {
  return parts.some((p) => "inlineData" in p);
}

function extractTextFromParts(parts: readonly ContentPart[]): string {
  return parts
    .filter((p): p is { text: string } => "text" in p)
    .map((p) => p.text)
    .join("\n\n")
    .trim();
}

function normalizeUsageType(raw: unknown, fallback: AiUsageType): AiUsageType {
  if (typeof raw === "string" && VALID_USAGE_TYPES.has(raw as AiUsageType)) {
    return raw as AiUsageType;
  }
  return fallback;
}

function buildGeminiCandidateModels(primaryModel: string): string[] {
  const clean = primaryModel.trim();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const candidate of [clean, ...GEMINI_FALLBACK_MODELS]) {
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      out.push(candidate);
    }
  }
  return out;
}

function extractGeminiTokens(rawJson: unknown): {
  inputTokens: number;
  outputTokens: number;
} {
  const meta = (rawJson as {
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
      totalTokenCount?: number;
    };
  } | null)?.usageMetadata;

  const promptTokens = Number(meta?.promptTokenCount ?? 0);
  const candTokens = Number(meta?.candidatesTokenCount ?? 0);
  const thoughtsTokens = Number(meta?.thoughtsTokenCount ?? 0);
  const totalTokens = Number(meta?.totalTokenCount ?? 0);
  const outTokens =
    candTokens > 0 || thoughtsTokens > 0
      ? candTokens + thoughtsTokens
      : totalTokens > promptTokens
        ? totalTokens - promptTokens
        : 0;
  return {
    inputTokens: Number.isFinite(promptTokens) ? Math.max(0, Math.round(promptTokens)) : 0,
    outputTokens: Number.isFinite(outTokens) ? Math.max(0, Math.round(outTokens)) : 0,
  };
}

function extractNvidiaText(rawResponse: unknown): string {
  const body = rawResponse as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  } | null;
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("\n")
      .trim();
  }
  return "";
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number = UPSTREAM_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface ProviderCallSuccess {
  ok: true;
  text: string;
  model: string;
  key: StoredAiKeyDoc;
  inputTokens: number;
  outputTokens: number;
}

interface ProviderCallFailure {
  ok: false;
  status: number;
  transient: boolean;
  errorMessage: string;
  rawStatus?: string;
}

async function parseUpstreamError(
  res: Response,
  apiKey: string,
): Promise<{ status: string; message: string }> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string };
      detail?: string;
      message?: string;
    };
    const rawMsg =
      body?.error?.message ?? body?.detail ?? body?.message ?? "";
    const rawStatus = body?.error?.status ?? "";
    return {
      status: String(rawStatus),
      message: rawMsg ? redactAiSecrets(String(rawMsg), apiKey).slice(0, 300) : "",
    };
  } catch {
    return { status: "", message: "" };
  }
}

async function invokeGeminiContent(
  fetchImpl: typeof fetch,
  key: StoredAiKeyDoc,
  parts: ContentPart[],
  opts: {
    temperature?: number;
    responseMimeType?: string;
    allowModelFallback?: boolean;
  },
): Promise<ProviderCallSuccess | ProviderCallFailure> {
  const candidates = opts.allowModelFallback === false
    ? [key.model.trim()]
    : buildGeminiCandidateModels(key.model);

  let firstFailure: ProviderCallFailure | null = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidateModel = candidates[i]!;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent`;

    let res: Response;
    try {
      res = await fetchWithTimeout(fetchImpl, endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key.apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: opts.responseMimeType ?? "application/json",
            temperature: opts.temperature ?? 0.3,
          },
        }),
      });
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "AbortError";
      const fail: ProviderCallFailure = {
        ok: false,
        status: timedOut ? 504 : 503,
        transient: true,
        errorMessage: timedOut
          ? "O serviço de IA demorou demais para responder. Tente novamente em instantes."
          : "Falha de conexão ao chamar o serviço de IA.",
      };
      firstFailure ??= fail;
      if (i < candidates.length - 1) continue;
      return firstFailure;
    }

    if (!res.ok) {
      const errDetail = await parseUpstreamError(res, key.apiKey);
      const isTransient =
        res.status === 429 ||
        res.status === 503 ||
        res.status === 502 ||
        res.status === 504 ||
        res.status === 404;
      const fail: ProviderCallFailure = {
        ok: false,
        status: res.status,
        transient: res.status === 429 || res.status === 503,
        rawStatus: errDetail.status,
        errorMessage: errDetail.message
          ? `O serviço de IA retornou erro (${res.status}): ${errDetail.message}`
          : `O serviço de IA retornou erro (${res.status}).`,
      };
      firstFailure ??= fail;
      if (isTransient && i < candidates.length - 1) continue;
      return firstFailure;
    }

    const rawJson = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = (rawJson.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("\n")
      .trim();
    const { inputTokens, outputTokens } = extractGeminiTokens(rawJson);

    return {
      ok: true,
      text: stripMarkdownCodeFence(text),
      model: candidateModel,
      key,
      inputTokens,
      outputTokens,
    };
  }

  return (
    firstFailure ?? {
      ok: false,
      status: 503,
      transient: true,
      errorMessage: "Falha ao consultar o serviço de IA.",
    }
  );
}

async function invokeNvidiaChat(
  fetchImpl: typeof fetch,
  key: StoredAiKeyDoc,
  messages: NvidiaMessage[],
  opts: { temperature?: number; maxTokens?: number },
): Promise<ProviderCallSuccess | ProviderCallFailure> {
  let res: Response;
  try {
    res = await fetchWithTimeout(fetchImpl, NVIDIA_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: key.model.trim(),
        messages,
        temperature: opts.temperature ?? 0.3,
        top_p: 0.9,
        max_tokens: opts.maxTokens ?? 4096,
        stream: false,
      }),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: timedOut ? 504 : 503,
      transient: true,
      errorMessage: timedOut
        ? "O serviço NVIDIA NIM demorou demais para responder. Tente novamente em instantes."
        : "Falha de conexão ao consultar o serviço NVIDIA NIM.",
    };
  }

  if (!res.ok) {
    const errDetail = await parseUpstreamError(res, key.apiKey);
    return {
      ok: false,
      status: res.status,
      transient: res.status === 429 || res.status === 503,
      rawStatus: errDetail.status,
      errorMessage: errDetail.message
        ? `O serviço de IA retornou erro (${res.status}): ${errDetail.message}`
        : `O serviço de IA retornou erro (${res.status}).`,
    };
  }

  const rawJson = (await res.json()) as {
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = stripMarkdownCodeFence(extractNvidiaText(rawJson));
  if (!text) {
    return {
      ok: false,
      status: 502,
      transient: false,
      errorMessage: "O serviço de IA retornou resposta vazia.",
    };
  }
  const inputTokens =
    typeof rawJson.usage?.prompt_tokens === "number"
      ? Math.max(0, Math.round(rawJson.usage.prompt_tokens))
      : 0;
  const outputTokens =
    typeof rawJson.usage?.completion_tokens === "number"
      ? Math.max(0, Math.round(rawJson.usage.completion_tokens))
      : 0;

  return {
    ok: true,
    text,
    model: key.model.trim(),
    key,
    inputTokens,
    outputTokens,
  };
}

function buildKeyResponseMeta(chain: Extract<ResolvedKeyChain, { status: "ok" }>) {
  return {
    keyId: chain.primary.keyId,
    provider: chain.primary.provider,
    model: chain.primary.model,
    label: chain.primary.label,
    scopeType: chain.scopeType,
    schoolId: chain.school?.schoolId ?? null,
    schoolName: chain.school?.name ?? null,
    hasFallback: chain.fallbacks.length > 0,
    schoolAllowAiRasterImages: chain.school?.allowAiRasterImages === true,
    schoolAiRasterModel: chain.school?.aiRasterModel ?? DEFAULT_GEMINI_IMAGE_MODEL,
    monthlyAiLimitUses: chain.school?.monthlyAiLimitUses ?? null,
    monthlyAiImageLimit: chain.school?.monthlyAiImageLimit ?? null,
    enforceMonthlyAiHardLimit: chain.school?.enforceMonthlyAiHardLimit === true,
  };
}

function sanitizeJsonResponse(obj: Record<string, unknown>, secrets: readonly string[]): Record<string, unknown> {
  if (secrets.length === 0) return obj;
  if (typeof obj.error === "string") {
    let cleaned = obj.error;
    for (const s of secrets) {
      cleaned = redactAiSecrets(cleaned, s);
    }
    return { ...obj, error: cleaned };
  }
  return obj;
}

function getUtf8ByteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

function normalizeTemperature(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0.3;
  return Math.max(0, Math.min(1.5, raw));
}

function normalizeMaxTokens(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 4096;
  return Math.max(64, Math.min(8192, Math.round(raw)));
}

function isRetryableFailoverStatus(status: number): boolean {
  return status === 429 || status === 503;
}

function checkImagePayloadSize(parts: readonly ContentPart[]): number {
  return parts.reduce((sum, p) => {
    if ("text" in p) return sum + getUtf8ByteLength(p.text);
    return sum + getUtf8ByteLength(p.inlineData.data);
  }, 0);
}

const defaultRateLimiter = new InMemoryRateLimiter();

export async function handleAiProxyRequest(
  req: {
    method: string;
    authorizationHeader?: string;
    rawBodyByteLength?: number;
    body: unknown;
  },
  deps: AiProxyDeps,
): Promise<HttpResponseResult> {
  if (req.method === "OPTIONS") {
    return { status: 204, body: {} };
  }
  if (req.method !== "POST" && req.method !== "GET") {
    return {
      status: 405,
      body: { error: "Método não permitido.", code: "method_not_allowed" },
    };
  }

  // 1. Validate Firebase ID Token (CA08)
  const bearerToken = extractBearerToken(req.authorizationHeader);
  if (!bearerToken) {
    return {
      status: 401,
      body: {
        error: "Autenticação obrigatória para usar o serviço de IA.",
        code: "unauthenticated",
      },
    };
  }

  let verified: { uid: string; email?: string } | null = null;
  try {
    verified = await deps.auth.verifyIdToken(bearerToken);
  } catch {
    verified = null;
  }
  if (!verified?.uid) {
    return {
      status: 401,
      body: {
        error: "Token de autenticação inválido ou expirado.",
        code: "unauthenticated",
      },
    };
  }

  // 2. Verify active teacher profile (CA08)
  const teacher = await deps.store.getTeacherProfile(verified.uid);
  if (!teacher || !teacher.active) {
    return {
      status: 403,
      body: {
        error: "Sua conta de professor está inativa ou não autorizada.",
        code: "teacher_disabled",
      },
    };
  }

  const nowMs = (deps.now ?? Date.now)();
  const month = getUsageMonthUtc(nowMs);
  const body = isPlainObject(req.body) ? (req.body as AiProxyRequestPayload) : {};
  const action =
    req.method === "GET"
      ? "get_status"
      : typeof body.action === "string"
        ? body.action.trim()
        : "generate_content";
  const requestedSchoolId =
    typeof body.schoolId === "string" && body.schoolId.trim()
      ? body.schoolId.trim().slice(0, 80)
      : null;

  // 3. Status check does not consume quota or call upstream AI (and never leaks apiKey)
  if (action === "get_status") {
    const resolved = await resolveKeyChainForTeacher(
      deps.store,
      teacher,
      requestedSchoolId,
    );
    if (resolved.status === "missing_key") {
      return { status: 200, body: { status: "missing_key" } };
    }
    if (resolved.status === "missing_school_key") {
      return {
        status: 200,
        body: {
          status: "missing_school_key",
          schoolId: resolved.school.schoolId,
          schoolName: resolved.school.name,
        },
      };
    }
    let monthlyAiUses: number | null = null;
    if (resolved.school && resolved.school.monthlyAiLimitUses) {
      monthlyAiUses = await deps.store.countSchoolMonthlyUses(
        resolved.school.schoolId,
        month,
      );
    }
    return {
      status: 200,
      body: {
        status: "ok",
        ...buildKeyResponseMeta(resolved),
        monthlyAiUses,
      },
    };
  }

  // 4. Rate limit per uid (RNF02)
  const limiter = deps.rateLimiter ?? defaultRateLimiter;
  const maxPerHour = deps.rateLimitPerHour ?? DEFAULT_RATE_LIMIT_PER_HOUR;
  const rate = limiter.check(teacher.uid, maxPerHour, nowMs);
  if (!rate.allowed) {
    return {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
      body: {
        error: "Muitas solicitações de IA em sequência. Aguarde alguns instantes.",
        code: "rate_limited",
        reason: "busy",
      },
    };
  }

  // 5. Payload size limits before resolving/calling providers (RNF02)
  if (
    req.rawBodyByteLength !== undefined &&
    req.rawBodyByteLength > MAX_MULTIMODAL_PAYLOAD_BYTES
  ) {
    return {
      status: 413,
      body: {
        error: "O conteúdo enviado excede o limite máximo de 10 MB.",
        code: "payload_too_large",
      },
    };
  }

  // 6. Resolve active AI key chain on server via Admin SDK (RF01, CA01)
  const resolved = await resolveKeyChainForTeacher(
    deps.store,
    teacher,
    requestedSchoolId,
  );
  if (resolved.status === "missing_key") {
    return {
      status: 403,
      body: {
        error: "Nenhuma chave de IA ativa encontrada para sua conta.",
        code: "missing_key",
        reason: "key",
      },
    };
  }
  if (resolved.status === "missing_school_key") {
    return {
      status: 403,
      body: {
        error: `A escola "${resolved.school.name}" não possui uma chave de IA ativa.`,
        code: "missing_school_key",
        reason: "key",
        schoolId: resolved.school.schoolId,
        schoolName: resolved.school.name,
      },
    };
  }

  // 7. Check hard cap quota for school BEFORE calling upstream AI (RF03, CA04)
  if (
    resolved.scopeType === "school" &&
    resolved.school &&
    resolved.school.enforceMonthlyAiHardLimit === true &&
    resolved.school.monthlyAiLimitUses !== null &&
    resolved.school.monthlyAiLimitUses > 0
  ) {
    const used = await deps.store.countSchoolMonthlyUses(
      resolved.school.schoolId,
      month,
    );
    if (used >= resolved.school.monthlyAiLimitUses) {
      return {
        status: 429,
        body: {
          error:
            "A escola atingiu o limite mensal de gerações com IA configurado pelo administrador. A importação sem IA continua disponível normalmente.",
          code: "quota_exceeded",
          reason: "quota_limit",
          schoolId: resolved.school.schoolId,
          limit: resolved.school.monthlyAiLimitUses,
          used,
        },
      };
    }
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const usageId = buildUsageId(body.usageId);
  const secretsToRedact = [resolved.primary, ...resolved.fallbacks].map(
    (k) => k.apiKey,
  );

  // Action: generate_image_raster (Gemini Interactions API)
  if (action === "generate_image_raster") {
    if (resolved.primary.provider !== "gemini") {
      const geminiFallback = resolved.fallbacks.find(
        (k) => k.provider === "gemini",
      );
      if (!geminiFallback) {
        return {
          status: 400,
          body: {
            error: "A geração de ilustrações requer uma chave Gemini paga habilitada.",
            code: "unsupported_provider",
          },
        };
      }
      resolved.primary = geminiFallback;
    }

    if (resolved.scopeType === "all_teachers") {
      return {
        status: 403,
        body: {
          error:
            "A geração de ilustrações está desativada para a chave geral. Use Diagrama didático (SVG).",
          code: "access_denied",
        },
      };
    }

    if (resolved.scopeType === "school" && resolved.school) {
      if (resolved.school.allowAiRasterImages !== true) {
        return {
          status: 403,
          body: {
            error:
              "A escola não tem geração de ilustrações com IA habilitada. Use Diagrama didático (SVG).",
            code: "access_denied",
          },
        };
      }
      if (
        resolved.school.enforceMonthlyAiHardLimit === true &&
        resolved.school.monthlyAiImageLimit !== null &&
        resolved.school.monthlyAiImageLimit > 0
      ) {
        const imageUsed = await deps.store.countSchoolMonthlyImageUses(
          resolved.school.schoolId,
          month,
        );
        if (imageUsed >= resolved.school.monthlyAiImageLimit) {
          return {
            status: 429,
            body: {
              error:
                "A escola atingiu o limite mensal de ilustrações com IA. Use Diagrama didático (SVG).",
              code: "quota_exceeded",
              reason: "quota_limit",
            },
          };
        }
      }
    }

    const promptInput = typeof body.input === "string" ? body.input.trim() : "";
    if (!promptInput) {
      return {
        status: 400,
        body: { error: "Informe o prompt da ilustração.", code: "invalid_argument" },
      };
    }
    if (getUtf8ByteLength(promptInput) > MAX_TEXT_PAYLOAD_BYTES) {
      return {
        status: 413,
        body: {
          error: "O prompt excede o limite de 256 KB.",
          code: "payload_too_large",
        },
      };
    }

    const rasterModel =
      (resolved.scopeType === "school" && resolved.school?.aiRasterModel) ||
      DEFAULT_GEMINI_IMAGE_MODEL;

    let res: Response;
    try {
      res = await fetchWithTimeout(
        fetchImpl,
        GEMINI_INTERACTIONS_URL,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": resolved.primary.apiKey.trim(),
            "Api-Revision": GEMINI_API_REVISION,
          },
          body: JSON.stringify({
            model: rasterModel,
            input: promptInput,
            response_format: {
              type: "image",
              aspect_ratio:
                typeof body.aspectRatio === "string" ? body.aspectRatio : "4:3",
              image_size:
                typeof body.imageSize === "string" ? body.imageSize : "1K",
            },
          }),
        },
        50_000,
      );
    } catch {
      return {
        status: 503,
        body: {
          error: "Falha de conexão ao gerar a ilustração com IA.",
          code: "upstream_error",
          reason: "busy",
        },
      };
    }

    if (!res.ok) {
      const errDetail = await parseUpstreamError(res, resolved.primary.apiKey);
      return {
        status: res.status === 429 ? 429 : res.status === 403 ? 403 : 502,
        body: sanitizeJsonResponse(
          {
            error: errDetail.message
              ? `A chave atual não pôde gerar a ilustração (${res.status}): ${errDetail.message}`
              : `A chave atual não pôde gerar a ilustração (${res.status}).`,
            code: res.status === 429 ? "quota_exceeded" : "upstream_error",
            reason: res.status === 429 ? "quota_limit" : "busy",
          },
          secretsToRedact,
        ),
      };
    }

    const rawJson = (await res.json()) as {
      usage?: {
        total_input_tokens?: number;
        input_tokens?: number;
        total_output_tokens?: number;
        output_tokens?: number;
      };
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };
    const rawIn = Number(
      rawJson.usage?.total_input_tokens ??
        rawJson.usage?.input_tokens ??
        rawJson.usageMetadata?.promptTokenCount ??
        0,
    );
    const rawOut = Number(
      rawJson.usage?.total_output_tokens ??
        rawJson.usage?.output_tokens ??
        rawJson.usageMetadata?.candidatesTokenCount ??
        0,
    );
    const inputTokens = Number.isFinite(rawIn) ? Math.max(0, Math.round(rawIn)) : 0;
    const outputTokens =
      Number.isFinite(rawOut) && rawOut > 0
        ? Math.round(rawOut)
        : DEFAULT_RASTER_OUTPUT_TOKENS;

    await deps.store.recordAiUsage({
      usageId,
      month,
      schoolId: resolved.scopeType === "school" ? (resolved.school?.schoolId ?? null) : null,
      scopeType: resolved.scopeType,
      teacherUid: teacher.uid,
      keyId: resolved.primary.keyId,
      provider: "gemini",
      model: rasterModel,
      usageType: "generate_image_raster",
      inputTokens,
      outputTokens,
    });

    return {
      status: 200,
      body: {
        provider: "gemini",
        model: rasterModel,
        keyId: resolved.primary.keyId,
        scopeType: resolved.scopeType,
        schoolId: resolved.school?.schoolId ?? null,
        rawResponse: rawJson,
        usage: { inputTokens, outputTokens },
      },
    };
  }

  // Action: embed_content / batch_embed_contents (Gemini REST Embeddings)
  if (action === "embed_content" || action === "batch_embed_contents") {
    const geminiKey =
      resolved.primary.provider === "gemini"
        ? resolved.primary
        : resolved.fallbacks.find((k) => k.provider === "gemini");
    if (!geminiKey) {
      return {
        status: 400,
        body: {
          error: "Embeddings requerem uma chave Gemini ativa.",
          code: "unsupported_provider",
        },
      };
    }
    const embeddingModelRaw =
      typeof body.embeddingModel === "string" && body.embeddingModel.trim()
        ? body.embeddingModel.trim().slice(0, 80)
        : "models/gemini-embedding-2";
    const modelResource = embeddingModelRaw.startsWith("models/")
      ? embeddingModelRaw
      : `models/${embeddingModelRaw}`;
    const taskType =
      typeof body.taskType === "string" && body.taskType.trim()
        ? body.taskType.trim()
        : undefined;
    const outputDimensionality =
      typeof body.outputDimensionality === "number" &&
      Number.isInteger(body.outputDimensionality) &&
      body.outputDimensionality > 0
        ? body.outputDimensionality
        : undefined;

    if (action === "embed_content") {
      const text = typeof body.text === "string" ? body.text : "";
      if (!text.trim()) {
        return {
          status: 400,
          body: { error: "Informe o texto para embedding.", code: "invalid_argument" },
        };
      }
      if (getUtf8ByteLength(text) > MAX_TEXT_PAYLOAD_BYTES) {
        return {
          status: 413,
          body: { error: "Payload excede o limite de 256 KB.", code: "payload_too_large" },
        };
      }
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/${modelResource}:embedContent`;
      const res = await fetchWithTimeout(fetchImpl, endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey.apiKey.trim(),
        },
        body: JSON.stringify({
          model: modelResource,
          content: { parts: [{ text }] },
          ...(taskType ? { taskType } : {}),
          ...(outputDimensionality ? { outputDimensionality } : {}),
        }),
      });
      if (!res.ok) {
        const errDetail = await parseUpstreamError(res, geminiKey.apiKey);
        return {
          status: res.status === 429 ? 429 : 502,
          body: sanitizeJsonResponse(
            {
              error: errDetail.message || `Embedding HTTP ${res.status}`,
              code: "upstream_error",
            },
            secretsToRedact,
          ),
        };
      }
      const rawJson = (await res.json()) as { embedding?: { values?: number[] } };
      const estTokens = Math.max(1, Math.ceil(text.length / 4));
      await deps.store.recordAiUsage({
        usageId,
        month,
        schoolId: resolved.scopeType === "school" ? (resolved.school?.schoolId ?? null) : null,
        scopeType: resolved.scopeType,
        teacherUid: teacher.uid,
        keyId: geminiKey.keyId,
        provider: "gemini",
        model: modelResource.replace(/^models\//, ""),
        usageType: "fact_search",
        inputTokens: estTokens,
        outputTokens: 0,
      });
      return {
        status: 200,
        body: {
          embedding: rawJson.embedding?.values ?? [],
          usage: { inputTokens: estTokens, outputTokens: 0 },
        },
      };
    }

    const texts = Array.isArray(body.texts)
      ? body.texts.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      : [];
    if (texts.length === 0) {
      return {
        status: 400,
        body: { error: "Informe texts para batchEmbedContents.", code: "invalid_argument" },
      };
    }
    const joinedBytes = getUtf8ByteLength(texts.join(""));
    if (joinedBytes > MAX_TEXT_PAYLOAD_BYTES) {
      return {
        status: 413,
        body: { error: "Payload excede o limite de 256 KB.", code: "payload_too_large" },
      };
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/${modelResource}:batchEmbedContents`;
    const res = await fetchWithTimeout(fetchImpl, endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey.apiKey.trim(),
      },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: modelResource,
          content: { parts: [{ text }] },
          ...(taskType ? { taskType } : {}),
          ...(outputDimensionality ? { outputDimensionality } : {}),
        })),
      }),
    });
    if (!res.ok) {
      const errDetail = await parseUpstreamError(res, geminiKey.apiKey);
      return {
        status: res.status === 429 ? 429 : 502,
        body: sanitizeJsonResponse(
          {
            error: errDetail.message || `Batch embedding HTTP ${res.status}`,
            code: "upstream_error",
          },
          secretsToRedact,
        ),
      };
    }
    const rawJson = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    const estTokens = Math.max(
      1,
      Math.ceil(texts.reduce((s, t) => s + t.length, 0) / 4),
    );
    await deps.store.recordAiUsage({
      usageId,
      month,
      schoolId: resolved.scopeType === "school" ? (resolved.school?.schoolId ?? null) : null,
      scopeType: resolved.scopeType,
      teacherUid: teacher.uid,
      keyId: geminiKey.keyId,
      provider: "gemini",
      model: modelResource.replace(/^models\//, ""),
      usageType: "fact_search",
      inputTokens: estTokens,
      outputTokens: 0,
    });
    return {
      status: 200,
      body: {
        embeddings: (rawJson.embeddings ?? []).map((e) => e.values ?? []),
        usage: { inputTokens: estTokens, outputTokens: 0 },
      },
    };
  }

  // Action: generate_content / nvidia_chat (with automatic failover on 429/503 for text calls)
  const parts: ContentPart[] = isContentPartArray(body.parts)
    ? body.parts
    : typeof body.promptText === "string" && body.promptText.trim()
      ? [{ text: body.promptText.trim() }]
      : [];
  const messages: NvidiaMessage[] =
    Array.isArray(body.messages) && body.messages.length > 0
      ? body.messages.filter(
          (m): m is NvidiaMessage =>
            Boolean(
              m &&
                typeof m === "object" &&
                (m as { role?: unknown }).role &&
                typeof (m as { content?: unknown }).content === "string",
            ),
        )
      : [];

  if (parts.length === 0 && messages.length === 0) {
    return {
      status: 400,
      body: {
        error: "Informe parts, promptText ou messages para geração.",
        code: "invalid_argument",
      },
    };
  }

  const containsImages = hasInlineImage(parts);
  const payloadBytes =
    parts.length > 0
      ? checkImagePayloadSize(parts)
      : getUtf8ByteLength(messages.map((m) => m.content).join(""));
  const maxBytes = containsImages
    ? MAX_MULTIMODAL_PAYLOAD_BYTES
    : MAX_TEXT_PAYLOAD_BYTES;
  if (payloadBytes > maxBytes) {
    return {
      status: 413,
      body: {
        error: containsImages
          ? "As imagens enviadas excedem o limite máximo de 10 MB."
          : "O texto enviado excede o limite máximo de 256 KB.",
        code: "payload_too_large",
      },
    };
  }

  const temperature = normalizeTemperature(body.temperature);
  const maxTokens = normalizeMaxTokens(body.maxTokens);
  const responseMimeType =
    typeof body.responseMimeType === "string" && body.responseMimeType.trim()
      ? body.responseMimeType.trim()
      : "application/json";
  const usageType = normalizeUsageType(
    body.usageType,
    containsImages ? "import_images" : "import_text",
  );

  // Build ordered key attempts (primary first; fallbacks only for text calls!)
  const candidateKeys: StoredAiKeyDoc[] = containsImages
    ? [resolved.primary, ...resolved.fallbacks].filter(
        (k) => k.provider === "gemini",
      )
    : [resolved.primary, ...resolved.fallbacks];

  if (candidateKeys.length === 0) {
    return {
      status: 400,
      body: {
        error: "O processamento de imagens requer uma chave Gemini ativa.",
        code: "unsupported_provider",
      },
    };
  }

  const promptTextForCrossProvider =
    messages.length > 0
      ? messages.map((m) => m.content).join("\n\n")
      : extractTextFromParts(parts);

  let lastFailure: ProviderCallFailure | null = null;
  let result: ProviderCallSuccess | null = null;

  for (let i = 0; i < candidateKeys.length; i += 1) {
    const key = candidateKeys[i]!;
    let attempt: ProviderCallSuccess | ProviderCallFailure;

    if (key.provider === "nvidia_nim") {
      const nvidiaMessages: NvidiaMessage[] =
        messages.length > 0
          ? messages
          : [
              {
                role: "system",
                content:
                  "Você é um gerador de quizzes educacionais. Responda estritamente com JSON válido sem texto fora do JSON.",
              },
              { role: "user", content: promptTextForCrossProvider },
            ];
      attempt = await invokeNvidiaChat(fetchImpl, key, nvidiaMessages, {
        temperature,
        maxTokens,
      });
    } else {
      const effectiveParts: ContentPart[] =
        parts.length > 0 ? parts : [{ text: promptTextForCrossProvider }];
      attempt = await invokeGeminiContent(fetchImpl, key, effectiveParts, {
        temperature,
        responseMimeType,
        // When we have a cross-provider fallback, let 429/503 escalate promptly.
        allowModelFallback:
          i === candidateKeys.length - 1 || resolved.fallbacks.length === 0,
      });
    }

    if (attempt.ok) {
      result = attempt;
      break;
    }

    lastFailure = attempt;
    const hasNext = i < candidateKeys.length - 1;
    if (!hasNext || !isRetryableFailoverStatus(attempt.status)) {
      break;
    }
  }

  if (!result) {
    const statusOut = lastFailure?.status ?? 502;
    const safeStatus =
      statusOut === 429 ||
      statusOut === 401 ||
      statusOut === 403 ||
      statusOut === 404 ||
      statusOut === 503 ||
      statusOut === 504
        ? statusOut
        : 502;
    return {
      status: safeStatus,
      body: sanitizeJsonResponse(
        {
          error:
            lastFailure?.errorMessage ?? "Falha ao consultar o serviço de IA.",
          code: statusOut === 429 ? "quota_exceeded" : "upstream_error",
          reason:
            statusOut === 401 || statusOut === 403 || statusOut === 404
              ? "key"
              : "busy",
        },
        secretsToRedact,
      ),
    };
  }

  // Record usage on server with the ACTUAL key/provider/model used (CA03, CA05)
  await deps.store.recordAiUsage({
    usageId,
    month,
    schoolId:
      resolved.scopeType === "school"
        ? (resolved.school?.schoolId ?? null)
        : null,
    scopeType: resolved.scopeType,
    teacherUid: teacher.uid,
    keyId: result.key.keyId,
    provider: result.key.provider,
    model: result.model,
    usageType,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
  });

  return {
    status: 200,
    body: {
      text: result.text,
      provider: result.key.provider,
      model: result.model,
      keyId: result.key.keyId,
      scopeType: resolved.scopeType,
      schoolId: resolved.school?.schoolId ?? null,
      usedFallback: result.key.keyId !== resolved.primary.keyId,
      usage: {
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
    },
  };
}
