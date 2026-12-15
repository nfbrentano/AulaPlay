const DEFAULT_LOUSA_ORIGIN = "https://aulaplay-web.web.app";
const DEFAULT_TARGET_COUNT = 6;
const STORAGE_ORIGIN_KEY = "lousaOrigin";
const STORAGE_TARGET_COUNT_KEY = "lousaTargetCount";

const launchBtn = document.getElementById("launch-btn");
const visionOneBtn = document.getElementById("vision-one-btn");
const visionHudBtn = document.getElementById("vision-hud-btn");
const visionPanel = document.getElementById("vision-panel");
const platformBadge = document.getElementById("platform-badge");
const statusBox = document.getElementById("status-box");
const retryBtn = document.getElementById("retry-btn");
const settingsForm = document.getElementById("settings-form");
const originInput = document.getElementById("origin-input");
const countRadios = Array.from(
  document.querySelectorAll('input[name="target-count"]'),
);

let cachedTabOriginPattern = null;
let cachedNeedsTabPermission = false;
let cachedLousaOriginPattern = null;
let cachedNeedsLousaPermission = false;
let cachedIsRestricted = false;
let cachedPlatform = "web";
let selectedTargetCount = DEFAULT_TARGET_COUNT;
let lastFailedAction = null;
let actionInFlight = false;

function showStatus(message, isError, { allowRetry = false } = {}) {
  if (!statusBox) return;
  statusBox.hidden = false;
  statusBox.className = `status-box ${isError ? "status-err" : "status-ok"}`;
  statusBox.textContent = message;
  if (retryBtn) {
    retryBtn.hidden = !(isError && allowRetry && lastFailedAction);
  }
}

function classifyUrlPlatform(rawUrl) {
  if (!rawUrl) return { id: "restricted", label: "Indisponível", restricted: true };
  if (/^(?:chrome|chrome-extension|about|edge|brave|devtools):\/\//i.test(rawUrl)) {
    return { id: "restricted", label: "Página do Chrome", restricted: true };
  }
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();
    if (host === "e-stacy.com.br" || host.endsWith(".e-stacy.com.br")) {
      return { id: "e-stacy", label: "E-Stacy", restricted: false };
    }
    if (host === "docs.google.com" && /\/presentation\//i.test(pathLower)) {
      return { id: "google_slides", label: "Google Slides", restricted: false };
    }
    if (host === "canva.com" || host.endsWith(".canva.com") || host.endsWith(".canva.site")) {
      return { id: "canva", label: "Canva", restricted: false };
    }
    if (
      host === "onedrive.live.com" ||
      host.endsWith(".sharepoint.com") ||
      host.endsWith(".officeapps.live.com")
    ) {
      return { id: "powerpoint", label: "PowerPoint Online", restricted: false };
    }
    if (
      /\.pdf(?:$|[?#])/i.test(`${parsed.pathname}${parsed.search}`) ||
      (host === "drive.google.com" && /\/file\/d\//i.test(pathLower))
    ) {
      return { id: "pdf", label: "PDF no navegador", restricted: false };
    }
    return { id: "web", label: "Página Web", restricted: false };
  } catch {
    return { id: "web", label: "Página Web", restricted: false };
  }
}

async function computeMissingPermission(rawUrl) {
  if (!rawUrl) return { pattern: null, missing: false };
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { pattern: null, missing: false };
    }
    const pattern = `${parsed.origin}/*`;
    const has = await chrome.permissions.contains({ origins: [pattern] });
    return { pattern, missing: !has };
  } catch {
    return { pattern: null, missing: false };
  }
}

function setAllActionButtonsDisabled(disabled) {
  if (launchBtn) launchBtn.disabled = disabled;
  if (visionOneBtn) visionOneBtn.disabled = disabled;
  if (visionHudBtn) visionHudBtn.disabled = disabled;
  if (retryBtn) retryBtn.disabled = disabled;
}

