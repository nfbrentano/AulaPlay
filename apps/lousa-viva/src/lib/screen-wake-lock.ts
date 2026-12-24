"use client";

import { useEffect } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

export interface WakeLockEnvironment {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
  document: Pick<
    Document,
    "visibilityState" | "addEventListener" | "removeEventListener"
  >;
}

/**
 * Keeps the screen on until the returned function is called. The browser drops
 * the lock when the tab is hidden, so it is requested again on return (and on
 * touch, for browsers that only grant it after a gesture). Unsupported or
 * refused requests are ignored.
 */
export function keepScreenAwake(env: WakeLockEnvironment): () => void {
  const { wakeLock, document: doc } = env;
  if (!wakeLock) return () => {};

  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;
  let stopped = false;

  async function acquire() {
    if (stopped || requesting || doc.visibilityState !== "visible") return;
    if (sentinel && !sentinel.released) return;
    requesting = true;
    try {
      const next = await wakeLock!.request("screen");
      if (stopped) await next.release();
      else sentinel = next;
    } catch {
      // Low battery or refused: the game keeps working without it.
    } finally {
      requesting = false;
    }
  }

  const onWake = () => void acquire();
  doc.addEventListener("visibilitychange", onWake);
  doc.addEventListener("pointerdown", onWake);
  onWake();

  return () => {
    stopped = true;
    doc.removeEventListener("visibilitychange", onWake);
    doc.removeEventListener("pointerdown", onWake);
    void sentinel?.release().catch(() => {});
  };
}

export function useScreenWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return keepScreenAwake({
      wakeLock: (navigator as unknown as WakeLockEnvironment).wakeLock,
      document,
    });
  }, [active]);
}
