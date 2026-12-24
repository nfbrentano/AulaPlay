import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROBE_INTERVAL_MS,
  PROBE_TIMEOUT_MS,
  watchConnection,
} from "@/lib/connection-status";
import {
  AnswerRejectedError,
  submitLiveRoomAnswer,
} from "@/lib/live-room-firestore";
import { sanitizePinInput } from "@/lib/pin";
import { keepScreenAwake } from "@/lib/screen-wake-lock";

const firestore = vi.hoisted(() => ({
  setDoc: vi.fn(),
  getDoc: vi.fn(),
}));

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  doc: vi.fn(() => ({})),
  serverTimestamp: vi.fn(() => "now"),
  setDoc: firestore.setDoc,
  getDoc: firestore.getDoc,
}));

vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
  getFirebaseAuth: () => ({}),
}));

function fakeDocument() {
  const listeners = new Map<string, Set<() => void>>();
  const doc = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
    emit: (type: string) => listeners.get(type)?.forEach((fn) => fn()),
  };
  return doc;
}

function fakeWakeLock() {
  const sentinels: Array<{ released: boolean; release: () => Promise<void> }> =
    [];
  return {
    sentinels,
    request: vi.fn(async () => {
      const sentinel = {
        released: false,
        release: async () => {
          sentinel.released = true;
        },
      };
      sentinels.push(sentinel);
      return sentinel;
    }),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Celular do aluno: tela acesa", () => {
  it("CA01/CA02: pede o bloqueio, pede de novo ao voltar para a aba e solta ao sair", async () => {
    const doc = fakeDocument();
    const wakeLock = fakeWakeLock();
    const stop = keepScreenAwake({
      wakeLock,
      document: doc as unknown as Document,
    });
    await flush();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    // The browser releases the lock when the tab is hidden.
    doc.visibilityState = "hidden";
    await wakeLock.sentinels[0]!.release();
    doc.emit("visibilitychange");
    await flush();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    doc.visibilityState = "visible";
    doc.emit("visibilitychange");
    await flush();
    expect(wakeLock.request).toHaveBeenCalledTimes(2);

    stop();
    await flush();
    expect(wakeLock.sentinels[1]!.released).toBe(true);
  });

  it("CA06: sem suporte ou com pedido recusado, não lança erro", async () => {
    const doc = fakeDocument() as unknown as Document;
    expect(() => keepScreenAwake({ document: doc })()).not.toThrow();

    const stop = keepScreenAwake({
      wakeLock: { request: () => Promise.reject(new Error("NotAllowed")) },
      document: doc,
    });
    await flush();
    expect(stop).not.toThrow();
  });
});

describe("Celular do aluno: aviso de conexão", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(fetchImpl: (url: string, init: RequestInit) => Promise<unknown>) {
    const state = { online: true, visible: true, lost: [] as boolean[] };
    const win = fakeDocument();
    const fetch = vi.fn(fetchImpl);
    const stop = watchConnection(
      {
        isOnline: () => state.online,
        isVisible: () => state.visible,
        fetch,
        window: win as unknown as Window,
        document: fakeDocument() as unknown as Document,
      },
      (lost) => state.lost.push(lost),
    );
    return { state, win, fetch, stop };
  }

  it("CA03: avisa na hora quando o aparelho perde a rede e limpa quando volta", async () => {
    const { state, win, stop } = setup(async () => ({}));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.lost.at(-1)).toBe(false);

    state.online = false;
    win.emit("offline");
    await vi.advanceTimersByTimeAsync(0);
    expect(state.lost.at(-1)).toBe(true);

    state.online = true;
    win.emit("online");
    await vi.advanceTimersByTimeAsync(0);
    expect(state.lost.at(-1)).toBe(false);
    stop();
  });

  it("CA03: Wi-Fi sem internet é detectado pelo pedido periódico sem resposta", async () => {
    let reachable = true;
    const { state, stop } = setup((_url, init) =>
      reachable
        ? Promise.resolve({})
        : new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new Error("aborted")),
            );
          }),
    );
    await vi.advanceTimersByTimeAsync(0);

    reachable = false;
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS + PROBE_TIMEOUT_MS);
    expect(state.lost.at(-1)).toBe(true);

    reachable = true;
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS);
    expect(state.lost.at(-1)).toBe(false);
    stop();
  });

  it("não faz pedidos com a aba escondida nem depois de encerrado", async () => {
    const { state, fetch, stop } = setup(async () => ({}));
    await vi.advanceTimersByTimeAsync(0);
    state.visible = false;
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS * 3);
    expect(fetch).toHaveBeenCalledTimes(1);

    state.visible = true;
    stop();
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS * 3);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("Celular do aluno: envio da resposta", () => {
  const params = {
    pin: "123456",
    playerId: "p1",
    questionId: "q1",
    optionId: "B" as const,
    responseMs: 900,
  };
  const denied = Object.assign(new Error("denied"), {
    code: "permission-denied",
  });

  beforeEach(() => {
    firestore.setDoc.mockReset();
    firestore.getDoc.mockReset();
  });

  it("devolve a alternativa registrada quando o servidor confirma", async () => {
    firestore.setDoc.mockResolvedValue(undefined);
    await expect(submitLiveRoomAnswer(params)).resolves.toBe("B");
  });

  it("CA04: resposta recusada e não gravada não conta como registrada", async () => {
    firestore.setDoc.mockRejectedValue(denied);
    firestore.getDoc.mockResolvedValue({ exists: () => false });
    await expect(submitLiveRoomAnswer(params)).rejects.toBeInstanceOf(
      AnswerRejectedError,
    );
  });

  it("segunda resposta mantém a alternativa que já estava gravada", async () => {
    firestore.setDoc.mockRejectedValue(denied);
    firestore.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ optionId: "C" }),
    });
    await expect(submitLiveRoomAnswer(params)).resolves.toBe("C");
  });

  it("falha de rede é repassada para permitir nova tentativa", async () => {
    firestore.setDoc.mockRejectedValue(new Error("unavailable"));
    await expect(submitLiveRoomAnswer(params)).rejects.toThrow("unavailable");
  });
});

describe("Celular do aluno: PIN", () => {
  it("CA05: aceita só dígitos, no máximo 6", () => {
    expect(sanitizePinInput("12ab")).toBe("12");
    expect(sanitizePinInput(" 123 456 ")).toBe("123456");
    expect(sanitizePinInput("123-4567")).toBe("123456");
  });
});