function requestMissingPermissionsSync() {
  const missingOrigins = [];
  if (cachedNeedsTabPermission && cachedTabOriginPattern) {
    missingOrigins.push(cachedTabOriginPattern);
  }
  if (cachedNeedsLousaPermission && cachedLousaOriginPattern) {
    missingOrigins.push(cachedLousaOriginPattern);
  }
  if (missingOrigins.length === 0) {
    return null;
  }
  // Called synchronously before any await so user gesture stays intact
  return chrome.permissions.request({ origins: missingOrigins });
}

async function ensureRequiredHostPermissions() {
  const pendingReq = requestMissingPermissionsSync();
  if (!pendingReq) {
    return true;
  }
  const granted = await pendingReq;
  if (granted) {
    cachedNeedsTabPermission = false;
    cachedNeedsLousaPermission = false;
  }
  return granted;
}

chrome.runtime.onMessage.addListener((message) => {
  if (
    actionInFlight &&
    message &&
    message.type === "LOUSA_STAGE_UPDATE" &&
    typeof message.message === "string"
  ) {
    showStatus(message.message, false);
  }
});

for (const radio of countRadios) {
  radio.addEventListener("change", async () => {
    if (!radio.checked) return;
    const parsed = Number(radio.value);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 10) {
      selectedTargetCount = parsed;
      await chrome.storage.local.set({
        [STORAGE_TARGET_COUNT_KEY]: selectedTargetCount,
      });
    }
  });
}

async function initPopup() {
  const stored = await chrome.storage.local.get({
    [STORAGE_ORIGIN_KEY]: DEFAULT_LOUSA_ORIGIN,
    [STORAGE_TARGET_COUNT_KEY]: DEFAULT_TARGET_COUNT,
  });
  const lousaOrigin = stored[STORAGE_ORIGIN_KEY] || DEFAULT_LOUSA_ORIGIN;
  if (originInput) {
    originInput.value = lousaOrigin;
  }

  const storedQty = Number(stored[STORAGE_TARGET_COUNT_KEY]);
  if (Number.isFinite(storedQty) && storedQty >= 1 && storedQty <= 10) {
    selectedTargetCount = storedQty;
    for (const radio of countRadios) {
      radio.checked = Number(radio.value) === selectedTargetCount;
    }
  }

  const lousaCheck = await computeMissingPermission(lousaOrigin);
  cachedLousaOriginPattern = lousaCheck.pattern;
  cachedNeedsLousaPermission = lousaCheck.missing;

  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  const tabUrl = activeTab?.url || "";
  const detected = classifyUrlPlatform(tabUrl);
  cachedPlatform = detected.id;
  cachedIsRestricted = detected.restricted;

  if (platformBadge) {
    platformBadge.textContent = detected.label;
  }

  if (detected.id === "canva" && visionPanel) {
    visionPanel.classList.add("highlight");
  }

  if (detected.restricted) {
    setAllActionButtonsDisabled(true);
    showStatus(
      "Abra um slide (Google Slides, Canva, PowerPoint, PDF ou página web) e clique aqui novamente.",
      true,
    );
    return;
  }

  const tabCheck = await computeMissingPermission(tabUrl);
  cachedTabOriginPattern = tabCheck.pattern;
  cachedNeedsTabPermission = tabCheck.missing;
  setAllActionButtonsDisabled(false);
}

async function runLaunchFromPopup() {
  if (cachedIsRestricted || actionInFlight) return;
  const permGranted = await ensureRequiredHostPermissions();
  if (!permGranted) {
    showStatus(
      "Permissão negada para ler esta aba. Aceite o acesso ao site para extrair os slides.",
      true,
    );
    return;
  }

  actionInFlight = true;
  lastFailedAction = null;
  setAllActionButtonsDisabled(true);
  showStatus("Lendo slides...", false);
  try {
    const result = await chrome.runtime.sendMessage({
      type: "LOUSA_LAUNCH_FROM_POPUP",
      targetCount: selectedTargetCount,
    });
    if (!result || !result.ok) {
      if (result?.needsVision && visionPanel) {
        visionPanel.classList.add("highlight");
      }
      lastFailedAction = runLaunchFromPopup;
      showStatus(
        result?.error || "Não foi possível extrair os slides desta aba.",
        true,
        { allowRetry: true },
      );
      return;
    }
    showStatus("Abrindo Lobby...", false);
    window.close();
  } catch {
    lastFailedAction = runLaunchFromPopup;
    showStatus("Erro ao comunicar com a extensão.", true, { allowRetry: true });
  } finally {
    actionInFlight = false;
    setAllActionButtonsDisabled(false);
  }
}

