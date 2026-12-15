export const DEFAULT_PRODUCTION_LOUSA_ORIGIN = "https://aulaplay-web.web.app";
export const EXTENSION_HANDOFF_CHUNK_CHARS = 190_000;
export const MAX_VISION_SLIDES = 15;
export const DEFAULT_TARGET_COUNT = 6;
export const ALLOWED_TARGET_COUNTS = [4, 6, 10];
export const MAX_VISION_WIDTH = 1280;
export const VISION_JPEG_QUALITY = 0.72;
export const MAX_QUEUE_TOTAL_CHARS = 7_500_000;
export const CAPTURE_COOLDOWN_MS = 650;
export const EXTERNAL_FETCH_TIMEOUT_MS = 15_000;
export const PDF_PROBE_TIMEOUT_MS = 8_000;
export const LOUSA_API_TIMEOUT_MS = 45_000;

export function normalizeTargetCount(value) {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return DEFAULT_TARGET_COUNT;
  }
  return Math.max(1, Math.min(10, Math.round(numeric)));
}

export function isRestrictedBrowserUrl(rawUrl) {
  if (!rawUrl) return true;
  return (
    /^(?:chrome|chrome-extension|about|edge|brave|devtools):\/\//i.test(
      rawUrl,
    ) || /^https:\/\/chromewebstore\.google\.com\//i.test(rawUrl)
  );
}

export function normalizeAccountPrefix(prefix) {
  if (typeof prefix !== "string") return "";
  return /^\/u\/\d+$/.test(prefix) ? prefix : "";
}

