import {
  buildExtensionLaunchUrl,
  buildGoogleSlidesExportCandidates,
  CAPTURE_COOLDOWN_MS,
  checkVisionQueueBudget,
  computeCaptureWaitMs,
  DEFAULT_PRODUCTION_LOUSA_ORIGIN,
  DEFAULT_TARGET_COUNT,
  downscaleCapturedDataUrl,
  executeVisionQueueSubmission,
  EXTERNAL_FETCH_TIMEOUT_MS,
  fetchWithTimeout,
  isDirectPdfUrl,
  isFirebaseStaticHostingOrigin,
  isRestrictedBrowserUrl,
  LOUSA_API_TIMEOUT_MS,
  MAX_VISION_SLIDES,
  normalizeTargetCount,
  popLastVisionSlideFromQueues,
  probeUrlIsPdf,
  resolveDirectPdfDownloadUrl,
  splitStringIntoChunks,
} from "./sw-helpers.js";

const DEFAULT_LOUSA_ORIGIN = DEFAULT_PRODUCTION_LOUSA_ORIGIN;
const STORAGE_ORIGIN_KEY = "lousaOrigin";
const STORAGE_TARGET_COUNT_KEY = "lousaTargetCount";
const VISION_QUEUE_STORAGE_KEY = "lousaVisionQueueByTab";
const LAST_CAPTURE_SESSION_KEY = "lousaLastCaptureAtMs";
const MAX_INLINE_FRAGMENT_CHARS = 240_000;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

async function getConfiguredTargetCount(override) {
  if (override !== undefined && override !== null && override !== "") {
    return normalizeTargetCount(override);
  }
  try {
    const stored = await chrome.storage.local.get({
      [STORAGE_TARGET_COUNT_KEY]: DEFAULT_TARGET_COUNT,
    });
    return normalizeTargetCount(stored[STORAGE_TARGET_COUNT_KEY]);
  } catch {
    return DEFAULT_TARGET_COUNT;
  }
}

function notifyStage(tabId, stage, message) {
  const payload = { type: "LOUSA_STAGE_UPDATE", stage, message };
  try {
    const runtimePromise = chrome.runtime.sendMessage(payload);
    if (runtimePromise && typeof runtimePromise.catch === "function") {
      runtimePromise.catch(() => {});
    }
  } catch {
    // Ignore when popup is not listening
  }
  if (typeof tabId === "number") {
    try {
      const tabPromise = chrome.tabs.sendMessage(tabId, payload);
      if (tabPromise && typeof tabPromise.catch === "function") {
        tabPromise.catch(() => {});
      }
    } catch {
      // Ignore when HUD is not mounted on tab
    }
  }
}

function normalizeOrigin(rawOrigin) {
  const cleaned = String(rawOrigin || DEFAULT_LOUSA_ORIGIN)
    .trim()
    .replace(/\/+$/, "");
  return cleaned || DEFAULT_LOUSA_ORIGIN;
}

async function getConfiguredLousaOrigin() {
  const stored = await chrome.storage.local.get({
    [STORAGE_ORIGIN_KEY]: DEFAULT_LOUSA_ORIGIN,
  });
  return normalizeOrigin(stored[STORAGE_ORIGIN_KEY]);
}

function encodePayloadToBase64Url(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function createLaunchNonce() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function deliverChunksToLaunchTab(tabId, nonce, chunks) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    args: [nonce, chunks],
    func: (expectedNonce, payloadChunks) =>
      new Promise((resolve) => {
        let done = false;
        let retryTimer = null;
        let maxTimer = null;

        const finish = (ok) => {
          if (done) return;
          done = true;
          if (retryTimer) clearInterval(retryTimer);
          if (maxTimer) clearTimeout(maxTimer);
          window.removeEventListener("message", onReply);
          resolve(ok);
        };

        const sendAll = () => {
          if (done) return;
          try {
            if (payloadChunks.length === 1) {
              const parsed = JSON.parse(payloadChunks[0]);
              window.postMessage(
                {
                  type: "LOUSA_EXTENSION_HANDOFF",
                  nonce: expectedNonce,
                  handoff: parsed,
                },
                window.location.origin,
              );
            } else {
              for (let i = 0; i < payloadChunks.length; i += 1) {
                window.postMessage(
                  {
                    type: "LOUSA_EXTENSION_CHUNK",
                    nonce: expectedNonce,
                    chunkIndex: i,
                    totalChunks: payloadChunks.length,
                    data: payloadChunks[i],
                  },
                  window.location.origin,
                );
              }
            }
          } catch {
            // Keep retrying until page listener confirms receipt
          }
        };

        const onReply = (event) => {
          if (event.origin !== window.location.origin || !event.data) return;
          if (
            event.data.type === "LOUSA_EXTENSION_RECEIVED" &&
            event.data.nonce === expectedNonce
          ) {
            finish(true);
            return;
          }
          if (
            event.data.type === "LOUSA_EXTENSION_LISTENING" &&
            event.data.nonce === expectedNonce
          ) {
            sendAll();
          }
        };

        window.addEventListener("message", onReply);
        sendAll();
        retryTimer = setInterval(sendAll, 350);
        maxTimer = setTimeout(() => finish(false), 12_000);
      }),
  });
  return Boolean(results?.[0]?.result);
}

