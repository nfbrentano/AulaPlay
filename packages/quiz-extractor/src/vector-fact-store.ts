import {
  sanitizeText,
  type CanonicalLessonPayload,
  type SlideKind,
} from "@lousa-viva/contracts";
import { extractBnccCodeFromText } from "./bncc.js";
import { computeContentHash, sha256Hex } from "./hash.js";

export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";
export const LOCAL_EMBEDDING_MODEL = "local-lexical-hash-v1";
export const DEFAULT_EMBEDDING_DIMENSIONS = 768;
export const LOCAL_EMBEDDING_DIMENSIONS = 256;
export const MAX_FACTS_PER_DOCUMENT = 600;
export const MAX_FACT_CHARS = 750;
export const MIN_FACT_CHARS = 24;
export const DEFAULT_RETRIEVAL_CHAR_BUDGET = 24_000;
export const FACT_STORE_DIRECT_CONTEXT_THRESHOLD_CHARS = 16_000;
export const EMBED_BATCH_SIZE = 50;
export const DEFAULT_EMBED_TIMEOUT_MS = 15_000;

const TRIVIAL_LABEL_PATTERN =
  /^(?:aula|slide|m[oó]dulo|cap[ií]tulo|tema|unidade|p[aá]gina)\s*\d*\s*$/i;

const PT_STOPWORDS = new Set([
  "para",
  "como",
  "com",
  "sem",
  "sobre",
  "entre",
  "mais",
  "menos",
  "muito",
  "muita",
  "muitos",
  "muitas",
  "pelo",
  "pela",
  "pelos",
  "pelas",
  "dos",
  "das",
  "nos",
  "nas",
  "uma",
  "uns",
  "umas",
  "que",
  "qual",
  "quais",
  "quando",
  "onde",
  "porque",
  "pois",
  "isso",
  "isto",
  "aquilo",
  "este",
  "esta",
  "esse",
  "essa",
  "aquele",
  "aquela",
  "seus",
  "suas",
  "seu",
  "sua",
  "sao",
  "foi",
  "era",
  "ser",
  "estar",
  "tem",
  "ter",
  "pode",
  "podem",
  "cada",
  "todo",
  "toda",
  "todos",
  "todas",
  "slide",
  "aula",
  "pagina",
]);

export interface FactRecord {
  factId: string;
  deckId: string;
  contentHash: string;
  slideIndex: number;
  slideTitle?: string;
  kind?: SlideKind;
  chunkIndex: number;
  text: string;
  keywords: string[];
  bnccCode?: string;
  embedding: number[];
  embeddingModel: string;
  createdAt: string;
}

export interface FactBankSnapshot {
  deckId: string;
  contentHash: string;
  lessonTitle: string;
  totalSlides: number;
  totalFacts: number;
  embeddingModel: string;
  facts: FactRecord[];
  updatedAt: string;
}

export interface FactQueryResult {
  fact: FactRecord;
  score: number;
  vectorScore: number;
  lexicalScore: number;
}

export interface EmbeddingProvider {
  readonly modelName: string;
  embedDocuments(
    inputs: ReadonlyArray<{ title?: string; text: string }>,
    signal?: AbortSignal,
  ): Promise<number[][]>;
  embedQuery(query: string, signal?: AbortSignal): Promise<number[]>;
}

export interface FactStorePersistence {
  loadFactBank(key: string): Promise<FactBankSnapshot | null>;
  saveFactBank(snapshot: FactBankSnapshot): Promise<void>;
  deleteFactBank(key: string): Promise<void>;
}

export class InMemoryFactPersistence implements FactStorePersistence {
  private readonly banks = new Map<string, FactBankSnapshot>();

  async loadFactBank(key: string): Promise<FactBankSnapshot | null> {
    return this.banks.get(key) ?? null;
  }

  async saveFactBank(snapshot: FactBankSnapshot): Promise<void> {
    this.banks.set(snapshot.deckId, snapshot);
    this.banks.set(snapshot.contentHash, snapshot);
  }

