"use client";

import {
  GeminiRestEmbeddingProvider,
  VectorFactStore,
  formatRetrievedFactsForPrompt,
  type FactBankSnapshot,
  type FactStorePersistence,
  type GeminiRestEmbeddingUsage,
} from "@lousa-viva/quiz-extractor";

const IDB_NAME = "lousa_viva_fact_bank_v1";
const IDB_VERSION = 1;
const IDB_STORE_NAME = "factBanks";
export const MAX_PERSISTED_FACT_BANKS = 20;

const memoryMirrorBanks = new Map<string, FactBankSnapshot>();

export function resetMemoryFactPersistenceForTests(): void {
  memoryMirrorBanks.clear();
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function openFactBankDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        const store = db.createObjectStore(IDB_STORE_NAME, {
          keyPath: "deckId",
        });
        store.createIndex("byContentHash", "contentHash", { unique: false });
        store.createIndex("byUpdatedAt", "updatedAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open error"));
  });
}

async function pruneOldIndexedDbEntries(db: IDBDatabase): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, "readwrite");
      const store = tx.objectStore(IDB_STORE_NAME);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = (getAllReq.result as FactBankSnapshot[] | undefined) ?? [];
        if (all.length <= MAX_PERSISTED_FACT_BANKS) {
          resolve();
          return;
        }
        all.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
        const toDelete = all.slice(0, all.length - MAX_PERSISTED_FACT_BANKS);
        for (const item of toDelete) {
          store.delete(item.deckId);
          memoryMirrorBanks.delete(item.deckId);
          memoryMirrorBanks.delete(item.contentHash);
        }
        resolve();
      };
      getAllReq.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export class IndexedDbFactPersistence implements FactStorePersistence {
  async loadFactBank(key: string): Promise<FactBankSnapshot | null> {
    if (!key) return null;
    const cached = memoryMirrorBanks.get(key);
    if (cached) {
      return cached;
    }

    if (!hasIndexedDb()) {
      return null;
    }

    try {
      const db = await openFactBankDb();
      const result = await new Promise<FactBankSnapshot | null>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, "readonly");
        const store = tx.objectStore(IDB_STORE_NAME);
        const byDeckReq = store.get(key);
        byDeckReq.onsuccess = () => {
          if (byDeckReq.result) {
            resolve(byDeckReq.result as FactBankSnapshot);
            return;
          }
          const idx = store.index("byContentHash");
          const byHashReq = idx.get(key);
          byHashReq.onsuccess = () => {
            resolve((byHashReq.result as FactBankSnapshot | undefined) ?? null);
          };
          byHashReq.onerror = () => resolve(null);
        };
        byDeckReq.onerror = () => resolve(null);
      });
      db.close();
      if (result) {
        memoryMirrorBanks.set(result.deckId, result);
        memoryMirrorBanks.set(result.contentHash, result);
      }
      return result;
    } catch {
      return null;
    }
  }

  async saveFactBank(snapshot: FactBankSnapshot): Promise<void> {
    memoryMirrorBanks.set(snapshot.deckId, snapshot);
    memoryMirrorBanks.set(snapshot.contentHash, snapshot);

    if (!hasIndexedDb()) {
      return;
    }

    try {
      const db = await openFactBankDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, "readwrite");
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(snapshot);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      await pruneOldIndexedDbEntries(db);
      db.close();
    } catch {
      // Non-blocking: memory mirror remains available for current session
    }
  }

  async deleteFactBank(key: string): Promise<void> {
    const existing = memoryMirrorBanks.get(key);
    memoryMirrorBanks.delete(key);
    if (existing) {
      memoryMirrorBanks.delete(existing.deckId);
      memoryMirrorBanks.delete(existing.contentHash);
    }

    if (!hasIndexedDb()) {
      return;
    }

    try {
      const db = await openFactBankDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, "readwrite");
        const store = tx.objectStore(IDB_STORE_NAME);
        store.delete(existing?.deckId ?? key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      // Ignore IndexedDB cleanup errors
    }
  }
}

