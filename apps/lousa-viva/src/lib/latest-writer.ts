export interface LatestWriterOptions {
  /** Minimum interval in milliseconds between consecutive writes for the same key. */
  minIntervalMs?: number;
}

/**
 * Saves values by key with one write in flight per key. Values that arrive in the
 * meantime replace each other, so only the latest is saved next. When `minIntervalMs`
 * is set, the first write for a key runs immediately and subsequent writes wait until
 * at least `minIntervalMs` has elapsed since the previous write started, coalescing
 * bursts into a single write of the latest state. The returned promise settles when
 * nothing is left to save for the key, and never rejects; a failed value can be sent again.
 */
export function createLatestWriter<T>(
  save: (key: string, value: T) => Promise<void>,
  options: LatestWriterOptions = {},
): (key: string, value: T) => Promise<void> {
  const minIntervalMs = Math.max(0, options.minIntervalMs ?? 0);

  interface Entry {
    signature: string | null;
    next: { value: T } | null;
    running: Promise<void> | null;
    lastWriteAtMs: number | null;
  }
  const entries = new Map<string, Entry>();

  async function drain(key: string, entry: Entry): Promise<void> {
    while (entry.next) {
      if (minIntervalMs > 0 && entry.lastWriteAtMs !== null) {
        const waitMs = entry.lastWriteAtMs + minIntervalMs - Date.now();
        if (waitMs > 0) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, waitMs);
          });
          if (!entry.next) break;
        }
      }
      const { value } = entry.next;
      entry.next = null;
      entry.lastWriteAtMs = Date.now();
      try {
        await save(key, value);
      } catch {
        if (!entry.next) {
          entry.signature = null;
          entry.lastWriteAtMs = null;
        }
      }
    }
    entry.running = null;
  }

  return (key, value) => {
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        signature: null,
        next: null,
        running: null,
        lastWriteAtMs: null,
      };
      entries.set(key, entry);
    }
    const signature = JSON.stringify(value);
    if (entry.signature !== signature) {
      entry.signature = signature;
      entry.next = { value };
      entry.running ??= drain(key, entry);
    }
    return entry.running ?? Promise.resolve();
  };
}