  async deleteFactBank(key: string): Promise<void> {
    const existing = this.banks.get(key);
    this.banks.delete(key);
    if (existing) {
      this.banks.delete(existing.deckId);
      this.banks.delete(existing.contentHash);
    }
  }
}

export function normalizeForSearch(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractFactKeywords(text: string, maxKeywords = 16): string[] {
  const normalized = normalizeForSearch(text);
  if (!normalized) return [];
  const counts = new Map<string, number>();
  for (const token of normalized.split(" ")) {
    if (token.length < 3 || PT_STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, maxKeywords)
    .map(([token]) => token);
}

function fnv1aHash(str: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function normalizeVector(values: readonly number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i] ?? 0;
    sumSq += v * v;
  }
  if (sumSq <= 0 || !Number.isFinite(sumSq)) {
    return values.map(() => 0);
  }
  const norm = Math.sqrt(sumSq);
  return values.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Deterministic L2-normalized local lexical hashing vector (tokens + char trigrams).
 * Guarantees zero-cost vector search even offline or when API embeddings fail.
 */
export function buildLocalEmbeddingVector(
  text: string,
  dimensions: number = LOCAL_EMBEDDING_DIMENSIONS,
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const normalized = normalizeForSearch(text);
  if (!normalized) {
    return vec;
  }

  const tokens = normalized.split(" ").filter((t) => t.length >= 2);
  for (const token of tokens) {
    const weight = PT_STOPWORDS.has(token) ? 0.25 : 1.0;
    const h = fnv1aHash(token);
    const idx = h % dimensions;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] = (vec[idx] ?? 0) + sign * weight;

    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i += 1) {
        const trigram = token.slice(i, i + 3);
        const th = fnv1aHash(trigram, 0x9e3779b1);
        const tidx = th % dimensions;
        const tsign = (th & 1) === 0 ? 1 : -1;
        vec[tidx] = (vec[tidx] ?? 0) + tsign * 0.35;
      }
    }
  }

  return normalizeVector(vec);
}

export class LocalLexicalEmbeddingProvider implements EmbeddingProvider {
  readonly modelName = LOCAL_EMBEDDING_MODEL;
  private readonly dimensions: number;

  constructor(dimensions: number = LOCAL_EMBEDDING_DIMENSIONS) {
    this.dimensions = dimensions;
  }

  async embedDocuments(
    inputs: ReadonlyArray<{ title?: string; text: string }>,
  ): Promise<number[][]> {
    return inputs.map((item) =>
      buildLocalEmbeddingVector(
        `${item.title ? `${item.title} ` : ""}${item.text}`,
        this.dimensions,
      ),
    );
  }

  async embedQuery(query: string): Promise<number[]> {
    return buildLocalEmbeddingVector(query, this.dimensions);
  }
}

export interface GeminiRestEmbeddingUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface GeminiRestEmbeddingOptions {
  apiKey: string;
  model?: string;
  outputDimensionality?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  onUsage?: (usage: GeminiRestEmbeddingUsage) => void;
}

/**
 * Browser- and Node-safe Gemini REST embeddings client using `batchEmbedContents` / `embedContent`.
 * Avoids importing `@google/genai` so it works inside static client bundles.
 */
export class GeminiRestEmbeddingProvider implements EmbeddingProvider {
  readonly modelName: string;
  private readonly apiKey: string;
  private readonly outputDimensionality: number;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly onUsage?: (usage: GeminiRestEmbeddingUsage) => void;

  constructor(options: GeminiRestEmbeddingOptions) {
    this.apiKey = options.apiKey.trim();
    this.modelName = options.model?.trim() || DEFAULT_EMBEDDING_MODEL;
    this.outputDimensionality =
      options.outputDimensionality ?? DEFAULT_EMBEDDING_DIMENSIONS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_EMBED_TIMEOUT_MS;
    this.fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
    this.onUsage = options.onUsage;
  }