export const browserFactPersistence = new IndexedDbFactPersistence();

import { callServerAiProxy, isServerManagedAiKey } from "./ai-proxy-client";

export function createClientFactStore(options: {
  apiKey?: string | null;
  useRemoteEmbeddings?: boolean;
  onEmbeddingUsage?: (usage: GeminiRestEmbeddingUsage) => void;
} = {}): VectorFactStore {
  const cleanKey = options.apiKey?.trim();
  const embedder =
    options.useRemoteEmbeddings && cleanKey
      ? isServerManagedAiKey(cleanKey)
        ? {
            modelName: "gemini-embedding-2",
            async embedDocuments(
              inputs: ReadonlyArray<{ title?: string; text: string }>,
              signal?: AbortSignal,
            ) {
              if (inputs.length === 0) return [];
              const res = await callServerAiProxy<{
                embeddings?: number[][];
                usage?: { inputTokens?: number };
              }>(
                {
                  action: "batch_embed_contents",
                  embeddingModel: "models/gemini-embedding-2",
                  texts: inputs.map((item) =>
                    item.title ? `${item.title}\n${item.text}` : item.text,
                  ),
                },
                { signal },
              );
              if (!res.ok) {
                throw new Error(`Embedding proxy HTTP ${res.status}`);
              }
              return res.data.embeddings ?? [];
            },
            async embedQuery(text: string, signal?: AbortSignal) {
              const res = await callServerAiProxy<{
                embedding?: number[];
                usage?: { inputTokens?: number };
              }>(
                {
                  action: "embed_content",
                  embeddingModel: "models/gemini-embedding-2",
                  text,
                },
                { signal },
              );
              if (!res.ok) {
                throw new Error(`Embedding proxy HTTP ${res.status}`);
              }
              return res.data.embedding ?? [];
            },
          }
        : new GeminiRestEmbeddingProvider({
            apiKey: cleanKey,
            onUsage: options.onEmbeddingUsage,
        })
      : null;

  return new VectorFactStore({
    persistence: browserFactPersistence,
    embedder,
  });
}

export interface FactBankSummary {
  deckId: string;
  totalFacts: number;
  totalSlides: number;
  embeddingModel: string;
}

export async function loadDeckFactBankSummary(
  deckId: string,
): Promise<FactBankSummary | null> {
  if (!deckId) return null;
  const snapshot = await browserFactPersistence.loadFactBank(deckId);
  if (!snapshot || snapshot.totalFacts === 0) {
    return null;
  }
  return {
    deckId: snapshot.deckId,
    totalFacts: snapshot.totalFacts,
    totalSlides: snapshot.totalSlides,
    embeddingModel: snapshot.embeddingModel,
  };
}

export async function queryDeckFactContext(
  deckId: string,
  queryText: string,
  options: {
    apiKey?: string | null;
    topK?: number;
    maxChars?: number;
    onEmbeddingUsage?: (usage: GeminiRestEmbeddingUsage) => void;
  } = {},
): Promise<string> {
  if (!deckId || !queryText.trim()) return "";
  const snapshot = await browserFactPersistence.loadFactBank(deckId);
  if (!snapshot || snapshot.facts.length === 0) {
    return "";
  }

  const useRemote =
    Boolean(options.apiKey?.trim()) &&
    snapshot.embeddingModel !== "local-lexical-hash-v1";
  const store = createClientFactStore({
    apiKey: options.apiKey,
    useRemoteEmbeddings: useRemote,
    onEmbeddingUsage: options.onEmbeddingUsage,
  });

  const hits = await store.queryFacts(snapshot, queryText, {
    topK: options.topK ?? 6,
    maxPerSlide: 2,
  });

  if (hits.length === 0) return "";
  const formatted = formatRetrievedFactsForPrompt(hits);
  const maxChars = options.maxChars ?? 6_000;
  return formatted.length > maxChars ? formatted.slice(0, maxChars) : formatted;
}
