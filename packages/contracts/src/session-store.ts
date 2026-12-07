import Redis from "ioredis";

export const DEFAULT_SESSION_TTL_SECONDS = 86_400; // 24 hours
export const MAX_SESSION_TTL_SECONDS = 604_800; // 7 days (supports AI cache)

export interface SessionStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<void>;
  increment(key: string, ttlSeconds: number): Promise<number>;
}

export interface RedisLikeClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: "EX", time: number): Promise<unknown>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

function normalizeTtl(ttlSeconds: number | undefined, defaultTtl: number): number {
  const effective = ttlSeconds ?? defaultTtl;
  if (!Number.isFinite(effective) || effective <= 0) {
    throw new Error(`Invalid TTL seconds: ${String(effective)}`);
  }
  return Math.min(Math.ceil(effective), MAX_SESSION_TTL_SECONDS);
}

interface MemoryEntry {
  serialized: string;
  expiresAtMs: number;
}

export interface InMemorySessionStoreOptions {
  defaultTtlSeconds?: number;
  sweepIntervalMs?: number;
  now?: () => number;
}

export class InMemorySessionStore implements SessionStore {
  private readonly entries = new Map<string, MemoryEntry>();
  private readonly defaultTtlSeconds: number;
  private readonly now: () => number;
  private readonly sweepTimer: ReturnType<typeof setInterval> | null;

  constructor(options: InMemorySessionStoreOptions = {}) {
    this.defaultTtlSeconds = normalizeTtl(
      options.defaultTtlSeconds,
      DEFAULT_SESSION_TTL_SECONDS,
    );
    this.now = options.now ?? (() => Date.now());

    const sweepIntervalMs = options.sweepIntervalMs ?? 60_000;
    if (sweepIntervalMs > 0) {
      this.sweepTimer = setInterval(() => this.sweepExpired(), sweepIntervalMs);
      this.sweepTimer.unref();
    } else {
      this.sweepTimer = null;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.entries.get(key);
    if (!entry) {
      return null;
    }
    if (this.now() >= entry.expiresAtMs) {
      this.entries.delete(key);
      return null;
    }
    return JSON.parse(entry.serialized) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const ttl = normalizeTtl(ttlSeconds, this.defaultTtlSeconds);
    this.entries.set(key, {
      serialized: JSON.stringify(value),
      expiresAtMs: this.now() + ttl * 1000,
    });
  }

  async delete(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async increment(key: string, ttlSeconds: number): Promise<number> {
    const ttl = normalizeTtl(ttlSeconds, this.defaultTtlSeconds);
    const current = this.entries.get(key);
    const currentTime = this.now();

    if (!current || currentTime >= current.expiresAtMs) {
      this.entries.set(key, {
        serialized: JSON.stringify(1),
        expiresAtMs: currentTime + ttl * 1000,
      });
      return 1;
    }

    const nextValue = (JSON.parse(current.serialized) as number) + 1;
    this.entries.set(key, {
      serialized: JSON.stringify(nextValue),
      expiresAtMs: current.expiresAtMs,
    });
    return nextValue;
  }

  sweepExpired(): void {
    const currentTime = this.now();
    for (const [key, entry] of this.entries.entries()) {
      if (currentTime >= entry.expiresAtMs) {
        this.entries.delete(key);
      }
    }
  }

  dispose(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
    }
    this.entries.clear();
  }
}

export class RedisSessionStore implements SessionStore {
  private readonly client: RedisLikeClient;
  private readonly defaultTtlSeconds: number;
  private readonly keyPrefix: string;

  constructor(
    client: RedisLikeClient,
    options: { defaultTtlSeconds?: number; keyPrefix?: string } = {},
  ) {
    this.client = client;
    this.defaultTtlSeconds = normalizeTtl(
      options.defaultTtlSeconds,
      DEFAULT_SESSION_TTL_SECONDS,
    );
    this.keyPrefix = options.keyPrefix ?? "lousa:";
  }

  private prefixKey(key: string): string {
    return `${this.keyPrefix}${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(this.prefixKey(key));
    if (raw === null) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const ttl = normalizeTtl(ttlSeconds, this.defaultTtlSeconds);
    await this.client.set(this.prefixKey(key), JSON.stringify(value), "EX", ttl);
  }

  async delete(key: string): Promise<void> {
    await this.client.del(this.prefixKey(key));
  }

  async increment(key: string, ttlSeconds: number): Promise<number> {
    const ttl = normalizeTtl(ttlSeconds, this.defaultTtlSeconds);
    const fullKey = this.prefixKey(key);
    const count = await this.client.incr(fullKey);
    if (count === 1) {
      await this.client.expire(fullKey, ttl);
    }
    return count;
  }
}

export function createRedisSessionStore(
  redisUrl: string,
  options: { defaultTtlSeconds?: number; keyPrefix?: string } = {},
): RedisSessionStore {
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  return new RedisSessionStore(client, options);
}

export function createSessionStore(
  options: { redisUrl?: string; defaultTtlSeconds?: number } = {},
): SessionStore {
  const trimmedUrl = options.redisUrl?.trim();
  if (trimmedUrl) {
    return createRedisSessionStore(trimmedUrl, {
      defaultTtlSeconds: options.defaultTtlSeconds,
    });
  }
  return new InMemorySessionStore({
    defaultTtlSeconds: options.defaultTtlSeconds,
  });
}