  async embedDocuments(
    inputs: ReadonlyArray<{ title?: string; text: string }>,
    signal?: AbortSignal,
  ): Promise<number[][]> {
    if (!this.apiKey) {
      throw new Error("API key is required for GeminiRestEmbeddingProvider.");
    }
    if (inputs.length === 0) return [];

    const results: number[][] = [];
    const modelResource = `models/${this.modelName}`;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/${modelResource}:batchEmbedContents`;

    for (let i = 0; i < inputs.length; i += EMBED_BATCH_SIZE) {
      const batch = inputs.slice(i, i + EMBED_BATCH_SIZE);
      const batchChars = batch.reduce(
        (sum, item) => sum + (item.title?.length ?? 0) + item.text.length,
        0,
      );
      const body = {
        requests: batch.map((item) => {
          const title = item.title?.trim() || "none";
          const formatted = `title: ${title} | text: ${item.text}`;
          return {
            model: modelResource,
            content: {
              parts: [{ text: formatted }],
            },
            outputDimensionality: this.outputDimensionality,
          };
        }),
      };

      const data = await this.postJson<{
        embeddings?: Array<{ values?: number[] }>;
        usageMetadata?: { promptTokenCount?: number; totalTokenCount?: number };
      }>(endpoint, body, signal);

      const reportedTokens =
        typeof data.usageMetadata?.promptTokenCount === "number"
          ? data.usageMetadata.promptTokenCount
          : typeof data.usageMetadata?.totalTokenCount === "number"
            ? data.usageMetadata.totalTokenCount
            : Math.max(1, Math.ceil(batchChars / 4));
      this.onUsage?.({
        model: this.modelName,
        inputTokens: Math.max(0, Math.round(reportedTokens)),
        outputTokens: 0,
      });

      const embeddings = data.embeddings ?? [];
      if (embeddings.length !== batch.length) {
        throw new Error(
          `Expected ${batch.length} embeddings, received ${embeddings.length}.`,
        );
      }
      for (const emb of embeddings) {
        if (!Array.isArray(emb.values) || emb.values.length === 0) {
          throw new Error("Gemini returned an empty embedding vector.");
        }
        results.push(normalizeVector(emb.values));
      }
    }

    return results;
  }

  async embedQuery(query: string, signal?: AbortSignal): Promise<number[]> {
    if (!this.apiKey) {
      throw new Error("API key is required for GeminiRestEmbeddingProvider.");
    }
    const modelResource = `models/${this.modelName}`;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/${modelResource}:embedContent`;
    const data = await this.postJson<{
      embedding?: { values?: number[] };
      usageMetadata?: { promptTokenCount?: number; totalTokenCount?: number };
    }>(
      endpoint,
      {
        model: modelResource,
        content: {
          parts: [{ text: `task: question answering | query: ${query}` }],
        },
        outputDimensionality: this.outputDimensionality,
      },
      signal,
    );

    const reportedTokens =
      typeof data.usageMetadata?.promptTokenCount === "number"
        ? data.usageMetadata.promptTokenCount
        : typeof data.usageMetadata?.totalTokenCount === "number"
          ? data.usageMetadata.totalTokenCount
          : Math.max(1, Math.ceil(query.length / 4));
    this.onUsage?.({
      model: this.modelName,
      inputTokens: Math.max(0, Math.round(reportedTokens)),
      outputTokens: 0,
    });

    const values = data.embedding?.values;
    if (!Array.isArray(values) || values.length === 0) {
      throw new Error("Gemini returned an empty query embedding vector.");
    }
    return normalizeVector(values);
  }

