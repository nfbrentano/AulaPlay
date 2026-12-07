import {
  buildLessonPayloadFromWindow,
  extractSlidesFromDocument,
} from "../../stacy-connector/src/bookmarklet.js";
import { isEStacyHost } from "./universal-extractor.js";

declare const chrome: {
  runtime: {
    onMessage: {
      addListener: (
        cb: (
          message: { type?: string },
          sender: unknown,
          sendResponse: (res: unknown) => void,
        ) => boolean | void,
      ) => void;
    };
    sendMessage: (message: unknown) => Promise<{ ok?: boolean; error?: string }>;
  };
};

declare global {
  interface Window {
    __lousaVivaContentInjected?: boolean;
  }
}

const HOST_ELEMENT_ID = "lousa-viva-stacy-launcher-root";

function isLikelySlidePage(): boolean {
  if (!isEStacyHost(window.location.hostname)) {
    return false;
  }
  if (/\/(?:slides?|aula|lessons?)\//i.test(window.location.pathname)) {
    return true;
  }
  return extractSlidesFromDocument(document).length >= 2;
}

function mountFloatingLauncherButton(): void {
  const shouldShow = isLikelySlidePage();
  const existing = document.getElementById(HOST_ELEMENT_ID);

  if (!shouldShow) {
    if (existing) {
      existing.remove();
    }
    return;
  }

  if (existing) {
    return;
  }

  const host = document.createElement("div");
  host.id = HOST_ELEMENT_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483646;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .lv-wrap {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }
    .lv-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 11px 18px;
      border-radius: 9999px;
      border: 2px solid #ffffff;
      background: linear-gradient(135deg, #4338ca 0%, #4f46e5 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.01em;
      cursor: pointer;
      box-shadow: 0 10px 25px rgba(49, 46, 129, 0.35);
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .lv-btn:hover {
      transform: translateY(-1px);
      background: linear-gradient(135deg, #3730a3 0%, #4338ca 100%);
    }
    .lv-btn:disabled {
      opacity: 0.75;
      cursor: wait;
    }
    .lv-toast {
      max-width: 300px;
      padding: 8px 12px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.35;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.18);
    }
    .lv-toast-ok {
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #6ee7b7;
    }
    .lv-toast-err {
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fca5a5;
    }
  `;

  const wrapper = document.createElement("div");
  wrapper.className = "lv-wrap";

  const toast = document.createElement("div");
  toast.style.display = "none";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "lv-btn";
  button.textContent = "🎮 Criar Jogo no AulaPlay";

  const showToast = (text: string, isError: boolean) => {
    toast.className = `lv-toast ${isError ? "lv-toast-err" : "lv-toast-ok"}`;
    toast.textContent = text;
    toast.style.display = "block";
    window.setTimeout(() => {
      toast.style.display = "none";
    }, 4500);
  };

  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "⏳ Extraindo slides...";
    try {
      const payload = buildLessonPayloadFromWindow(window);
      if (!payload || payload.slides.length === 0) {
        showToast(
          "Não encontramos texto de slides nesta tela. Verifique se a aula já carregou.",
          true,
        );
        return;
      }

      const res = await chrome.runtime.sendMessage({
        type: "LOUSA_OPEN_PAYLOAD",
        payload,
      });

      if (!res?.ok) {
        showToast(
          res?.error || "Não foi possível abrir o AulaPlay.",
          true,
        );
        return;
      }

      showToast(
        `${payload.slides.length} slide(s) enviados! Jogo aberto em nova aba.`,
        false,
      );
    } catch {
      showToast(
        "Erro ao comunicar com a extensão. Recarregue esta aba e tente novamente.",
        true,
      );
    } finally {
      button.disabled = false;
      button.textContent = "🎮 Criar Jogo no AulaPlay";
    }
  });

  wrapper.appendChild(toast);
  wrapper.appendChild(button);
  shadow.appendChild(style);
  shadow.appendChild(wrapper);
  document.documentElement.appendChild(host);
}

if (!window.__lousaVivaContentInjected) {
  window.__lousaVivaContentInjected = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "LOUSA_EXTRACT_NOW") {
      try {
        const payload = buildLessonPayloadFromWindow(window);
        if (!payload || payload.slides.length === 0) {
          sendResponse({
            ok: false,
            error: "Nenhum slide visível foi encontrado nesta página.",
          });
        } else {
          sendResponse({ ok: true, payload });
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Falha ao extrair slides da página.",
        });
      }
      return false;
    }
    return false;
  });

  let rafScheduled = false;
  const scheduleCheck = () => {
    if (rafScheduled) return;
    rafScheduled = true;
    window.requestAnimationFrame(() => {
      rafScheduled = false;
      mountFloatingLauncherButton();
    });
  };

  scheduleCheck();

  const observer = new MutationObserver(() => {
    scheduleCheck();
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }
}
