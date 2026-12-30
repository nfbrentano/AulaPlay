import { NextResponse } from "next/server";
import type { SessionStore } from "@lousa-viva/contracts";
import {
  NVIDIA_CHAT_COMPLETIONS_URL,
  buildNvidiaChatRequestBody,
  extractNvidiaCompletionText,
  redactAiSecrets,
  stripMarkdownCodeFence,
  type NvidiaChatMessage,
} from "@/lib/ai-providers";
import {
  verifyFirebaseToken,
  type VerifiedTeacherUser,
} from "@/lib/firebase-auth-server";
import {
  checkAiProxyRateLimit,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { getSessionStore } from "@/lib/session-store";

const MAX_PROMPT_CHARS = 256_000;
const REQUEST_TIMEOUT_MS = 30_000;

interface AiProxyRequestBody {
  provider?: string;
  model?: string;
  apiKey?: string;
  promptText?: string;
  messages?: NvidiaChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface AiProxyDependencies {
  sessionStore?: SessionStore;
  verifyToken?: (token: string) => Promise<VerifiedTeacherUser | null>;
  maxServerKeyRequestsPerHour?: number;
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token) return token;
  }
  return null;
}

export function createAiProxyHandler(deps: AiProxyDependencies = {}) {
  return async function handleAiProxyPost(request: Request): Promise<Response> {
    let body: AiProxyRequestBody;
    try {
      body = (await request.json()) as AiProxyRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Corpo JSON inválido para o proxy de IA." },
        { status: 400 },
      );
    }

    const provider = body.provider ?? "nvidia_nim";
    if (provider !== "nvidia_nim") {
      return NextResponse.json(
        { error: "Provedor não suportado neste endpoint de proxy." },
        { status: 400 },
      );
    }

    const model = body.model?.trim();
    if (!model || model.length > 120) {
      return NextResponse.json(
        { error: "Informe um modelo NVIDIA NIM válido." },
        { status: 400 },
      );
    }

    const clientApiKey = body.apiKey?.trim() || "";
    let apiKey = clientApiKey;

    if (!clientApiKey) {
      const serverApiKey = process.env.NVIDIA_API_KEY?.trim() || "";
      if (serverApiKey.length < 10) {
        return NextResponse.json(
          {
            error:
              "Chave NVIDIA NIM ausente. Configure no painel /admin ou na variável NVIDIA_API_KEY.",
          },
          { status: 400 },
        );
      }

      const bearerToken = extractBearerToken(request);
      if (!bearerToken) {
        return NextResponse.json(
          {
            error:
              "Autenticação obrigatória para usar o proxy de IA do servidor.",
          },
          { status: 401 },
        );
      }

      const verify = deps.verifyToken ?? verifyFirebaseToken;
      const verifiedUser = await verify(bearerToken);
      if (!verifiedUser) {
        return NextResponse.json(
          { error: "Token de autenticação inválido ou expirado." },
          { status: 401 },
        );
      }

      const store = deps.sessionStore ?? getSessionStore();
      const rate = await checkAiProxyRateLimit(verifiedUser.uid, store, {
        ...(deps.maxServerKeyRequestsPerHour !== undefined
          ? { maxRequests: deps.maxServerKeyRequestsPerHour }
          : {}),
      });
      if (!rate.allowed) {
        return rateLimitErrorResponse(rate.retryAfterSeconds);
      }

      apiKey = serverApiKey;
    }

    if (apiKey.length < 10) {
      return NextResponse.json(
        {
          error:
            "Chave NVIDIA NIM ausente. Configure no painel /admin ou na variável NVIDIA_API_KEY.",
        },
        { status: 400 },
      );
    }

    const messages: NvidiaChatMessage[] =
      Array.isArray(body.messages) && body.messages.length > 0
        ? body.messages
        : body.promptText?.trim()
          ? [
              {
                role: "system",
                content:
                  "Você é um gerador de quizzes educacionais. Responda estritamente com JSON válido sem texto fora do JSON.",
              },
              { role: "user", content: body.promptText.trim() },
            ]
          : [];

    if (messages.length === 0) {
      return NextResponse.json(
        { error: "Informe promptText ou messages para geração." },
        { status: 400 },
      );
    }

    const totalChars = messages.reduce(
      (sum, m) => sum + (typeof m.content === "string" ? m.content.length : 0),
      0,
    );
    if (totalChars > MAX_PROMPT_CHARS) {
      return NextResponse.json(
        { error: "Payload excede o limite de 256 KB de texto." },
        { status: 413 },
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(NVIDIA_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify(
          buildNvidiaChatRequestBody({
            model,
            messages,
            temperature: body.temperature,
            maxTokens: body.maxTokens,
          }),
        ),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return NextResponse.json(
          {
            error:
              "O serviço NVIDIA NIM demorou mais de 30s para responder. Tente novamente.",
          },
          { status: 504 },
        );
      }
      return NextResponse.json(
        { error: "Falha de conexão ao consultar a API da NVIDIA NIM." },
        { status: 502 },
      );
    } finally {
      clearTimeout(timer);
    }

    if (!upstreamRes.ok) {
      let detail = "";
      try {
        const errJson = (await upstreamRes.json()) as {
          error?: { message?: string };
          detail?: string;
          message?: string;
        };
        const rawMsg =
          errJson?.error?.message ?? errJson?.detail ?? errJson?.message ?? "";
        if (rawMsg) {
          detail = `: ${redactAiSecrets(String(rawMsg)).slice(0, 220)}`;
        }
      } catch {
        // Ignore unparseable error body
      }
      const statusOut =
        upstreamRes.status === 401 ||
        upstreamRes.status === 403 ||
        upstreamRes.status === 429
          ? upstreamRes.status
          : 502;
      return NextResponse.json(
        {
          error: `NVIDIA NIM retornou erro (${upstreamRes.status})${detail}`,
        },
        { status: statusOut },
      );
    }

    try {
      const rawPayload = (await upstreamRes.json()) as {
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };
      const text = stripMarkdownCodeFence(
        extractNvidiaCompletionText(rawPayload),
      );
      if (!text) {
        return NextResponse.json(
          { error: "A API NVIDIA NIM retornou resposta vazia." },
          { status: 502 },
        );
      }
      const inputTokens =
        typeof rawPayload?.usage?.prompt_tokens === "number"
          ? Math.max(0, Math.round(rawPayload.usage.prompt_tokens))
          : 0;
      const outputTokens =
        typeof rawPayload?.usage?.completion_tokens === "number"
          ? Math.max(0, Math.round(rawPayload.usage.completion_tokens))
          : 0;
      return NextResponse.json({
        provider: "nvidia_nim",
        model,
        text,
        ...(inputTokens > 0 || outputTokens > 0
          ? { usage: { inputTokens, outputTokens } }
          : {}),
      });
    } catch {
      return NextResponse.json(
        { error: "Resposta inválida recebida da API NVIDIA NIM." },
        { status: 502 },
      );
    }
  };
}