  private async postJson<T>(
    endpoint: string,
    payload: unknown,
    externalSignal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new Error("Embedding request aborted.");
      }
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }

    try {
      const response = await this.fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gemini Embeddings API HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA <= 0 || normB <= 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function splitOversizedSegment(segment: string, maxChars: number): string[] {
  if (segment.length <= maxChars) {
    return [segment];
  }
  const sentences = segment
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const pushWordSplit = (longSentence: string) => {
    const words = longSentence.split(/\s+/).filter(Boolean);
    let buf = "";
    for (const word of words) {
      if (word.length > maxChars) {
        if (buf) {
          chunks.push(buf);
          buf = "";
        }
        for (let i = 0; i < word.length; i += maxChars) {
          chunks.push(word.slice(i, i + maxChars));
        }
        continue;
      }
      const next = buf ? `${buf} ${word}` : word;
      if (next.length > maxChars) {
        if (buf) chunks.push(buf);
        buf = word;
      } else {
        buf = next;
      }
    }
    if (buf) chunks.push(buf);
  };

  const parts = sentences.length > 1 ? sentences : [segment];
  for (const part of parts) {
    if (part.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      pushWordSplit(part);
      continue;
    }
    const candidate = current ? `${current} ${part}` : part;
    if (candidate.length > maxChars) {
      if (current) chunks.push(current);
      current = part;
    } else {
      current = candidate;
    }
  }
  if (current) {
    chunks.push(current);
  }
  return chunks;
}

export function chunkTextIntoFacts(
  rawText: string,
  maxChars: number = MAX_FACT_CHARS,
): string[] {
  const normalized = sanitizeText(rawText);
  if (!normalized) return [];

  const paragraphs = rawText
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((p) => sanitizeText(p))
    .filter((p) => p.length > 0 && !TRIVIAL_LABEL_PATTERN.test(p));

  if (paragraphs.length === 0) {
    return [];
  }

  const rawSegments: string[] = [];
  for (const para of paragraphs) {
    rawSegments.push(...splitOversizedSegment(para, maxChars));
  }

  const merged: string[] = [];
  let buffer = "";
  for (const seg of rawSegments) {
    const candidate = buffer ? `${buffer} ${seg}` : seg;
    if (candidate.length <= maxChars) {
      buffer = candidate;
    } else {
      if (buffer.length >= MIN_FACT_CHARS) {
        merged.push(buffer);
      }
      buffer = seg;
    }
  }
  if (buffer.length >= MIN_FACT_CHARS) {
    merged.push(buffer);
  } else if (buffer && merged.length > 0) {
    const prev = merged[merged.length - 1]!;
    if (prev.length + 1 + buffer.length <= maxChars + 80) {
      merged[merged.length - 1] = `${prev} ${buffer}`;
    }
  } else if (buffer && rawSegments.length === 1 && buffer.length >= 12) {
    merged.push(buffer);
  }

  return merged;
}

export function estimatePayloadContextChars(
  payload: CanonicalLessonPayload,
): number {
  let total = payload.lesson.title.length;
  for (const slide of payload.slides) {
    total +=
      (slide.title?.length ?? 0) +
      (slide.bodyText?.length ?? 0) +
      (slide.bulletPoints?.join(" ").length ?? 0) +
      (slide.structuredQuiz?.question.length ?? 0);
  }
  return total;
}

export interface DraftFactRecord {
  factId: string;
  deckId: string;
  contentHash: string;
  slideIndex: number;
  slideTitle?: string;
  kind?: SlideKind;
  chunkIndex: number;
  text: string;
  keywords: string[];
  bnccCode?: string;
}

function sampleEvenly<T>(items: readonly T[], maxItems: number): T[] {
  if (items.length <= maxItems) {
    return [...items];
  }
  const sampled: T[] = [];
  const step = items.length / maxItems;
  for (let i = 0; i < maxItems; i += 1) {
    const idx = Math.min(items.length - 1, Math.floor(i * step));
    sampled.push(items[idx]!);
  }
  return sampled;
}

export function extractFactsFromPayload(
  payload: CanonicalLessonPayload,
  options: {
    deckId?: string;
    contentHash?: string;
    maxFactChars?: number;
    maxFacts?: number;
  } = {},
): DraftFactRecord[] {
  const contentHash = options.contentHash ?? computeContentHash(payload);
  const deckId = options.deckId ?? `deck_${contentHash.slice(0, 12)}`;
  const maxFactChars = options.maxFactChars ?? MAX_FACT_CHARS;
  const maxFacts = options.maxFacts ?? MAX_FACTS_PER_DOCUMENT;
  const lessonBncc = payload.lesson.bnccCodes?.[0]?.toUpperCase();

  const seenNormalized = new Set<string>();
  const drafts: DraftFactRecord[] = [];

  for (const slide of payload.slides) {
    if (slide.kind === "answer_key") continue;

    const cleanTitle = slide.title ? sanitizeText(slide.title) : "";
    const effectiveTitle =
      cleanTitle && !TRIVIAL_LABEL_PATTERN.test(cleanTitle)
        ? cleanTitle
        : undefined;

    const textSections = [
      effectiveTitle ?? "",
      slide.bodyText ?? "",
      slide.bulletPoints?.join("\n") ?? "",
      slide.structuredQuiz?.question ?? "",
      slide.structuredQuiz?.explanation ?? "",
    ]
      .filter(Boolean)
      .join("\n");

    const chunks = chunkTextIntoFacts(textSections, maxFactChars);
    for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx += 1) {
      const chunkText = chunks[chunkIdx]!;
      const normKey = normalizeForSearch(chunkText);
      if (!normKey || seenNormalized.has(normKey)) {
        continue;
      }
      if (TRIVIAL_LABEL_PATTERN.test(chunkText)) {
        continue;
      }
      seenNormalized.add(normKey);

      const bnccCode = extractBnccCodeFromText(chunkText) ?? lessonBncc;
      const factHash = sha256Hex(
        `${contentHash}:${slide.index}:${chunkIdx}:${normKey}`,
      ).slice(0, 10);

      drafts.push({
        factId: `fact_s${slide.index}_c${chunkIdx + 1}_${factHash}`,
        deckId,
        contentHash,
        slideIndex: slide.index,
        ...(effectiveTitle ? { slideTitle: effectiveTitle } : {}),
        ...(slide.kind ? { kind: slide.kind } : {}),
        chunkIndex: chunkIdx,
        text: chunkText,
        keywords: extractFactKeywords(chunkText),
        ...(bnccCode ? { bnccCode } : {}),
      });
    }
  }

  return sampleEvenly(drafts, maxFacts);
}