async function runVisionCaptureAndLaunch() {
  if (cachedIsRestricted || actionInFlight) return;
  const permGranted = await ensureRequiredHostPermissions();
  if (!permGranted) {
    showStatus("Permissão necessária para capturar esta aba.", true);
    return;
  }

  actionInFlight = true;
  lastFailedAction = null;
  setAllActionButtonsDisabled(true);
  showStatus("Lendo slides...", false);
  try {
    const result = await chrome.runtime.sendMessage({
      type: "LOUSA_VISION_CAPTURE_AND_LAUNCH",
      targetCount: selectedTargetCount,
    });
    if (!result || !result.ok) {
      lastFailedAction = runVisionCaptureAndLaunch;
      showStatus(
        result?.error || "Falha ao processar a captura do slide.",
        true,
        { allowRetry: true },
      );
      return;
    }
    showStatus("Abrindo Lobby...", false);
    window.close();
  } catch {
    lastFailedAction = runVisionCaptureAndLaunch;
    showStatus("Erro ao capturar slide.", true, { allowRetry: true });
  } finally {
    actionInFlight = false;
    setAllActionButtonsDisabled(false);
  }
}

async function runOpenVisionHud() {
  if (cachedIsRestricted || actionInFlight) return;
  const permGranted = await ensureRequiredHostPermissions();
  if (!permGranted) {
    showStatus("Permissão necessária para ativar o capturador na aba.", true);
    return;
  }

  if (cachedPlatform === "pdf") {
    showStatus(
      "Dica: no visualizador de PDF use 'Extrair Slides' ou 'Capturar Slide Atual'.",
      false,
    );
  }

  actionInFlight = true;
  lastFailedAction = null;
  setAllActionButtonsDisabled(true);
  try {
    const result = await chrome.runtime.sendMessage({
      type: "LOUSA_OPEN_VISION_HUD",
    });
    if (!result || !result.ok) {
      lastFailedAction = runOpenVisionHud;
      showStatus(
        result?.error || "Não foi possível abrir o capturador nesta aba.",
        true,
        { allowRetry: true },
      );
      return;
    }
    window.close();
  } catch {
    lastFailedAction = runOpenVisionHud;
    showStatus("Erro ao ativar o capturador multi-slide.", true, {
      allowRetry: true,
    });
  } finally {
    actionInFlight = false;
    setAllActionButtonsDisabled(false);
  }
}

if (settingsForm && originInput) {
  settingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const cleaned = originInput.value.trim().replace(/\/+$/, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        showStatus("Use um endereço iniciado por http:// ou https://.", true);
        return;
      }
      const permPromise = chrome.permissions.request({
        origins: [`${parsed.origin}/*`],
      });
      await chrome.storage.local.set({
        [STORAGE_ORIGIN_KEY]: parsed.origin,
      });
      await permPromise.catch(() => false);
      cachedLousaOriginPattern = `${parsed.origin}/*`;
      cachedNeedsLousaPermission = false;
      originInput.value = parsed.origin;
      showStatus(`Endereço salvo: ${parsed.origin}`, false);
    } catch {
      showStatus("Endereço inválido. Exemplo: http://localhost:3000", true);
    }
  });
}

if (launchBtn) {
  launchBtn.addEventListener("click", () => void runLaunchFromPopup());
}

if (visionOneBtn) {
  visionOneBtn.addEventListener("click", () => void runVisionCaptureAndLaunch());
}

if (visionHudBtn) {
  visionHudBtn.addEventListener("click", () => void runOpenVisionHud());
}

if (retryBtn) {
  retryBtn.addEventListener("click", () => {
    if (typeof lastFailedAction === "function") {
      void lastFailedAction();
    }
  });
}

void initPopup();