async function handoffToExtensionLaunchTab(
  lousaOrigin,
  safeTargetCount,
  handoffPayload,
  onStage,
) {
  const normalizedOrigin = normalizeOrigin(lousaOrigin);
  const nonce = createLaunchNonce();
  const launchUrl = buildExtensionLaunchUrl(normalizedOrigin, {
    nonce,
    targetCount: safeTargetCount,
  });
  const chunks = splitStringIntoChunks(JSON.stringify(handoffPayload));

  onStage?.("opening", "Abrindo AulaPlay no navegador...");
  const tab = await chrome.tabs.create({ url: launchUrl, active: true });
  const targetTabId = tab?.id;
  if (typeof targetTabId !== "number") {
    return {
      ok: false,
      retryable: true,
      error: "Não foi possível abrir uma nova aba do AulaPlay.",
    };
  }

  return await new Promise((resolve) => {
    let settled = false;
    let delivering = false;
    let timeoutId = null;

    const cleanup = () => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      if (timeoutId) clearTimeout(timeoutId);
    };

    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(outcome);
    };

    const maybeDeliver = async (tabObj) => {
      if (settled || delivering) return;
      const currentUrl = tabObj?.url || "";
      if (
        tabObj?.status === "complete" &&
        currentUrl.startsWith(`${normalizedOrigin}/launch`)
      ) {
        delivering = true;
        try {
          const delivered = await deliverChunksToLaunchTab(
            targetTabId,
            nonce,
            chunks,
          );
          if (delivered) {
            finish({ ok: true, tabId: targetTabId, lousaOrigin: normalizedOrigin });
          } else {
            finish({
              ok: false,
              retryable: true,
              error:
                "A aba do AulaPlay não respondeu à transferência da extensão. Tente novamente.",
            });
          }
        } catch (err) {
          finish({
            ok: false,
            retryable: true,
            error:
              err instanceof Error
                ? err.message
                : "Falha ao transferir slides para a aba do AulaPlay.",
          });
        }
      }
    };

    const onUpdated = (updatedTabId, _changeInfo, updatedTab) => {
      if (updatedTabId !== targetTabId) return;
      void maybeDeliver(updatedTab);
    };

    const onRemoved = (removedTabId) => {
      if (removedTabId !== targetTabId) return;
      finish({
        ok: false,
        retryable: true,
        error: "A aba do AulaPlay foi fechada antes de concluir a transferência.",
      });
    };

    timeoutId = setTimeout(() => {
      finish({
        ok: false,
        retryable: true,
        error:
          "Tempo esgotado aguardando o carregamento ou login no AulaPlay. Conclua o login e tente novamente.",
      });
    }, 90_000);

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    void chrome.tabs.get(targetTabId).then(maybeDeliver).catch(() => {});
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function captureVisibleTabSafely(windowId) {
  const sessionStorage = chrome.storage?.session;
  if (sessionStorage) {
    try {
      const stored = await sessionStorage.get(LAST_CAPTURE_SESSION_KEY);
      const waitMs = computeCaptureWaitMs(
        stored?.[LAST_CAPTURE_SESSION_KEY],
        Date.now(),
        CAPTURE_COOLDOWN_MS,
      );
      if (waitMs > 0) {
        await sleep(waitMs);
      }
      await sessionStorage.set({ [LAST_CAPTURE_SESSION_KEY]: Date.now() });
    } catch {
      // Proceed even if session storage is temporarily unavailable
    }
  }

  const rawDataUrl = await chrome.tabs.captureVisibleTab(windowId, {
    format: "jpeg",
    quality: 75,
  });
  return await downscaleCapturedDataUrl(rawDataUrl);
}

async function submitApiOrExtensionHandoff({
  lousaOrigin,
  safeTargetCount,
  handoffPayload,
  apiPath,
  buildFetchOptions,
  unauthorizedMessage,
  defaultErrorMessage,
  retryableOnApiError = false,
  onStage,
}) {
  if (isFirebaseStaticHostingOrigin(lousaOrigin)) {
    return await handoffToExtensionLaunchTab(
      lousaOrigin,
      safeTargetCount,
      handoffPayload,
      onStage,
    );
  }

  onStage?.("generating", "Gerando perguntas com IA...");
  const res = await fetchWithTimeout(
    `${lousaOrigin}${apiPath}`,
    buildFetchOptions(),
    {
      timeoutMs: LOUSA_API_TIMEOUT_MS,
      lousaOrigin,
      targetLabel: "o AulaPlay",
    },
  );
  if (res.status === 404 || res.status === 405) {
    return await handoffToExtensionLaunchTab(
      lousaOrigin,
      safeTargetCount,
      handoffPayload,
      onStage,
    );
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    await chrome.tabs.create({ url: `${lousaOrigin}/login`, active: true });
    return {
      ok: false,
      retryable: true,
      error: unauthorizedMessage,
    };
  }
  if (!res.ok || !data.sessionId) {
    return {
      ok: false,
      ...(retryableOnApiError ? { retryable: true } : {}),
      error: data.message || defaultErrorMessage,
    };
  }

  onStage?.("opening", "Abrindo Lobby...");
  const tab = await chrome.tabs.create({
    url: `${lousaOrigin}/lobby/${data.sessionId}`,
    active: true,
  });
  return { ok: true, tabId: tab.id, sessionId: data.sessionId, lousaOrigin };
}

async function openPayloadInLousaViva(payload, targetCount, onStage) {
  const lousaOrigin = await getConfiguredLousaOrigin();
  const safeTargetCount = await getConfiguredTargetCount(targetCount);
  const encoded = encodePayloadToBase64Url(payload);

  if (encoded.length <= MAX_INLINE_FRAGMENT_CHARS) {
    onStage?.("opening", "Abrindo Lobby...");
    const targetParam =
      safeTargetCount !== DEFAULT_TARGET_COUNT
        ? `&targetCount=${safeTargetCount}`
        : "";
    const launchUrl = `${lousaOrigin}/launch?mode=fragment${targetParam}#payload=${encoded}`;
    const tab = await chrome.tabs.create({ url: launchUrl, active: true });
    return { ok: true, tabId: tab.id, lousaOrigin };
  }

  return await submitApiOrExtensionHandoff({
    lousaOrigin,
    safeTargetCount,
    handoffPayload: {
      kind: "payload",
      payload,
      targetCount: safeTargetCount,
    },
    apiPath: `/api/ingest/payload?targetCount=${safeTargetCount}`,
    buildFetchOptions: () => ({
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
    unauthorizedMessage:
      "Faça login como professor na aba do AulaPlay que abrimos e clique em 'Tentar novamente'.",
    defaultErrorMessage: "Não foi possível enviar os slides para o AulaPlay.",
    onStage,
  });
}

async function uploadDocumentToLousaViva(
  bytes,
  filename,
  mimeType,
  title,
  targetCount,
  onStage,
) {
  const lousaOrigin = await getConfiguredLousaOrigin();
  const safeTargetCount = await getConfiguredTargetCount(targetCount);

  return await submitApiOrExtensionHandoff({
    lousaOrigin,
    safeTargetCount,
    handoffPayload: {
      kind: "document",
      fileBase64: uint8ArrayToBase64(bytes),
      filename,
      mimeType,
      ...(title && title.trim() ? { title: title.trim() } : {}),
      targetCount: safeTargetCount,
    },
    apiPath: "/api/ingest/document",
    buildFetchOptions: () => {
      const formData = new FormData();
      const blob = new Blob([bytes], { type: mimeType });
      formData.set("file", blob, filename);
      formData.set("targetCount", String(safeTargetCount));
      if (title && title.trim()) {
        formData.set("title", title.trim());
      }
      return {
        method: "POST",
        credentials: "include",
        body: formData,
      };
    },
    unauthorizedMessage:
      "Faça login como professor na aba do AulaPlay que abrimos e clique em 'Tentar novamente'.",
    defaultErrorMessage:
      "Não foi possível processar o documento enviado no AulaPlay.",
    onStage,
  });
}

async function submitVisionImagesToLousaViva(
  images,
  title,
  returnUrl,
  targetCount,
  onStage,
) {
  const lousaOrigin = await getConfiguredLousaOrigin();
  const safeTargetCount = await getConfiguredTargetCount(targetCount);

  return await submitApiOrExtensionHandoff({
    lousaOrigin,
    safeTargetCount,
    handoffPayload: {
      kind: "vision",
      title: title || "Slides Capturados",
      targetCount: safeTargetCount,
      ...(returnUrl ? { returnUrl } : {}),
      images: images.map((dataUrl) => ({ dataUrl })),
    },
    apiPath: "/api/ingest/vision",
    buildFetchOptions: () => ({
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title || "Slides Capturados",
        targetCount: safeTargetCount,
        ...(returnUrl ? { returnUrl } : {}),
        images: images.map((dataUrl) => ({ dataUrl })),
      }),
    }),
    unauthorizedMessage:
      "Faça login como professor na aba do AulaPlay que abrimos e clique em 'Tentar novamente' (sua fila de capturas foi preservada).",
    defaultErrorMessage:
      "Não foi possível interpretar os slides capturados com IA.",
    retryableOnApiError: true,
    onStage,
  });
}

async function fetchPdfDirectly(pdfUrl, cleanTitle, targetCount, onStage) {
  if (/^file:\/\//i.test(pdfUrl)) {
    const allowed = await chrome.extension.isAllowedFileSchemeAccess();
    if (!allowed) {
      return {
        ok: false,
        needsVision: true,
        error:
          "Para ler PDFs locais direto do arquivo, ative 'Permitir acesso a URLs de arquivo' nos detalhes da extensão em chrome://extensions — ou clique em 'Capturar Slide Atual com IA'.",
      };
    }
  }

  onStage?.("reading", "Lendo slides...");
  const targetUrl = resolveDirectPdfDownloadUrl(pdfUrl);
  const res = await fetchWithTimeout(
    targetUrl,
    { credentials: "include" },
    {
      timeoutMs: EXTERNAL_FETCH_TIMEOUT_MS,
      targetLabel: "o arquivo PDF",
    },
  );
  if (!res.ok) {
    return {
      ok: false,
      needsVision: true,
      error: `Não foi possível baixar o PDF (${res.status}). Tente a Captura Visual abaixo!`,
    };
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      error: "O PDF excede o limite de 15 MB ou está vazio.",
    };
  }

  const bytes = new Uint8Array(buffer);
  const isPdfMagic =
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46;
  if (!isPdfMagic) {
    return {
      ok: false,
      needsVision: true,
      error:
        "O endereço não retornou um PDF direto (pode exigir download manual). Use a Captura Visual ou importe o arquivo no AulaPlay.",
    };
  }

  return await uploadDocumentToLousaViva(
    bytes,
    "slides-navegador.pdf",
    "application/pdf",
    cleanTitle,
    targetCount,
    onStage,
  );
}