function computeLexicalOverlap(
  queryTokens: readonly string[],
  fact: FactRecord,
): number {
  if (queryTokens.length === 0) return 0;
  const factNorm = normalizeForSearch(
    `${fact.slideTitle ?? ""} ${fact.text}`,
  );
  const factTokenSet = new Set(
    factNorm.split(" ").filter((t) => t.length >= 3 && !PT_STOPWORDS.has(t)),
  );
  for (const kw of fact.keywords) {
    factTokenSet.add(kw);
  }

  let matches = 0;
  for (const qt of queryTokens) {
    if (factTokenSet.has(qt)) {
      matches += 1;
    } else {
      for (const ft of factTokenSet) {
        if (ft.includes(qt) || qt.includes(ft)) {
          matches += 0.5;
          break;
        }
      }
    }
  }

  return Math.min(1, matches / Math.max(1, queryTokens.length));
}

export interface IndexLessonResult {
  snapshot: FactBankSnapshot;
  fromCache: boolean;
  usedFallbackEmbeddings: boolean;
}

export interface RetrieveBalancedFactsOptions {
  maxFacts?: number;
  maxContextChars?: number;
  maxPerSlide?: number;
  focusQueries?: readonly string[];
  existingPrompts?: readonly string[];
}

export interface BalancedFactsContextResult {
  facts: FactRecord[];
  formattedContext: string;
  totalFactsInBank: number;
  coveredSlideCount: number;
  totalSlides: number;
  embeddingModel: string;
}

export class VectorFactStore {
  private readonly persistence: FactStorePersistence;
  private readonly primaryEmbedder: EmbeddingProvider | null;
  private readonly fallbackEmbedder: LocalLexicalEmbeddingProvider;

  constructor(
    options: {
      persistence?: FactStorePersistence;
      embedder?: EmbeddingProvider | null;
    } = {},
  ) {
    this.persistence = options.persistence ?? new InMemoryFactPersistence();
    this.primaryEmbedder = options.embedder ?? null;
    this.fallbackEmbedder = new LocalLexicalEmbeddingProvider();
  }

  async loadBank(deckIdOrHash: string): Promise<FactBankSnapshot | null> {
    if (!deckIdOrHash) return null;
    return this.persistence.loadFactBank(deckIdOrHash);
  }