export function isDirectPdfUrl(rawUrl) {
  if (!rawUrl) return false;
  if (/\.pdf(?:$|[?#])/i.test(rawUrl)) return true;
  return /^https:\/\/drive\.google\.com(?:\/u\/\d+)?\/file\/d\/[a-zA-Z0-9_-]+/i.test(
    rawUrl,
  );
}

export function resolveDirectPdfDownloadUrl(rawUrl) {
  const driveMatch = String(rawUrl || "").match(
    /^https:\/\/drive\.google\.com(\/u\/\d+)?\/file\/d\/([a-zA-Z0-9_-]+)/i,
  );
  if (driveMatch?.[2]) {
    const accountPrefix = normalizeAccountPrefix(driveMatch[1] || "");
    return `https://drive.google.com${accountPrefix}/uc?export=download&id=${driveMatch[2]}`;
  }
  return rawUrl;
}

export function buildGoogleSlidesExportCandidates(
  presentationId,
  accountPrefix = "",
) {
  const safePrefix = normalizeAccountPrefix(accountPrefix);
  const base = `https://docs.google.com/presentation${safePrefix}/d/${presentationId}`;
  return [
    {
      url: `${base}/export/pptx`,
      ext: "pptx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      magic: [0x50, 0x4b],
    },
    {
      url: `${base}/export/pdf`,
      ext: "pdf",
      mimeType: "application/pdf",
      magic: [0x25, 0x50, 0x44, 0x46],
    },
  ];
}

export function formatFetchError(
  error,
  { lousaOrigin = "", targetLabel = "o conteúdo" } = {},
) {
  const name = error && typeof error === "object" ? String(error.name || "") : "";
  const message =
    error instanceof Error ? error.message : String(error || "");
  const isTimeout =
    name === "TimeoutError" ||
    name === "AbortError" ||
    /timed?\s*out|aborted/i.test(message);

  if (isTimeout) {
    if (lousaOrigin) {
      return `Tempo esgotado ao conectar com o AulaPlay (${lousaOrigin}). Verifique se o servidor está ativo e tente novamente.`;
    }
    return `Tempo esgotado ao carregar ${targetLabel}. Tente novamente ou use a Captura Visual.`;
  }

  const isNetwork =
    error instanceof TypeError ||
    /failed to fetch|networkerror|load failed|err_connection/i.test(message);

  if (isNetwork) {
    if (lousaOrigin) {
      return `Não foi possível conectar ao AulaPlay em ${lousaOrigin}. Verifique se o servidor está rodando ou ajuste a URL em Configurações.`;
    }
    return `Erro de rede ao acessar ${targetLabel}. Verifique sua conexão ou use a Captura Visual.`;
  }

  return message || "Erro inesperado de comunicação.";
}

export async function fetchWithTimeout(
  url,
  init = {},
  {
    timeoutMs = EXTERNAL_FETCH_TIMEOUT_MS,
    lousaOrigin = "",
    targetLabel = "o conteúdo",
    fetchImpl = globalThis.fetch,
  } = {},
) {
  let controller = null;
  let timer = null;
  let signal = init.signal;

  if (!signal) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      signal = AbortSignal.timeout(timeoutMs);
    } else if (typeof AbortController !== "undefined") {
      controller = new AbortController();
      signal = controller.signal;
      timer = setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), timeoutMs);
    }
  }

  try {
    return await fetchImpl(url, { ...init, ...(signal ? { signal } : {}) });
  } catch (err) {
    throw new Error(formatFetchError(err, { lousaOrigin, targetLabel }));
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

export function arrayBufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function downscaleCapturedDataUrl(
  dataUrl,
  {
    maxWidth = MAX_VISION_WIDTH,
    quality = VISION_JPEG_QUALITY,
    fetchImpl = globalThis.fetch,
    createImageBitmapImpl = globalThis.createImageBitmap,
    OffscreenCanvasImpl = globalThis.OffscreenCanvas,
  } = {},
) {
  if (
    typeof dataUrl !== "string" ||
    !dataUrl.startsWith("data:image/") ||
    typeof createImageBitmapImpl !== "function" ||
    typeof OffscreenCanvasImpl !== "function"
  ) {
    return dataUrl;
  }

  let bitmap = null;
  try {
    const res = await fetchImpl(dataUrl);
    const blob = await res.blob();
    bitmap = await createImageBitmapImpl(blob);

    const width = Number(bitmap.width) || 0;
    const height = Number(bitmap.height) || 0;
    if (width <= 0 || height <= 0) {
      return dataUrl;
    }

    const needsResize = width > maxWidth;
    if (!needsResize && dataUrl.startsWith("data:image/jpeg") && dataUrl.length <= 350_000) {
      return dataUrl;
    }

    const scale = needsResize ? maxWidth / width : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = new OffscreenCanvasImpl(targetWidth, targetHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return dataUrl;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const compressedBlob = await canvas.convertToBlob({
      type: "image/jpeg",
      quality,
    });
    const outBuffer = await compressedBlob.arrayBuffer();
    const outDataUrl = `data:image/jpeg;base64,${arrayBufferToBase64(outBuffer)}`;

    return needsResize || outDataUrl.length < dataUrl.length
      ? outDataUrl
      : dataUrl;
  } catch {
    return dataUrl;
  } finally {
    if (bitmap && typeof bitmap.close === "function") {
      try {
        bitmap.close();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export function calculateVisionQueuesTotalChars(allQueues) {
  if (!allQueues || typeof allQueues !== "object") return 0;
  let total = 0;
  for (const list of Object.values(allQueues)) {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item === "string") {
          total += item.length;
        }
      }
    }
  }
  return total;
}

export function checkVisionQueueBudget(
  allQueues,
  tabId,
  nextImages,
  maxTotalChars = MAX_QUEUE_TOTAL_CHARS,
) {
  const projected = { ...(allQueues || {}) };
  if (nextImages.length === 0) {
    delete projected[String(tabId)];
  } else {
    projected[String(tabId)] = nextImages.slice(0, MAX_VISION_SLIDES);
  }
  const totalChars = calculateVisionQueuesTotalChars(projected);
  return {
    ok: totalChars <= maxTotalChars,
    totalChars,
    maxTotalChars,
    projected,
  };
}

export function popLastVisionSlideFromQueues(allQueues, tabId) {
  const key = String(tabId);
  const currentList = Array.isArray(allQueues?.[key]) ? allQueues[key] : [];
  if (currentList.length === 0) {
    const projected = { ...(allQueues || {}) };
    delete projected[key];
    return {
      removed: false,
      remainingCount: 0,
      lastPreview: null,
      projected,
    };
  }

  const nextList = currentList.slice(0, -1);
  const projected = { ...(allQueues || {}) };
  if (nextList.length === 0) {
    delete projected[key];
  } else {
    projected[key] = nextList;
  }

  return {
    removed: true,
    remainingCount: nextList.length,
    lastPreview: nextList.length > 0 ? nextList[nextList.length - 1] : null,
    projected,
  };
}

export async function executeVisionQueueSubmission({
  tabId,
  getQueue,
  setQueue,
  submitImages,
  title,
  returnUrl,
  targetCount,
  onStage,
}) {
  onStage?.("reading", "Lendo slides...");
  const images = await getQueue(tabId);
  if (!Array.isArray(images) || images.length === 0) {
    return {
      ok: false,
      error: "Nenhum slide capturado ainda.",
      preservedCount: 0,
    };
  }

  const safeTargetCount = normalizeTargetCount(targetCount);
  try {
    onStage?.("generating", "Gerando perguntas com IA...");
    const result = await submitImages(
      images,
      title,
      returnUrl,
      safeTargetCount,
      onStage,
    );
    if (result?.ok) {
      await setQueue(tabId, []);
      return {
        ...result,
        preservedCount: 0,
      };
    }
    return {
      ok: false,
      retryable: true,
      preservedCount: images.length,
      error:
        result?.error ||
        "Falha ao gerar jogo pelas capturas. Sua fila foi preservada para tentar novamente.",
    };
  } catch (err) {
    return {
      ok: false,
      retryable: true,
      preservedCount: images.length,
      error:
        err instanceof Error
          ? err.message
          : "Falha ao gerar jogo pelas capturas. Sua fila foi preservada para tentar novamente.",
    };
  }
}

export function computeCaptureWaitMs(
  lastCaptureAtMs,
  nowMs = Date.now(),
  cooldownMs = CAPTURE_COOLDOWN_MS,
) {
  if (typeof lastCaptureAtMs !== "number" || !Number.isFinite(lastCaptureAtMs)) {
    return 0;
  }
  const elapsed = nowMs - lastCaptureAtMs;
  if (elapsed < 0 || elapsed >= cooldownMs) {
    return 0;
  }
  return cooldownMs - elapsed;
}

export async function probeUrlIsPdf(
  rawUrl,
  { fetchImpl = globalThis.fetch, timeoutMs = PDF_PROBE_TIMEOUT_MS } = {},
) {
  if (!/^https?:\/\//i.test(String(rawUrl || ""))) {
    return false;
  }

  try {
    const headRes = await fetchWithTimeout(
      rawUrl,
      { method: "HEAD", credentials: "include" },
      { timeoutMs, fetchImpl, targetLabel: "o documento" },
    );
    if (headRes.ok) {
      const contentType = (headRes.headers?.get("content-type") || "").toLowerCase();
      if (contentType.includes("application/pdf")) {
        return true;
      }
      if (contentType && !contentType.includes("octet-stream")) {
        return false;
      }
    } else if (headRes.status !== 405 && headRes.status !== 501) {
      return false;
    }

    const getRes = await fetchWithTimeout(
      rawUrl,
      {
        method: "GET",
        credentials: "include",
        headers: { Range: "bytes=0-1023" },
      },
      { timeoutMs, fetchImpl, targetLabel: "o documento" },
    );
    if (!getRes.ok && getRes.status !== 206) {
      return false;
    }
    const contentType = (getRes.headers?.get("content-type") || "").toLowerCase();
    if (contentType.includes("application/pdf")) {
      return true;
    }
    const buf = await getRes.arrayBuffer();
    const bytes = new Uint8Array(buf);
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    );
  } catch {
    return false;
  }
}

export function isFirebaseStaticHostingOrigin(rawOrigin) {
  try {
    const parsed = new URL(String(rawOrigin || "").trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === "aulaplay-web.web.app" ||
      host === "aulaplay-web.firebaseapp.com" ||
      /^aulaplay-web--[a-z0-9-]+\.web\.app$/.test(host)
    );
  } catch {
    return false;
  }
}

export function splitStringIntoChunks(
  rawText,
  chunkSize = EXTENSION_HANDOFF_CHUNK_CHARS,
) {
  const safeText = String(rawText ?? "");
  const safeSize =
    typeof chunkSize === "number" && Number.isFinite(chunkSize) && chunkSize > 0
      ? Math.floor(chunkSize)
      : EXTENSION_HANDOFF_CHUNK_CHARS;
  if (safeText.length <= safeSize) {
    return [safeText];
  }
  const chunks = [];
  for (let offset = 0; offset < safeText.length; offset += safeSize) {
    chunks.push(safeText.slice(offset, offset + safeSize));
  }
  return chunks;
}

export function buildExtensionLaunchUrl(
  lousaOrigin,
  { nonce, targetCount = DEFAULT_TARGET_COUNT } = {},
) {
  const normalizedOrigin =
    String(lousaOrigin || DEFAULT_PRODUCTION_LOUSA_ORIGIN)
      .trim()
      .replace(/\/+$/, "") || DEFAULT_PRODUCTION_LOUSA_ORIGIN;
  const safeTargetCount = normalizeTargetCount(targetCount);
  const params = new URLSearchParams({
    mode: "extension",
    nonce: String(nonce || ""),
    targetCount: String(safeTargetCount),
  });
  return `${normalizedOrigin}/launch?${params.toString()}`;
}