async function extractAndLaunchFromTab(activeTab, targetCount, onStage) {
  const tabId = activeTab.id;
  const tabUrl = activeTab.url || "";
  const cleanTitle = (activeTab.title || "Slides da Aula").replace(/\.pdf$/i, "").trim();

  if (isRestrictedBrowserUrl(tabUrl)) {
    return {
      ok: false,
      error:
        "Esta aba interna do navegador não permite leitura de slides. Abra um slide ou PDF para continuar.",
    };
  }

  onStage?.("reading", "Lendo slides...");

  if (isDirectPdfUrl(tabUrl)) {
    return await fetchPdfDirectly(tabUrl, cleanTitle, targetCount, onStage);
  }

  // Inject universal frame extractor across all accessible frames (top page + iframes like PowerPoint).
  // If scripting fails on an http(s) URL (e.g. Chrome PDF Viewer on an extensionless PDF URL like /pdf/1234),
  // probe Content-Type for application/pdf and fall back to fetchPdfDirectly.
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content/universal-frame.js"],
    });
  } catch (scriptErr) {
    if (/^https?:\/\//i.test(tabUrl) && (await probeUrlIsPdf(tabUrl))) {
      return await fetchPdfDirectly(tabUrl, cleanTitle, targetCount, onStage);
    }
    throw scriptErr;
  }

  const frameRuns = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => globalThis.__lousaExtractFrame?.() ?? null,
  });

  const frameResults = frameRuns
    .map((entry) => ({ frameId: entry.frameId, result: entry.result }))
    .filter((entry) => Boolean(entry.result));

  const topFrame =
    frameResults.find((f) => f.frameId === 0)?.result ?? frameResults[0]?.result;

  if (topFrame?.kind === "google_slides") {
    const accountPrefix = topFrame.accountPrefix || "";
    // 1. Try service worker fetch first (bypasses cross-origin 302 redirects to *.googleusercontent.com while preserving cookies & /u/N/ prefix)
    if (!topFrame.isPublished) {
      const exportCandidates = buildGoogleSlidesExportCandidates(
        topFrame.presentationId,
        accountPrefix,
      );
      for (const cand of exportCandidates) {
        try {
          const res = await fetchWithTimeout(
            cand.url,
            { credentials: "include" },
            {
              timeoutMs: EXTERNAL_FETCH_TIMEOUT_MS,
              targetLabel: "o Google Slides",
            },
          );
          if (res.ok) {
            const buf = await res.arrayBuffer();
            if (buf.byteLength > 0 && buf.byteLength <= MAX_DOCUMENT_BYTES) {
              const bytes = new Uint8Array(buf);
              if (cand.magic.every((b, i) => bytes[i] === b)) {
                return await uploadDocumentToLousaViva(
                  bytes,
                  `google-slides-${topFrame.presentationId}.${cand.ext}`,
                  cand.mimeType,
                  topFrame.title,
                  targetCount,
                  onStage,
                );
              }
            }
          }
        } catch {
          // Try next strategy or in-tab fallback
        }
      }
    }

    // 2. Fallback to in-tab export/htmlpresent parsing
    const [exportRun] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (id, title, isPub, acctPrefix) =>
        globalThis.__lousaExportGoogleSlides?.(id, title, isPub, acctPrefix) ?? {
          ok: false,
          error: "Falha ao executar exportador do Google Slides.",
        },
      args: [
        topFrame.presentationId,
        topFrame.title,
        topFrame.isPublished,
        accountPrefix,
      ],
    });

    const exported = exportRun?.result;
    if (exported?.ok && exported.kind === "binary") {
      return await uploadDocumentToLousaViva(
        base64ToUint8Array(exported.dataBase64),
        exported.filename,
        exported.mimeType,
        exported.title,
        targetCount,
        onStage,
      );
    }
    if (exported?.ok && exported.kind === "payload") {
      return await openPayloadInLousaViva(exported.payload, targetCount, onStage);
    }
    if (topFrame.fallbackPayload && topFrame.fallbackPayload.slides.length >= 2) {
      return await openPayloadInLousaViva(
        topFrame.fallbackPayload,
        targetCount,
        onStage,
      );
    }
    return {
      ok: false,
      needsVision: true,
      error:
        exported?.error ||
        "Não foi possível exportar automaticamente este Google Slides. Use a Captura Visual abaixo!",
    };
  }

  const pdfFrame = frameResults.find((f) => f.result.kind === "pdf_url");
  if (pdfFrame && pdfFrame.result.kind === "pdf_url") {
    const { pdfUrl, title } = pdfFrame.result;
    try {
      const [tabPdfRun] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [pdfFrame.frameId] },
        func: (target) => globalThis.__lousaFetchSameOriginPdf?.(target) ?? null,
        args: [pdfUrl],
      });
      if (tabPdfRun?.result?.ok && tabPdfRun.result.dataBase64) {
        return await uploadDocumentToLousaViva(
          base64ToUint8Array(tabPdfRun.result.dataBase64),
          "slides-embutidos.pdf",
          "application/pdf",
          title,
          targetCount,
          onStage,
        );
      }
    } catch {
      // Fallback to service worker fetch
    }
    return await fetchPdfDirectly(pdfUrl, title, targetCount, onStage);
  }

  const payloadFrames = frameResults
    .filter((f) => f.result.kind === "payload")
    .map((f) => f.result);

  if (payloadFrames.length > 0) {
    // Pick the richest payload (highest total characters across extracted slides)
    let best = payloadFrames[0];
    let bestScore = -1;
    for (const candidate of payloadFrames) {
      const score = candidate.payload.slides.reduce(
        (sum, s) => sum + (s.title?.length ?? 0) + (s.bodyText?.length ?? 0),
        0,
      );
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return await openPayloadInLousaViva(best.payload, targetCount, onStage);
  }

  const visionFrame = frameResults.find((f) => f.result.kind === "needs_vision");
  if (visionFrame && visionFrame.result.kind === "needs_vision") {
    return {
      ok: false,
      needsVision: true,
      error: visionFrame.result.reason,
    };
  }

  return {
    ok: false,
    needsVision: true,
    error:
      "Não encontramos texto de slides estruturados nesta página. Use a Captura Visual abaixo para ler a tela com IA!",
  };
}