  async indexLessonPayload(
    payload: CanonicalLessonPayload,
    options: {
      deckId?: string;
      contentHash?: string;
      signal?: AbortSignal;
      forceReindex?: boolean;
    } = {},
  ): Promise<IndexLessonResult> {
    const contentHash = options.contentHash ?? computeContentHash(payload);
    const deckId = options.deckId ?? `deck_${contentHash.slice(0, 12)}`;

    if (!options.forceReindex) {
      const cached =
        (await this.persistence.loadFactBank(contentHash)) ??
        (await this.persistence.loadFactBank(deckId));
      if (cached && cached.contentHash === contentHash) {
        return {
          snapshot: cached,
          fromCache: true,
          usedFallbackEmbeddings:
            cached.embeddingModel === this.fallbackEmbedder.modelName,
        };
      }
    }

    const drafts = extractFactsFromPayload(payload, { deckId, contentHash });
    const nowIso = new Date().toISOString();

    if (drafts.length === 0) {
      const emptySnapshot: FactBankSnapshot = {
        deckId,
        contentHash,
        lessonTitle: payload.lesson.title,
        totalSlides: payload.slides.length,
        totalFacts: 0,
        embeddingModel: LOCAL_EMBEDDING_MODEL,
        facts: [],
        updatedAt: nowIso,
      };
      return {
        snapshot: emptySnapshot,
        fromCache: false,
        usedFallbackEmbeddings: true,
      };
    }

    let vectors: number[][] | null = null;
    let modelUsed = this.fallbackEmbedder.modelName;
    let usedFallback = true;

    if (this.primaryEmbedder) {
      try {
        vectors = await this.primaryEmbedder.embedDocuments(
          drafts.map((d) => ({
            title: d.slideTitle ?? payload.lesson.title,
            text: d.text,
          })),
          options.signal,
        );
        if (vectors.length === drafts.length) {
          modelUsed = this.primaryEmbedder.modelName;
          usedFallback = false;
        } else {
          vectors = null;
        }
      } catch {
        vectors = null;
      }
    }

    if (!vectors) {
      vectors = await this.fallbackEmbedder.embedDocuments(
        drafts.map((d) => ({
          title: d.slideTitle ?? payload.lesson.title,
          text: d.text,
        })),
      );
      modelUsed = this.fallbackEmbedder.modelName;
      usedFallback = true;
    }

    const facts: FactRecord[] = drafts.map((draft, idx) => ({
      ...draft,
      embedding: vectors![idx]!,
      embeddingModel: modelUsed,
      createdAt: nowIso,
    }));

    const snapshot: FactBankSnapshot = {
      deckId,
      contentHash,
      lessonTitle: payload.lesson.title,
      totalSlides: payload.slides.length,
      totalFacts: facts.length,
      embeddingModel: modelUsed,
      facts,
      updatedAt: nowIso,
    };

    await this.persistence.saveFactBank(snapshot);

    return {
      snapshot,
      fromCache: false,
      usedFallbackEmbeddings: usedFallback,
    };
  }

