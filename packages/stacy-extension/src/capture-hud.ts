declare const chrome: {
  runtime: {
    sendMessage: (message: unknown) => Promise<{
      ok?: boolean;
      count?: number;
      max?: number;
      error?: string;
    }>;
  };
};

const HUD_HOST_ID = "lousa-viva-vision-hud-root";
export {};
const MAX_VISION_SLIDES = 15;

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
      background: rgba(15, 23, 42, 0.94);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.35);
      box-shadow: 0 14px 30px rgba(15, 23, 42, 0.45);
      min-width: 260px;
      max-width: 320px;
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
    button:disabled {
      opacity: 0.6;
      cursor: wait;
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
    .btn-clear {
      background: #334155;
      color: #f8fafc;
      padding: 8px 9px;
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
    }
    .status-err {
      color: #fca5a5;
    }
  `;

  const container = document.createElement("div");
  container.className = "hud";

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

  const row = document.createElement("div");
  row.className = "row";

  const captureBtn = document.createElement("button");
  captureBtn.type = "button";
  captureBtn.className = "btn-cap";
  captureBtn.textContent = `📸 Capturar (0/${MAX_VISION_SLIDES})`;

  const submitBtn = document.createElement("button");
  submitBtn.type = "button";
  submitBtn.className = "btn-go";
  submitBtn.textContent = "🎮 Criar Jogo";
  submitBtn.disabled = true;

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn-clear";
  clearBtn.textContent = "Limpar";

  const statusEl = document.createElement("div");
  statusEl.className = "status";
  statusEl.textContent = "Pronto para capturar slides.";

  let busy = false;
  let capturedCount = 0;
  let lastCaptureAtMs = 0;
  const CAPTURE_COOLDOWN_MS = 650;

  const updateCounts = (count: number) => {
    capturedCount = count;
    captureBtn.textContent = `📸 Capturar (${count}/${MAX_VISION_SLIDES})`;
    captureBtn.disabled = count >= MAX_VISION_SLIDES;
    submitBtn.disabled = count === 0;
  };

  const setStatus = (msg: string, isErr = false) => {
    statusEl.className = isErr ? "status status-err" : "status";
    statusEl.textContent = msg;
  };

  const handleCapture = async () => {
    if (busy) return;
    const now = Date.now();
    if (now - lastCaptureAtMs < CAPTURE_COOLDOWN_MS) {
      setStatus("Aguarde um instante antes da próxima captura.");
      return;
    }
    if (capturedCount >= MAX_VISION_SLIDES) {
      setStatus(`Limite de ${MAX_VISION_SLIDES} slides atingido. Clique em Criar Jogo.`, true);
      return;
    }
    lastCaptureAtMs = now;
    busy = true;
    captureBtn.disabled = true;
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
        setStatus(res?.error || "Não foi possível capturar a tela atual.", true);
        return;
      }
      const nextCount = typeof res.count === "number" ? res.count : capturedCount + 1;
      updateCounts(nextCount);
      setStatus(`Slide ${nextCount} salvo na fila!`);
    } catch {
      setStatus("Erro de comunicação com a extensão.", true);
    } finally {
      host.style.display = "block";
      busy = false;
      captureBtn.disabled = capturedCount >= MAX_VISION_SLIDES;
    }
  };

  const handleSubmit = async () => {
    if (busy || capturedCount === 0) return;
    busy = true;
    captureBtn.disabled = true;
    submitBtn.disabled = true;
    clearBtn.disabled = true;
    setStatus("Enviando capturas para a IA gerar perguntas...");

    try {
      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_SUBMIT_QUEUE",
        title: document.title,
        returnUrl: window.location.href,
      });
      if (!res?.ok) {
        setStatus(res?.error || "Falha ao gerar jogo pelas capturas.", true);
        return;
      }
      updateCounts(0);
      setStatus("Jogo criado em nova aba!");
    } catch {
      setStatus("Erro ao enviar imagens para o AulaPlay.", true);
    } finally {
      busy = false;
      captureBtn.disabled = capturedCount >= MAX_VISION_SLIDES;
      submitBtn.disabled = capturedCount === 0;
      clearBtn.disabled = false;
    }
  };

  const handleClear = async () => {
    if (busy) return;
    await chrome.runtime.sendMessage({ type: "LOUSA_VISION_CLEAR_QUEUE" });
    updateCounts(0);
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
    host.remove();
  };

  captureBtn.addEventListener("click", () => void handleCapture());
  submitBtn.addEventListener("click", () => void handleSubmit());
  clearBtn.addEventListener("click", () => void handleClear());
  closeBtn.addEventListener("click", handleClose);

  window.addEventListener("keydown", onKeyDown);

  row.appendChild(captureBtn);
  row.appendChild(submitBtn);
  row.appendChild(clearBtn);
  container.appendChild(top);
  container.appendChild(hint);
  container.appendChild(row);
  container.appendChild(statusEl);
  shadow.appendChild(style);
  shadow.appendChild(container);
  document.documentElement.appendChild(host);

  void (async () => {
    try {
      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_VISION_GET_COUNT",
      });
      if (typeof res?.count === "number") {
        updateCounts(res.count);
      }
    } catch {
      // Ignore initial count sync failures
    }
  })();
}

mountVisionCaptureHud();
