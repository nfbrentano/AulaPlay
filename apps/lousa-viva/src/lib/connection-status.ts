"use client";

import { useEffect, useState } from "react";

export const PROBE_INTERVAL_MS = 10_000;
export const PROBE_TIMEOUT_MS = 4_000;
const PROBE_URL = "/manifest.webmanifest";

export interface ConnectionEnvironment {
  isOnline: () => boolean;
  isVisible: () => boolean;
  fetch: (url: string, init: RequestInit) => Promise<unknown>;
  window: Pick<Window, "addEventListener" | "removeEventListener">;
  document: Pick<Document, "addEventListener" | "removeEventListener">;
}

/**
 * Reports whether the device can reach the site, until the returned function is
 * called. The browser events catch a dropped network at once; the periodic HEAD
 * request catches Wi-Fi that is connected but has no internet, which neither
 * those events nor Firestore report.
 */
export function watchConnection(
  env: ConnectionEnvironment,
  onChange: (lost: boolean) => void,
): () => void {
  let stopped = false;
  let latest = 0;

  async function probe() {
    if (stopped || !env.isVisible()) return;
    const id = ++latest;
    let reached = false;
    if (env.isOnline()) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      try {
        // Any response, even an error status, means the server was reached.
        await env.fetch(PROBE_URL, {
          method: "HEAD",
          cache: "no-store",
          signal: controller.signal,
        });
        reached = true;
      } catch {
        reached = false;
      } finally {
        clearTimeout(timeout);
      }
    }
    // A slower, older probe must not override a newer result.
    if (!stopped && id === latest) onChange(!reached);
  }

  const check = () => void probe();
  env.window.addEventListener("online", check);
  env.window.addEventListener("offline", check);
  env.document.addEventListener("visibilitychange", check);
  const interval = setInterval(check, PROBE_INTERVAL_MS);
  check();

  return () => {
    stopped = true;
    clearInterval(interval);
    env.window.removeEventListener("online", check);
    env.window.removeEventListener("offline", check);
    env.document.removeEventListener("visibilitychange", check);
  };
}

export function useConnectionLost(active: boolean): boolean {
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (!active) {
      setLost(false);
      return;
    }
    return watchConnection(
      {
        isOnline: () => navigator.onLine !== false,
        isVisible: () => document.visibilityState === "visible",
        fetch: (url, init) => fetch(url, init),
        window,
        document,
      },
      setLost,
    );
  }, [active]);

  return lost;
}

export const RESTORED_NOTICE_MS = 3_000;

/** "lost" while there is no connection, then "restored" for a few seconds. */
export function useConnectionNotice(lost: boolean): "lost" | "restored" | null {
  const [wasLost, setWasLost] = useState(false);

  useEffect(() => {
    if (lost) {
      setWasLost(true);
      return;
    }
    if (!wasLost) return;
    const timer = setTimeout(() => setWasLost(false), RESTORED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [lost, wasLost]);

  if (lost) return "lost";
  return wasLost ? "restored" : null;
}