  async queryFacts(
    snapshot: FactBankSnapshot,
    queryText: string,
    options: {
      topK?: number;
      maxPerSlide?: number;
      minScore?: number;
      excludeFactIds?: ReadonlySet<string>;
      signal?: AbortSignal;
    } = {},
  ): Promise<FactQueryResult[]> {
    if (snapshot.facts.length === 0 || !queryText.trim()) {
      return [];
    }

    const topK = Math.max(1, options.topK ?? 8);
    const maxPerSlide = Math.max(1, options.maxPerSlide ?? 2);
    const minScore = options.minScore ?? -1;

    const queryTokens = normalizeForSearch(queryText)
      .split(" ")
      .filter((t) => t.length >= 3 && !PT_STOPWORDS.has(t));

    let queryVector: number[] | null = null;
    const expectsPrimary =
      this.primaryEmbedder !== null &&
      snapshot.embeddingModel === this.primaryEmbedder.modelName;

    if (expectsPrimary && this.primaryEmbedder) {
      try {
        queryVector = await this.primaryEmbedder.embedQuery(
          queryText,
          options.signal,
        );
      } catch {
        queryVector = null;
      }
    } else if (snapshot.embeddingModel === this.fallbackEmbedder.modelName) {
      queryVector = await this.fallbackEmbedder.embedQuery(queryText);
    }

    const candidates: FactQueryResult[] = [];
    for (const fact of snapshot.facts) {
      if (options.excludeFactIds?.has(fact.factId)) {
        continue;
      }
      const lexicalScore = computeLexicalOverlap(queryTokens, fact);
      const canCompareVectors =
        queryVector !== null &&
        queryVector.length > 0 &&
        queryVector.length === fact.embedding.length;
      const vectorScore = canCompareVectors
        ? Math.max(0, cosineSimilarity(queryVector!, fact.embedding))
        : 0;
      const score = canCompareVectors
        ? 0.78 * vectorScore + 0.22 * lexicalScore
        : lexicalScore;

      if (score >= minScore) {
        candidates.push({ fact, score, vectorScore, lexicalScore });
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    // Diversity selection (MMR-lite + per-slide cap) to avoid clustering on one slide
    const selected: FactQueryResult[] = [];
    const slideCounts = new Map<number, number>();
    const remaining = [...candidates];

    while (selected.length < topK && remaining.length > 0) {
      let bestIdx = -1;
      let bestMmr = -Infinity;

      const scanLimit = Math.min(remaining.length, 60);
      for (let i = 0; i < scanLimit; i += 1) {
        const cand = remaining[i]!;
        const slideCount = slideCounts.get(cand.fact.slideIndex) ?? 0;
        if (slideCount >= maxPerSlide) {
          continue;
        }
        let maxSimToSelected = 0;
        for (const chosen of selected) {
          const sim = cosineSimilarity(
            cand.fact.embedding,
            chosen.fact.embedding,
          );
          if (sim > maxSimToSelected) {
            maxSimToSelected = sim;
          }
        }
        const mmrScore = 0.8 * cand.score - 0.2 * maxSimToSelected;
        if (mmrScore > bestMmr) {
          bestMmr = mmrScore;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) {
        break;
      }
      const [picked] = remaining.splice(bestIdx, 1);
      if (picked) {
        selected.push(picked);
        slideCounts.set(
          picked.fact.slideIndex,
          (slideCounts.get(picked.fact.slideIndex) ?? 0) + 1,
        );
      }
    }

    return selected;
  }

  /**
   * Builds a balanced, non-redundant factual context covering the entire document
   * (start, middle, and end) within a strict character budget so the AI never loses
   * track of large files.
   */
  async retrieveBalancedFacts(
    snapshot: FactBankSnapshot,
    options: RetrieveBalancedFactsOptions = {},
  ): Promise<BalancedFactsContextResult> {
    if (snapshot.facts.length === 0) {
      return {
        facts: [],
        formattedContext: "",
        totalFactsInBank: 0,
        coveredSlideCount: 0,
        totalSlides: snapshot.totalSlides,
        embeddingModel: snapshot.embeddingModel,
      };
    }

    const maxFacts = Math.max(1, options.maxFacts ?? 40);
    const maxContextChars = Math.max(
      1_000,
      options.maxContextChars ?? DEFAULT_RETRIEVAL_CHAR_BUDGET,
    );
    const maxPerSlide = Math.max(1, options.maxPerSlide ?? 2);

    const selectedIds = new Set<string>();
    const selectedFacts: FactRecord[] = [];
    const slideCounts = new Map<number, number>();
    let usedChars = 0;

    const tryAddFact = (fact: FactRecord): boolean => {
      if (selectedIds.has(fact.factId)) return false;
      if (selectedFacts.length >= maxFacts) return false;
      if ((slideCounts.get(fact.slideIndex) ?? 0) >= maxPerSlide) return false;

      const formattedLine = formatFactLine(fact, selectedFacts.length + 1);
      if (usedChars + formattedLine.length + 2 > maxContextChars) {
        return false;
      }
      selectedIds.add(fact.factId);
      selectedFacts.push(fact);
      slideCounts.set(
        fact.slideIndex,
        (slideCounts.get(fact.slideIndex) ?? 0) + 1,
      );
      usedChars += formattedLine.length + 2;
      return true;
    };

    // 1. Semantic retrieval driven by lesson title, BNCC/focus queries
    const semanticQuery = [
      snapshot.lessonTitle,
      ...(options.focusQueries ?? []),
      "conceitos principais definições processos exemplos",
    ]
      .filter(Boolean)
      .join(" ");

    const semanticHits = await this.queryFacts(snapshot, semanticQuery, {
      topK: Math.min(maxFacts, Math.ceil(maxFacts * 0.5)),
      maxPerSlide,
    });

    // Partition all facts into regional buckets (start, middle, end) for full-file coverage
    const minSlide = snapshot.facts[0]!.slideIndex;
    const maxSlide = snapshot.facts[snapshot.facts.length - 1]!.slideIndex;
    const slideSpan = Math.max(1, maxSlide - minSlide + 1);
    const numBuckets = Math.min(8, Math.max(3, Math.ceil(slideSpan / 10)));
    const bucketSize = slideSpan / numBuckets;

    const buckets: FactRecord[][] = Array.from({ length: numBuckets }, () => []);
    for (const fact of snapshot.facts) {
      const bucketIdx = Math.min(
        numBuckets - 1,
        Math.floor((fact.slideIndex - minSlide) / bucketSize),
      );
      buckets[bucketIdx]!.push(fact);
    }

    // Interleave semantic hits per bucket first, then fill remaining budget evenly across buckets
    const semanticByBucket = new Map<number, FactRecord[]>();
    for (const hit of semanticHits) {
      const bucketIdx = Math.min(
        numBuckets - 1,
        Math.floor((hit.fact.slideIndex - minSlide) / bucketSize),
      );
      const list = semanticByBucket.get(bucketIdx) ?? [];
      list.push(hit.fact);
      semanticByBucket.set(bucketIdx, list);
    }

    let madeProgress = true;
    while (selectedFacts.length < maxFacts && madeProgress) {
      madeProgress = false;
      for (let b = 0; b < numBuckets; b += 1) {
        const semList = semanticByBucket.get(b);
        let picked = false;
        while (semList && semList.length > 0 && !picked) {
          const candidate = semList.shift()!;
          if (tryAddFact(candidate)) {
            picked = true;
            madeProgress = true;
          }
        }
        if (picked) continue;

        const bucketFacts = buckets[b]!;
        // Pick the richest/longest unselected fact in this region
        const bestRegional = bucketFacts
          .filter(
            (f) =>
              !selectedIds.has(f.factId) &&
              (slideCounts.get(f.slideIndex) ?? 0) < maxPerSlide,
          )
          .sort((a, bFact) => bFact.text.length - a.text.length)[0];

        if (bestRegional && tryAddFact(bestRegional)) {
          madeProgress = true;
        }
      }
    }

    // Chronological order keeps reading flow natural for the LLM
    selectedFacts.sort(
      (a, b) => a.slideIndex - b.slideIndex || a.chunkIndex - b.chunkIndex,
    );

    const formattedContext = selectedFacts
      .map((fact, idx) => formatFactLine(fact, idx + 1))
      .join("\n\n");

    const coveredSlides = new Set(selectedFacts.map((f) => f.slideIndex));

    return {
      facts: selectedFacts,
      formattedContext,
      totalFactsInBank: snapshot.facts.length,
      coveredSlideCount: coveredSlides.size,
      totalSlides: snapshot.totalSlides,
      embeddingModel: snapshot.embeddingModel,
    };
  }
}

export function formatFactLine(fact: FactRecord, order: number): string {
  const titlePart = fact.slideTitle ? ` | ${fact.slideTitle}` : "";
  const bnccPart = fact.bnccCode ? ` | BNCC ${fact.bnccCode}` : "";
  return `[Fato #${order} | Slide ${fact.slideIndex}${titlePart}${bnccPart}]\n${fact.text}`;
}

export function formatRetrievedFactsForPrompt(
  results: readonly FactQueryResult[],
): string {
  return results
    .map((entry, idx) => formatFactLine(entry.fact, idx + 1))
    .join("\n\n");
}
