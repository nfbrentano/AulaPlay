"use client";

import type { AiProviderId } from "./ai-providers";
import type { AiUsageScopeType, AiUsageType } from "./ai-usage-firestore";
import { getFirebaseAuth, isFirebaseClientConfigured } from "./firebase-client";

const DEFAULT_FUNCTIONS_REGION = "us-central1";
const DEFAULT_PROJECT_ID = "aulaplay-web";

/**
 * Resolves the Cloud Functions v2 HTTP URL for `aiGenerateProxy`.
 * Uses `NEXT_PUBLIC_AI_PROXY_URL` when explicitly set (useful for custom domains / tests),
 * or the local Functions Emulator when `NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true"`.
 */
export function resolveServerAiProxyUrl(): string {
  const override = process.env.NEXT_PUBLIC_AI_PROXY_URL?.trim().replace(/\/+$/, "");
  if (override) {
    return override;
  }
  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || DEFAULT_PROJECT_ID;
  if (
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "true" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    return `http://127.0.0.1:5001/${projectId}/${DEFAULT_FUNCTIONS_REGION}/aiGenerateProxy`;
  }
  return `https://${DEFAULT_FUNCTIONS_REGION}-${projectId}.cloudfunctions.net/aiGenerateProxy`;
}

/**
 * Marker sentinel stored in `ClientAiKey.apiKey` when the key lives solely on the server.
 * Never a real secret; used so existing client pipelines know AI is configured via proxy.
 */
export const SERVER_PROXY_KEY_SENTINEL = "__SERVER_MANAGED_AI_KEY__";

export function isServerManagedAiKey(apiKey: string | null | undefined): boolean {
  return apiKey === SERVER_PROXY_KEY_SENTINEL;
}

export function shouldUseServerAiProxy(): boolean {
  return (
    process.env.NEXT_PUBLIC_ENABLE_SERVER_AI_PROXY === "true" ||
    Boolean(process.env.NEXT_PUBLIC_AI_PROXY_URL?.trim())
  );
}

async function getCurrentFirebaseIdToken(): Promise<string> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Autenticação indisponível para consultar a IA.");
  }
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error("Faça login novamente para usar a IA.");
  }
  return user.getIdToken();
}

export interface ServerAiProxyStatusOk {
  status: "ok";
  keyId: string;
  provider: AiProviderId;
  model: string;
  label: string;
  scopeType: AiUsageScopeType;
  schoolId: string | null;
  schoolName: string | null;
  hasFallback: boolean;
  schoolAllowAiRasterImages: boolean;
  schoolAiRasterModel: string;
  monthlyAiLimitUses: number | null;
  monthlyAiImageLimit: number | null;
  monthlyAiUses: number | null;
  enforceMonthlyAiHardLimit: boolean;
}

export type ServerAiProxyStatusResponse =
  | ServerAiProxyStatusOk
  | { status: "missing_school_key"; schoolId: string; schoolName: string }
  | { status: "missing_key" };

export async function callServerAiProxy<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  options: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    idToken?: string;
    endpoint?: string;
  } = {},
): Promise<{ status: number; ok: boolean; data: T }> {
  const endpoint = options.endpoint ?? resolveServerAiProxyUrl();
  const idToken = options.idToken ?? (await getCurrentFirebaseIdToken());
  const doFetch = options.fetchImpl ?? fetch;

  const res = await doFetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    signal: options.signal,
    body: JSON.stringify(body),
  });

  let data = {} as T;
  try {
    data = (await res.json()) as T;
  } catch {
    data = {} as T;
  }

  return { status: res.status, ok: res.ok, data };
}

export async function fetchServerAiStatus(options: {
  schoolId?: string | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  idToken?: string;
  endpoint?: string;
} = {}): Promise<ServerAiProxyStatusResponse> {
  try {
    const res = await callServerAiProxy<ServerAiProxyStatusResponse>(
      {
        action: "get_status",
        ...(options.schoolId ? { schoolId: options.schoolId } : {}),
      },
      options,
    );
    if (!res.ok || !res.data?.status) {
      return { status: "missing_key" };
    }
    return res.data;
  } catch {
    return { status: "missing_key" };
  }
}

export interface ServerAiGenerateResult {
  text: string;
  provider: AiProviderId;
  model: string;
  keyId: string;
  scopeType: AiUsageScopeType;
  schoolId: string | null;
  usedFallback: boolean;
  usage: { inputTokens: number; outputTokens: number };
}

export interface ServerAiGenerateParams {
  usageType: AiUsageType;
  schoolId?: string | null;
  parts?: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  >;
  promptText?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  idToken?: string;
  endpoint?: string;
}
