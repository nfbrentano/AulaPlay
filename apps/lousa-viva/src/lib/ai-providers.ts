export type AiProviderId = "gemini" | "nvidia_nim";

export const NVIDIA_CHAT_COMPLETIONS_URL =
  "https://integrate.api.nvidia.com/v1/chat/completions";

export const GEMINI_MODEL_OPTIONS = [
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Recomendado)" },
  { value: "gemini-3.1-flash-lite", label: "gemini-3.1-flash-lite" },
  { value: "gemini-flash-lite-latest", label: "gemini-flash-lite-latest" },
  { value: "gemini-3.5-flash", label: "gemini-3.5-flash" },
  { value: "gemini-3.8-flash", label: "gemini-3.8-flash" },
] as const;

export const GEMINI_IMAGE_MODEL_OPTIONS = [
  {
    value: "gemini-3.1-flash-lite-image",
    label: "gemini-3.1-flash-lite-image (Nano Banana 2 Lite)",
  },
  {
    value: "gemini-nano-banana-2.1",
    label: "gemini-nano-banana-2.1 (Nano Banana 2.1)",
  },
] as const;

export type GeminiImageModelId = (typeof GEMINI_IMAGE_MODEL_OPTIONS)[number]["value"];

export const DEFAULT_GEMINI_IMAGE_MODEL: GeminiImageModelId =
  "gemini-3.1-flash-lite-image";

export const DEFAULT_RASTER_OUTPUT_TOKENS = 1120;

export const NVIDIA_MODEL_OPTIONS = [
  {
    value: "meta/llama-3.3-70b-instruct",
    label: "meta/llama-3.3-70b-instruct (Recomendado)",
  },
  {
    value: "deepseek-ai/deepseek-v3.1",
    label: "deepseek-ai/deepseek-v3.1",
  },
  {
    value: "qwen/qwen2.5-72b-instruct",
    label: "qwen/qwen2.5-72b-instruct",
  },
  {
    value: "nvidia/llama-3.1-nemotron-70b-instruct",
    label: "nvidia/llama-3.1-nemotron-70b-instruct",
  },
] as const;

export function getDefaultModelForProvider(provider: AiProviderId): string {
  return provider === "nvidia_nim"
    ? NVIDIA_MODEL_OPTIONS[0].value
    : GEMINI_MODEL_OPTIONS[0].value;
}

export function getOptionalNvidiaProxyUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_NVIDIA_PROXY_URL?.trim().replace(
    /\/+$/,
    "",
  );
  return raw ? raw : null;
}

export function resolveNvidiaProxyEndpoint(isStaticExport: boolean): string | null {
  const external = getOptionalNvidiaProxyUrl();
  if (external) {
    return external;
  }
  if (!isStaticExport) {
    return "/api/ai-proxy";
  }
  return null;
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

export interface NvidiaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function buildNvidiaChatRequestBody(params: {
  model: string;
  messages: readonly NvidiaChatMessage[];
  temperature?: number;
  maxTokens?: number;
}) {
  return {
    model: params.model.trim(),
    messages: params.messages,
    temperature: params.temperature ?? 0.3,
    top_p: 0.9,
    max_tokens: params.maxTokens ?? 4096,
    stream: false,
  };
}

export function extractNvidiaCompletionText(rawResponse: unknown): string {
  const body = rawResponse as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  } | null;

  const content = body?.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content.trim();
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("\n")
      .trim();
  }
  return "";
}