async function getVisionQueue(tabId) {
  const data = await chrome.storage.local.get({
    [VISION_QUEUE_STORAGE_KEY]: {},
  });
  const allQueues = data[VISION_QUEUE_STORAGE_KEY] || {};
  const list = allQueues[String(tabId)];
  return Array.isArray(list) ? list : [];
}

async function setVisionQueue(tabId, images) {
  const data = await chrome.storage.local.get({
    [VISION_QUEUE_STORAGE_KEY]: {},
  });
  const budget = checkVisionQueueBudget(
    data[VISION_QUEUE_STORAGE_KEY] || {},
    tabId,
    images,
  );
  if (!budget.ok) {
    throw new Error(
      "Limite de armazenamento de capturas atingido. Clique em 'Gerar Jogo' com os slides já capturados ou limpe a fila.",
    );
  }
  await chrome.storage.local.set({
    [VISION_QUEUE_STORAGE_KEY]: budget.projected,
  });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await setVisionQueue(tabId, []);
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === "install") {
    const current = await chrome.storage.local.get(STORAGE_ORIGIN_KEY);
    if (!current[STORAGE_ORIGIN_KEY]) {
      await chrome.storage.local.set({
        [STORAGE_ORIGIN_KEY]: DEFAULT_LOUSA_ORIGIN,
      });
    }
  }

  try {
    const existingTabs = await chrome.tabs.query({
      url: ["https://*.e-stacy.com.br/*", "https://e-stacy.com.br/*"],
    });
    for (const tab of existingTabs) {
      if (typeof tab.id === "number") {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ["content/content.js"],
          });
        } catch {
          // Ignore restricted or unloaded tabs
        }
      }
    }
  } catch {
    // Ignore tab query errors during startup
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") {
    return false;
  }

  if (message.type === "LOUSA_OPEN_PAYLOAD") {
    (async () => {
      try {
        const result = await openPayloadInLousaViva(
          message.payload,
          message.targetCount,
          (stage, msg) => notifyStage(sender.tab?.id, stage, msg),
        );
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Falha ao abrir o AulaPlay.",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_LAUNCH_FROM_POPUP") {
    (async () => {
      try {
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!activeTab || typeof activeTab.id !== "number") {
          sendResponse({
            ok: false,
            error: "Nenhuma aba ativa encontrada.",
          });
          return;
        }
        const result = await extractAndLaunchFromTab(
          activeTab,
          message.targetCount,
          (stage, msg) => notifyStage(undefined, stage, msg),
        );
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          needsVision: true,
          error:
            err instanceof Error
              ? err.message
              : "Não foi possível ler os slides desta aba.",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_CAPTURE_AND_LAUNCH") {
    (async () => {
      try {
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!activeTab || typeof activeTab.id !== "number") {
          sendResponse({ ok: false, error: "Nenhuma aba ativa encontrada." });
          return;
        }
        if (isRestrictedBrowserUrl(activeTab.url || "")) {
          sendResponse({
            ok: false,
            error: "Abra uma apresentação ou slide antes de capturar a tela.",
          });
          return;
        }
        const onStage = (stage, msg) => notifyStage(undefined, stage, msg);
        onStage("reading", "Lendo slides...");
        const dataUrl = await captureVisibleTabSafely(activeTab.windowId);
        const result = await submitVisionImagesToLousaViva(
          [dataUrl],
          activeTab.title,
          activeTab.url,
          message.targetCount,
          onStage,
        );
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          retryable: true,
          error:
            err instanceof Error
              ? err.message
              : "Falha ao capturar e enviar a imagem do slide.",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_OPEN_VISION_HUD") {
    (async () => {
      try {
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!activeTab || typeof activeTab.id !== "number") {
          sendResponse({ ok: false, error: "Nenhuma aba ativa encontrada." });
          return;
        }
        if (isRestrictedBrowserUrl(activeTab.url || "")) {
          sendResponse({
            ok: false,
            error: "Não é possível exibir o capturador em páginas internas do Chrome.",
          });
          return;
        }
        await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          files: ["content/capture-hud.js"],
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Use 'Capturar Slide Atual' diretamente aqui no popup (esta página bloqueia barras flutuantes).",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_CAPTURE_CURRENT") {
    (async () => {
      try {
        const tabId = sender.tab?.id;
        const windowId = sender.tab?.windowId;
        if (typeof tabId !== "number" || typeof windowId !== "number") {
          sendResponse({ ok: false, error: "Aba de origem não identificada." });
          return;
        }
        const existing = await getVisionQueue(tabId);
        if (existing.length >= MAX_VISION_SLIDES) {
          sendResponse({
            ok: false,
            error: `Limite de ${MAX_VISION_SLIDES} capturas atingido.`,
            count: existing.length,
            lastPreview: existing[existing.length - 1] ?? null,
          });
          return;
        }
        const dataUrl = await captureVisibleTabSafely(windowId);
        const next = [...existing, dataUrl];
        await setVisionQueue(tabId, next);
        sendResponse({
          ok: true,
          count: next.length,
          max: MAX_VISION_SLIDES,
          lastPreview: dataUrl,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Falha ao capturar a imagem desta aba.",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_POP_LAST") {
    (async () => {
      try {
        const tabId = sender.tab?.id;
        if (typeof tabId !== "number") {
          sendResponse({ ok: false, error: "Aba de origem não identificada." });
          return;
        }
        const data = await chrome.storage.local.get({
          [VISION_QUEUE_STORAGE_KEY]: {},
        });
        const popped = popLastVisionSlideFromQueues(
          data[VISION_QUEUE_STORAGE_KEY] || {},
          tabId,
        );
        await chrome.storage.local.set({
          [VISION_QUEUE_STORAGE_KEY]: popped.projected,
        });
        sendResponse({
          ok: true,
          removed: popped.removed,
          count: popped.remainingCount,
          max: MAX_VISION_SLIDES,
          lastPreview: popped.lastPreview,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Não foi possível desfazer a última captura.",
        });
      }
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_GET_COUNT") {
    (async () => {
      const tabId = sender.tab?.id;
      const targetCount = await getConfiguredTargetCount();
      if (typeof tabId !== "number") {
        sendResponse({ count: 0, max: MAX_VISION_SLIDES, lastPreview: null, targetCount });
        return;
      }
      const existing = await getVisionQueue(tabId);
      sendResponse({
        count: existing.length,
        max: MAX_VISION_SLIDES,
        lastPreview: existing.length > 0 ? existing[existing.length - 1] : null,
        targetCount,
      });
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_CLEAR_QUEUE") {
    (async () => {
      const tabId = sender.tab?.id;
      if (typeof tabId === "number") {
        await setVisionQueue(tabId, []);
      }
      sendResponse({ ok: true, count: 0, lastPreview: null });
    })();
    return true;
  }

  if (message.type === "LOUSA_VISION_SUBMIT_QUEUE") {
    (async () => {
      const tabId = sender.tab?.id;
      if (typeof tabId !== "number") {
        sendResponse({ ok: false, error: "Aba não encontrada." });
        return;
      }
      const resolvedTargetCount = await getConfiguredTargetCount(
        message.targetCount,
      );
      if (message.targetCount !== undefined) {
        await chrome.storage.local
          .set({ [STORAGE_TARGET_COUNT_KEY]: resolvedTargetCount })
          .catch(() => {});
      }
      const result = await executeVisionQueueSubmission({
        tabId,
        getQueue: getVisionQueue,
        setQueue: setVisionQueue,
        submitImages: submitVisionImagesToLousaViva,
        title: message.title || sender.tab?.title,
        returnUrl: message.returnUrl || sender.tab?.url,
        targetCount: resolvedTargetCount,
        onStage: (stage, msg) => notifyStage(tabId, stage, msg),
      });
      sendResponse(result);
    })();
    return true;
  }

  return false;
});
