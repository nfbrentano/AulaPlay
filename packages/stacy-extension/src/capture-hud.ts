declare const chrome: {
  runtime: {
    sendMessage: (message: unknown) => Promise<{
      ok?: boolean;
      count?: number;
      max?: number;
      removed?: boolean;
      lastPreview?: string | null;
      targetCount?: number;
      retryable?: boolean;
      preservedCount?: number;
      error?: string;
    }>;
    onMessage?: {
      addListener: (
        listener: (message: {
          type?: string;
          stage?: string;
          message?: string;
        }) => void,
      ) => void;
      removeListener: (
        listener: (message: {
          type?: string;
          stage?: string;
          message?: string;
        }) => void,
      ) => void;
    };
  };
};

const HUD_HOST_ID = "lousa-viva-vision-hud-root";
export {};
const MAX_VISION_SLIDES = 15;
const TARGET_COUNT_OPTIONS = [4, 6, 10] as const;

function waitNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function mountVisionCaptureHud(): void {
  const existing = document.getElementById(HUD_HOST_ID);
  if (existing) {
    existing.style.display = "block";
    return;
  }

  const host = document.createElement("div");
  host.id = HUD_HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483647;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .hud {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border-radius: 14px;
      background: rgba(15, 23, 42, 0.96);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.35);
      box-shadow: 0 14px 30px rgba(15, 23, 42, 0.45);
      min-width: 280px;
      max-width: 340px;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
    }
    .title {
      color: #e2e8f0;
    }
    .hint {
      font-size: 11px;
      color: #cbd5e1;
      line-height: 1.35;
    }
    .preview-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px;
      border-radius: 10px;
      background: rgba(30, 41, 59, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.28);
    }
    .preview-card[hidden] {
      display: none;
    }
    .preview-thumb {
      width: 64px;
      height: 38px;
      object-fit: cover;
      border-radius: 6px;
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.35);
      flex-shrink: 0;
    }
    .preview-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }
    .preview-label {
      font-size: 11px;
      font-weight: 700;
      color: #f1f5f9;
    }
    .preview-sub {
      font-size: 10px;
      color: #94a3b8;
    }
    .count-fieldset {
      margin: 0;
      padding: 6px 8px;
      border-radius: 9px;
      border: 1px solid rgba(148, 163, 184, 0.28);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .count-legend {
      font-size: 11px;
      font-weight: 700;
      color: #cbd5e1;
      padding: 0 4px;
    }
    .count-options {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .count-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: #1e293b;
      border: 1px solid #475569;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .count-pill input {
      margin: 0;
      accent-color: #818cf8;
      cursor: pointer;
    }
    .count-pill:has(input:checked) {
      background: #4338ca;
      border-color: #a5b4fc;
    }
    .row {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    button {
      border: 0;
      border-radius: 9px;
      padding: 8px 11px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    button:focus-visible,
    input:focus-visible {
      outline: 2px solid #93c5fd;
      outline-offset: 2px;
    }
    button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn-cap {
      flex: 1;
      background: #4f46e5;
      color: #ffffff;
    }
    .btn-cap:hover:not(:disabled) {
      background: #4338ca;
    }
    .btn-go {
      flex: 1;
      background: #059669;
      color: #ffffff;
    }
    .btn-go:hover:not(:disabled) {
      background: #047857;
    }
    .btn-undo {
      flex: 1;
      background: #475569;
      color: #f8fafc;
    }
    .btn-undo:hover:not(:disabled) {
      background: #64748b;
    }
    .btn-clear {
      background: #334155;
      color: #f8fafc;
      padding: 8px 10px;
    }
    .btn-clear:hover:not(:disabled) {
      background: #475569;
    }
    .btn-retry {
      width: 100%;
      background: #d97706;
      color: #ffffff;
      padding: 7px 10px;
    }
    .btn-retry:hover:not(:disabled) {
      background: #b45309;
    }
    .btn-retry[hidden] {
      display: none;
    }
    .btn-close {
      background: transparent;
      color: #94a3b8;
      padding: 2px 6px;
      font-size: 14px;
    }
    .status {
      font-size: 11px;
      font-weight: 600;
      color: #a7f3d0;
      line-height: 1.35;
    }
    .status-err {
      color: #fca5a5;
    }
  `;

  const container = document.createElement("div");
  container.className = "hud";
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", "Capturador Multi-Slide AulaPlay");

  const top = document.createElement("div");
  top.className = "top";
  const titleEl = document.createElement("span");
  titleEl.className = "title";
  titleEl.textContent = "AulaPlay · Captura Multi-Slide";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn-close";
  closeBtn.setAttribute("aria-label", "Fechar capturador");
  closeBtn.textContent = "✕";
  top.appendChild(titleEl);
  top.appendChild(closeBtn);

  const hint = document.createElement("div");
  hint.className = "hint";
  hint.textContent =
    "Avance os slides normalmente e clique em Capturar (ou use Alt+Shift+L).";

  const previewCard = document.createElement("div");
  previewCard.className = "preview-card";
  previewCard.hidden = true;
  const previewImg = document.createElement("img");
  previewImg.className = "preview-thumb";
  previewImg.alt = "Prévia do último slide capturado";
  const previewMeta = document.createElement("div");
  previewMeta.className = "preview-meta";
  const previewLabel = document.createElement("span");
  previewLabel.className = "preview-label";
  previewLabel.textContent = `Última captura: Slide 0/${MAX_VISION_SLIDES}`;
  const previewSub = document.createElement("span");
  previewSub.className = "preview-sub";
  previewSub.textContent = "Clique em Desfazer última se capturou o slide errado.";
  previewMeta.appendChild(previewLabel);
  previewMeta.appendChild(previewSub);
  previewCard.appendChild(previewImg);
  previewCard.appendChild(previewMeta);

  const countFieldset = document.createElement("fieldset");
  countFieldset.className = "count-fieldset";
  const countLegend = document.createElement("legend");
  countLegend.className = "count-legend";
  countLegend.textContent = "Questões (IA)";
  countFieldset.appendChild(countLegend);
  const countOptionsWrap = document.createElement("div");
  countOptionsWrap.className = "count-options";

  let selectedTargetCount = 6;
  const radioInputs: HTMLInputElement[] = [];
  for (const qty of TARGET_COUNT_OPTIONS) {
    const label = document.createElement("label");
    label.className = "count-pill";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "lousa-hud-target-count";
    radio.value = String(qty);
    radio.checked = qty === selectedTargetCount;
    radio.addEventListener("change", () => {
      if (radio.checked) {
        selectedTargetCount = qty;
      }
    });
    radioInputs.push(radio);
    const text = document.createElement("span");
    text.textContent = `${qty}`;
    label.appendChild(radio);
    label.appendChild(text);
    countOptionsWrap.appendChild(label);
  }
  countFieldset.appendChild(countOptionsWrap);

  const primaryRow = document.createElement("div");
  primaryRow.className = "row";

  const captureBtn = document.createElement("button");
  captureBtn.type = "button";
  captureBtn.className = "btn-cap";
  captureBtn.textContent = `📸 Capturar (0/${MAX_VISION_SLIDES})`;

  const submitBtn = document.createElement("button");
  submitBtn.type = "button";
  submitBtn.className = "btn-go";
  submitBtn.textContent = "🎮 Criar Jogo";
  submitBtn.disabled = true;

  const secondaryRow = document.createElement("div");
  secondaryRow.className = "row";

  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.className = "btn-undo";
  undoBtn.textContent = "↩ Desfazer última";
  undoBtn.disabled = true;

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn-clear";
  clearBtn.textContent = "Limpar";
  clearBtn.disabled = true;

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "btn-retry";
  retryBtn.textContent = "🔄 Tentar novamente";
  retryBtn.hidden = true;

  const statusEl = document.createElement("div");
  statusEl.className = "status";
  statusEl.setAttribute("role", "status");
  statusEl.setAttribute("aria-live", "polite");
  statusEl.textContent = "Pronto para capturar slides.";

  let busy = false;
  let capturedCount = 0;
  let lastCaptureAtMs = 0;
  const CAPTURE_COOLDOWN_MS = 650;

  const syncButtonStates = () => {
    captureBtn.disabled = busy || capturedCount >= MAX_VISION_SLIDES;
    submitBtn.disabled = busy || capturedCount === 0;
    undoBtn.disabled = busy || capturedCount === 0;
    clearBtn.disabled = busy || capturedCount === 0;
    retryBtn.disabled = busy || capturedCount === 0;
  };

  const updateCounts = (count: number, lastPreview?: string | null) => {
    capturedCount = count;
    captureBtn.textContent = `📸 Capturar (${count}/${MAX_VISION_SLIDES})`;
    if (count > 0) {
      previewCard.hidden = false;
      previewLabel.textContent = `Última captura: Slide ${count}/${MAX_VISION_SLIDES}`;
      if (lastPreview) {
        previewImg.src = lastPreview;
        previewImg.alt = `Prévia do último slide capturado (Slide ${count} de ${MAX_VISION_SLIDES})`;
        previewImg.hidden = false;
      } else if (lastPreview === null) {
        previewImg.removeAttribute("src");
        previewImg.hidden = true;
      }
    } else {
      previewCard.hidden = true;
      previewImg.removeAttribute("src");
      retryBtn.hidden = true;
    }
    syncButtonStates();
  };

  const setStatus = (msg: string, isErr = false) => {
    statusEl.className = isErr ? "status status-err" : "status";
    statusEl.textContent = msg;
  };

  const onRuntimeStageMessage = (message: {
    type?: string;
    stage?: string;
    message?: string;
  }) => {
    if (message?.type === "LOUSA_STAGE_UPDATE" && message.message && busy) {
      setStatus(message.message, false);
    }
  };

  if (chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener(onRuntimeStageMessage);
  }

  const handleCapture = async () => {
    if (busy) return;
    const now = Date.now();
    if (now - lastCaptureAtMs < CAPTURE_COOLDOWN_MS) {
      setStatus("Aguarde um instante antes da próxima captura.");
      return;
    }
    if (capturedCount >= MAX_VISION_SLIDES) {
      setStatus(
        `Limite de ${MAX_VISION_SLIDES} slides atingido. Clique em Criar Jogo.`,
        true,
      );
      return;
    }
    lastCaptureAtMs = now;
    busy = true;
    retryBtn.hidden = true;
    syncButtonStates();
    setStatus("Capturando slide limpo...");

    try {
      // Hide HUD cleanly before screenshot so it never appears on the captured slide
      host.style.display = "none";
      await waitNextFrame();
      await waitNextFrame();

      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_CAPTURE_CURRENT",
      });
      if (!res?.ok) {
        setStatus(
          res?.error || "Não foi possível capturar a tela atual.",
          true,
        );
        return;
      }
      const nextCount =
        typeof res.count === "number" ? res.count : capturedCount + 1;
      updateCounts(nextCount, res.lastPreview);
      setStatus(`Slide ${nextCount}/${MAX_VISION_SLIDES} salvo na fila!`);
    } catch {
      setStatus("Erro de comunicação com a extensão.", true);
    } finally {
      host.style.display = "block";
      busy = false;
      syncButtonStates();
    }
  };

  const handleUndoLast = async () => {
    if (busy || capturedCount === 0) return;
    busy = true;
    retryBtn.hidden = true;
    syncButtonStates();
    setStatus("Removendo última captura...");
    try {
      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_POP_LAST",
      });
      if (!res?.ok) {
        setStatus(
          res?.error || "Não foi possível desfazer a última captura.",
          true,
        );
        return;
      }
      const nextCount =
        typeof res.count === "number" ? res.count : Math.max(0, capturedCount - 1);
      updateCounts(nextCount, res.lastPreview ?? null);
      setStatus(
        nextCount > 0
          ? `Última captura removida. Fila atual: ${nextCount}/${MAX_VISION_SLIDES}.`
          : "Última captura removida. A fila está vazia.",
      );
    } catch {
      setStatus("Erro ao desfazer a última captura.", true);
    } finally {
      busy = false;
      syncButtonStates();
    }
  };

  const handleSubmit = async () => {
    if (busy || capturedCount === 0) return;
    busy = true;
    retryBtn.hidden = true;
    syncButtonStates();
    setStatus("Lendo slides...");

    try {
      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_SUBMIT_QUEUE",
        title: document.title,
        returnUrl: window.location.href,
        targetCount: selectedTargetCount,
      });
      if (!res?.ok) {
        retryBtn.hidden = capturedCount === 0;
        setStatus(
          res?.error ||
            "Falha ao gerar jogo pelas capturas. A fila foi mantida para tentar novamente.",
          true,
        );
        return;
      }
      updateCounts(0, null);
      setStatus("Abrindo Lobby em nova aba!");
    } catch {
      retryBtn.hidden = capturedCount === 0;
      setStatus(
        "Erro ao enviar imagens para o AulaPlay. A fila foi preservada — tente novamente.",
        true,
      );
    } finally {
      busy = false;
      syncButtonStates();
    }
  };

  const handleClear = async () => {
    if (busy) return;
    retryBtn.hidden = true;
    await chrome.runtime.sendMessage({ type: "LOUSA_VISION_CLEAR_QUEUE" });
    updateCounts(0, null);
    setStatus("Fila limpa.");
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.altKey && event.shiftKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      void handleCapture();
    }
  };

  const handleClose = () => {
    window.removeEventListener("keydown", onKeyDown);
    if (chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.removeListener(onRuntimeStageMessage);
    }
    host.remove();
  };

  captureBtn.addEventListener("click", () => void handleCapture());
  submitBtn.addEventListener("click", () => void handleSubmit());
  undoBtn.addEventListener("click", () => void handleUndoLast());
  clearBtn.addEventListener("click", () => void handleClear());
  retryBtn.addEventListener("click", () => void handleSubmit());
  closeBtn.addEventListener("click", handleClose);

  window.addEventListener("keydown", onKeyDown);

  primaryRow.appendChild(captureBtn);
  primaryRow.appendChild(submitBtn);
  secondaryRow.appendChild(undoBtn);
  secondaryRow.appendChild(clearBtn);

  container.appendChild(top);
  container.appendChild(hint);
  container.appendChild(previewCard);
  container.appendChild(countFieldset);
  container.appendChild(primaryRow);
  container.appendChild(secondaryRow);
  container.appendChild(retryBtn);
  container.appendChild(statusEl);
  shadow.appendChild(style);
  shadow.appendChild(container);
  document.documentElement.appendChild(host);

  void (async () => {
    try {
      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_GET_COUNT",
      });
      if (typeof res?.targetCount === "number") {
        selectedTargetCount = res.targetCount;
        for (const r of radioInputs) {
          r.checked = Number(r.value) === selectedTargetCount;
        }
      }
      if (typeof res?.count === "number") {
        updateCounts(res.count, res.lastPreview ?? null);
      }
    } catch {
      // Ignore initial count sync failures
    }
  })();
}

mountVisionCaptureHud();
