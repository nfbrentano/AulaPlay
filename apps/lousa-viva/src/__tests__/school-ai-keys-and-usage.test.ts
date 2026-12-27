import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameDeck, GameQuestion, GameSessionQuestionStat } from "@lousa-viva/contracts/schemas";

interface MemDoc {
  id: string;
  data: Record<string, unknown>;
}

const mem = vi.hoisted(() => ({
  collections: {
    aiKeys: [] as MemDoc[],
    aiUsage: [] as MemDoc[],
    teachers: [] as MemDoc[],
    schools: [] as MemDoc[],
  } as Record<string, MemDoc[]>,
  failNextUsageWrite: false,
  alreadyExistsOnRetry: false,
  writtenUsagePayloads: [] as Array<{ id: string; data: Record<string, unknown> }>,
}));

type Constraint =
  | { kind: "where"; field: string; value: unknown }
  | { kind: "orderBy"; field: string; dir: string }
  | { kind: "startAfter"; id: string }
  | { kind: "limit"; n: number };

function docPath(col: string, id: string) {
  return { col, id, path: `${col}/${id}` };
}

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: (_db: unknown, name: string) => ({ name }),
  doc: (parent: unknown, ...segments: string[]) => {
    if (typeof parent === "object" && parent && "name" in parent && segments.length === 0) {
      return docPath((parent as { name: string }).name, "gen_id");
    }
    if (segments.length >= 2) {
      return docPath(segments[0]!, segments[1]!);
    }
    return docPath("unknown", segments[0] ?? "id");
  },
  query: (col: { name: string }, ...constraints: Constraint[]) => ({
    col,
    constraints,
  }),
  where: (field: string, _op: string, value: unknown) => ({
    kind: "where",
    field,
    value,
  }),
  orderBy: (field: string, dir = "asc") => ({ kind: "orderBy", field, dir }),
  startAfter: (cursor: { id: string }) => ({ kind: "startAfter", id: cursor.id }),
  limit: (n: number) => ({ kind: "limit", n }),
  serverTimestamp: () => ({ toDate: () => new Date("2026-12-27T12:00:00.000Z"), toMillis: () => Date.parse("2026-12-27T12:00:00.000Z") }),
  getDoc: async (ref: { col: string; id: string }) => {
    const found = (mem.collections[ref.col] ?? []).find((d) => d.id === ref.id);
    return {
      exists: () => Boolean(found),
      id: ref.id,
      data: () => found?.data,
    };
  },
  getDocs: async (q: { col: { name: string }; constraints: Constraint[] }) => {
    let rows = [...(mem.collections[q.col.name] ?? [])];
    for (const c of q.constraints) {
      if (c.kind === "where") {
        rows = rows.filter((r) => r.data[c.field] === c.value);
      } else if (c.kind === "orderBy") {
        rows.sort((a, b) =>
          String(a.data[c.field] ?? "").localeCompare(String(b.data[c.field] ?? "")),
        );
        if (c.dir === "desc") rows.reverse();
      } else if (c.kind === "startAfter") {
        const idx = rows.findIndex((r) => r.id === c.id);
        rows = idx >= 0 ? rows.slice(idx + 1) : rows;
      } else if (c.kind === "limit") {
        rows = rows.slice(0, c.n);
      }
    }
    return {
      docs: rows.map((r) => ({ id: r.id, data: () => r.data })),
    };
  },
  setDoc: async (ref: { col: string; id: string }, data: Record<string, unknown>) => {
    if (ref.col === "aiUsage") {
      if (mem.failNextUsageWrite) {
        mem.failNextUsageWrite = false;
        throw Object.assign(new Error("network unavailable"), { code: "unavailable" });
      }
      if (mem.alreadyExistsOnRetry) {
        mem.alreadyExistsOnRetry = false;
        throw Object.assign(new Error("permission denied"), { code: "permission-denied" });
      }
      mem.writtenUsagePayloads.push({ id: ref.id, data });
    }
    const list = (mem.collections[ref.col] ??= []);
    const idx = list.findIndex((d) => d.id === ref.id);
    if (idx >= 0) list[idx] = { id: ref.id, data };
    else list.push({ id: ref.id, data });
  },
  updateDoc: async (ref: { col: string; id: string }, patch: Record<string, unknown>) => {
    const list = mem.collections[ref.col] ?? [];
    const target = list.find((d) => d.id === ref.id);
    if (target) {
      target.data = { ...target.data, ...patch };
    }
  },
  deleteDoc: async (ref: { col: string; id: string }) => {
    const list = mem.collections[ref.col] ?? [];
    mem.collections[ref.col] = list.filter((d) => d.id !== ref.id);
  },
  writeBatch: () => {
    const ops: Array<() => void> = [];
    return {
      update: (ref: { col: string; id: string }, patch: Record<string, unknown>) => {
        ops.push(() => {
          const target = (mem.collections[ref.col] ?? []).find((d) => d.id === ref.id);
          if (target) target.data = { ...target.data, ...patch };
        });
      },
      set: (ref: { col: string; id: string }, data: Record<string, unknown>) => {
        ops.push(() => {
          const list = (mem.collections[ref.col] ??= []);
          list.push({ id: ref.id, data });
        });
      },
      commit: async () => {
        for (const op of ops) op();
      },
    };
  },
}));

vi.mock("@/lib/firebase-client", () => ({
  assertListReachedServer: () => {},
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
  getFirebaseApp: () => ({ options: {} }),
  getFirebaseAuth: () => ({}),
  getFirebaseFunctions: () => ({}),
}));

import {
  AiKeyDomainError,
  createAiKey,
  replaceSchoolAiKey,
  resolveActiveAiKeyForTeacher,
  toggleAiKeyActive,
} from "@/lib/admin-firestore";
import { redactAiSecrets } from "@/lib/ai-providers";
import {
  aggregateMonthlyAiUsage,
  buildMonthlyUsageCsv,
  flushPendingAiUsage,
  recordAiUsageWithRetry,
  resolveSchoolAlertLevel,
  type AiUsageRecord,
} from "@/lib/ai-usage-firestore";
import {
  classifyGeminiHttpFailure,
  generateReinforcementQuestionsWithKeyClient,
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  regenerateSingleQuestionWithKeyClient,
  shortenAnagramAnswersWithKeyClient,
  translateDeckClient,
} from "@/lib/client-ingest";
import { pickSchool, rememberSchool } from "@/lib/school-library";
import { AiServiceError, toUserMessage } from "@/lib/user-message";

function makeMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => {
      data.delete(k);
    },
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

function geminiOkResponse(
  jsonBody: unknown,
  usage = { promptTokenCount: 100, candidatesTokenCount: 50 },
) {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(jsonBody) }] } }],
      usageMetadata: usage,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function geminiErrResponse(
  status: number,
  message: string,
  errorStatus = "ERROR",
) {
  return new Response(
    JSON.stringify({ error: { message, status: errorStatus } }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("Chave de IA por escola e controle de consumo", () => {
  beforeEach(() => {
    mem.collections = {
      aiKeys: [],
      aiUsage: [],
      teachers: [
        { id: "t_s1", data: { uid: "t_s1", schoolIds: ["s1"] } },
        { id: "t_both", data: { uid: "t_both", schoolIds: ["s1", "s2"] } },
        { id: "t_noschool", data: { uid: "t_noschool", schoolIds: [] } },
      ],
      schools: [
        { id: "s1", data: { schoolId: "s1", name: "Escola Alpha", active: true } },
        { id: "s2", data: { schoolId: "s2", name: "Escola Beta", active: true } },
      ],
    };
    mem.failNextUsageWrite = false;
    mem.alreadyExistsOnRetry = false;
    mem.writtenUsagePayloads = [];
    Object.defineProperty(globalThis, "localStorage", {
      value: makeMemoryStorage(),
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("CT01: cria chave por escola, bloqueia duplicadas e troca sem perder histórico", async () => {
    const k1 = await createAiKey("admin1", {
      label: "Alpha",
      model: "gemini-3.5-flash-lite",
      apiKey: "AQ.SchoolAlphaSecret1234",
      scope: "school",
      schoolId: "s1",
    });
    expect(k1.scope).toBe("school");
    expect(k1.schoolId).toBe("s1");

    await expect(
      createAiKey("admin1", {
        label: "Alpha 2",
        model: "gemini-3.5-flash-lite",
        apiKey: "AQ.AnotherKey123456",
        scope: "school",
        schoolId: "s1",
      }),
    ).rejects.toMatchObject({ reason: "school_already_has_active_key" });

    await expect(
      createAiKey("admin1", {
        label: "Beta com mesma chave",
        model: "gemini-3.5-flash-lite",
        apiKey: "AQ.SchoolAlphaSecret1234",
        scope: "school",
        schoolId: "s2",
      }),
    ).rejects.toMatchObject({ reason: "duplicate_school_api_key" });

    const replaced = await replaceSchoolAiKey("admin1", k1.keyId, {
      label: "Alpha Nova",
      apiKey: "AQ.SchoolAlphaNew9999",
    });
    expect(replaced.active).toBe(true);
    expect(replaced.schoolId).toBe("s1");

    const oldDoc = mem.collections.aiKeys!.find((d) => d.id === k1.keyId);
    expect(oldDoc?.data.active).toBe(false);

    // Re-activating old key while replaced key is active must fail.
    await expect(toggleAiKeyActive(k1.keyId, true)).rejects.toBeInstanceOf(
      AiKeyDomainError,
    );
  });

  it("CT02 & CT03: respeita ordem pessoal > escola > geral e escola em uso capturada", async () => {
    const generalKey = await createAiKey("admin1", {
      label: "Geral",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIzaGeneralKey12345678",
      scope: "all_teachers",
    });
    const alphaKey = await createAiKey("admin1", {
      label: "Alpha",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIzaAlphaKey12345678",
      scope: "school",
      schoolId: "s1",
    });

    // Teacher without schools uses general key (CA14).
    const noSchoolRes = await resolveActiveAiKeyForTeacher("t_noschool");
    expect(noSchoolRes).toMatchObject({
      status: "ok",
      key: { keyId: generalKey.keyId, scopeType: "all_teachers", schoolId: null },
    });

    // Teacher in s1 uses Alpha's key.
    const s1Res = await resolveActiveAiKeyForTeacher("t_s1");
    expect(s1Res).toMatchObject({
      status: "ok",
      key: { keyId: alphaKey.keyId, scopeType: "school", schoolId: "s1" },
    });

    // Teacher in s1 & s2 switches active school to s2 (which has NO key): never falls back to general key (CA06).
    rememberSchool("t_both", "s2");
    expect(pickSchool("t_both", [
      { schoolId: "s1", name: "Escola Alpha", active: true },
      { schoolId: "s2", name: "Escola Beta", active: true },
    ])).toBe("s2");

    const s2Missing = await resolveActiveAiKeyForTeacher("t_both", { schoolId: "s2" });
    expect(s2Missing).toEqual({
      status: "missing_school_key",
      schoolId: "s2",
      schoolName: "Escola Beta",
    });

    // Personal key wins over school and general keys (D05, RF06).
    const personalKey = await createAiKey("admin1", {
      label: "Pessoal",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIzaPersonalKey123456",
      scope: "teacher",
      assignedToUid: "t_s1",
    });
    const personalRes = await resolveActiveAiKeyForTeacher("t_s1");
    expect(personalRes).toMatchObject({
      status: "ok",
      key: { keyId: personalKey.keyId, scopeType: "teacher", schoolId: null },
    });
  });

  it("CT04: distingue limite do projeto/cobrança de sobrecarga passageira", async () => {
    expect(
      classifyGeminiHttpFailure(
        429,
        "RESOURCE_EXHAUSTED",
        "You exceeded your current quota, please check your plan and billing details.",
      ),
    ).toEqual({ kind: "quota_or_billing", transient: false, reason: "quota_limit" });

    expect(
      classifyGeminiHttpFailure(403, "PERMISSION_DENIED", "Billing account disabled."),
    ).toEqual({ kind: "quota_or_billing", transient: false, reason: "quota_limit" });

    expect(
      classifyGeminiHttpFailure(
        429,
        "RESOURCE_EXHAUSTED",
        "Model temporarily overloaded, try again in a few seconds.",
      ),
    ).toEqual({ kind: "transient_overload", transient: true, reason: "busy" });

    // Quota 429 must NOT try fallback models and preserves deterministic fallback questions.
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        geminiErrResponse(
          429,
          "You exceeded your current quota, please check your plan and billing details.",
          "RESOURCE_EXHAUSTED",
        ),
      );

    const res = await ingestPlainTextClient(
      "Fotossíntese\nA clorofila absorve luz solar para produzir glicose.",
      {
        targetCount: 4,
        aiKey: {
          apiKey: "AQ.QuotaKey1234567",
          model: "gemini-3.5-flash-lite",
          keyId: "k_alpha",
          scopeType: "school",
          schoolId: "s1",
        },
      },
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.aiWarning).toContain("limite de uso da IA");
    expect(res.gameDeck.questions.length).toBeGreaterThan(0);

    // Vision call rejects with AiServiceError(reason='quota_limit') on first call too.
    await expect(
      ingestSlideImagesWithKeyClient(
        [{ dataUrl: "data:image/png;base64,AAAA" }],
        {
          apiKey: "AQ.QuotaKey1234567",
          model: "gemini-3.5-flash-lite",
        },
      ),
    ).rejects.toMatchObject({ reason: "quota_limit" });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("CT05: conta 1 uso em 3 tentativas somando tokens e mantém fila offline idempotente", async () => {
    let callCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      callCount += 1;
      if (callCount < 3) {
        return geminiErrResponse(503, "model overloaded");
      }
      return geminiOkResponse(
        {
          title: "Água",
          questions: [
            {
              prompt: "O que é condensação?",
              options: ["Gasoso para líquido", "Líquido para sólido", "Sólido para gás", "Líquido para gás"],
              correctIndex: 0,
            },
            {
              prompt: "O que é evaporação?",
              options: ["Líquido para gás", "Sólido para líquido", "Gás para sólido", "Gás para líquido"],
              correctIndex: 0,
            },
          ],
        },
        { promptTokenCount: 240, candidatesTokenCount: 110 },
      );
    });

    await ingestPlainTextClient("Ciclo da água\nEvaporação e condensação formam nuvens.", {
      targetCount: 2,
      aiKey: {
        apiKey: "AIzaValidKey12345678",
        model: "gemini-3.5-flash-lite",
        keyId: "k_s1",
        scopeType: "school",
        schoolId: "s1",
      },
      usageContext: { teacherUid: "t_s1", usageType: "import_text" },
    });

    await vi.waitFor(() => {
      expect(mem.writtenUsagePayloads).toHaveLength(1);
    });
    expect(mem.writtenUsagePayloads[0]!.data).toMatchObject({
      schoolId: "s1",
      scopeType: "school",
      teacherUid: "t_s1",
      keyId: "k_s1",
      usageType: "import_text",
      uses: 1,
      inputTokens: 240,
      outputTokens: 110,
    });

    // Cover regenerate, reinforcement, translate, shorten_anagram too.
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const bodyStr = String(init?.body ?? "");
      if (bodyStr.includes("shortAnswer")) {
        return geminiOkResponse(
          { items: [{ id: "q1", shortAnswer: "Clorofila" }] },
          { promptTokenCount: 40, candidatesTokenCount: 20 },
        );
      }
      if (bodyStr.includes("Traduza")) {
        return geminiOkResponse(
          {
            title: "Water",
            questions: [
              {
                id: "q1",
                prompt: "What is condensation?",
                options: [
                  { id: "A", text: "Gas to liquid" },
                  { id: "B", text: "Liquid to solid" },
                ],
                correctOptionId: "A",
              },
            ],
          },
          { promptTokenCount: 80, candidatesTokenCount: 45 },
        );
      }
      return geminiOkResponse(
        {
          title: "Quiz",
          questions: [
            {
              prompt: "Qual pigmento capta a luz?",
              options: ["Clorofila", "Hemoglobina", "Melanina", "Queratina"],
              correctIndex: 0,
            },
            {
              prompt: "Onde ocorre a fotossíntese?",
              options: ["Cloroplasto", "Mitocôndria", "Lisossomo", "Ribossomo"],
              correctIndex: 0,
            },
            {
              prompt: "Qual gás é absorvido?",
              options: ["CO2", "Hélio", "Argônio", "Metano"],
              correctIndex: 0,
            },
          ],
        },
        { promptTokenCount: 60, candidatesTokenCount: 30 },
      );
    });

    const sampleQ: GameQuestion = {
      id: "q1",
      type: "multiple_choice",
      prompt: "O que faz a clorofila?",
      options: [
        { id: "A", text: "Absorve luz solar na fotossíntese" },
        { id: "B", text: "Transporta oxigênio no sangue" },
      ],
      correctOptionId: "A",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    };
    const sampleDeck: GameDeck = {
      deckId: "d1",
      lessonId: "l1",
      contentHash: "h1",
      title: "Água",
      metadata: { bnccCodes: [], extractionMode: "deterministic" },
      questions: [sampleQ],
      createdAt: "2026-12-27T12:00:00.000Z",
    };
    const sampleStat: GameSessionQuestionStat = {
      questionId: "q1",
      prompt: sampleQ.prompt,
      correctOptionId: "A",
      correctAnswers: 0,
      totalAnswers: 1,
      accuracyPercent: 0,
    };

    const keyCtx = {
      apiKey: "AIzaValidKey12345678",
      model: "gemini-3.5-flash-lite",
      keyId: "k_s1",
      scopeType: "school" as const,
      schoolId: "s1",
    };
    await regenerateSingleQuestionWithKeyClient(sampleQ, "Plantas", keyCtx, {
      teacherUid: "t_s1",
    });
    await generateReinforcementQuestionsWithKeyClient([sampleStat], "Plantas", keyCtx, {
      teacherUid: "t_s1",
    });
    await translateDeckClient(sampleDeck, "en", keyCtx, { teacherUid: "t_s1" });
    await shortenAnagramAnswersWithKeyClient(
      [{ id: "q1", prompt: sampleQ.prompt, currentText: sampleQ.options[0]!.text }],
      keyCtx,
      { teacherUid: "t_s1" },
    );

    await vi.waitFor(() => {
      expect(mem.writtenUsagePayloads.length).toBe(5);
    });
    expect(mem.writtenUsagePayloads.map((p) => p.data.usageType)).toEqual([
      "import_text",
      "regenerate",
      "reinforcement",
      "translate",
      "shorten_anagram",
    ]);

    // Network failure queues usage locally and flushes once when back online.
    const storage = makeMemoryStorage();
    mem.failNextUsageWrite = true;
    const queuedOk = await recordAiUsageWithRetry(
      {
        usageId: "use_offline_1",
        month: "2026-12",
        schoolId: "s1",
        scopeType: "school",
        teacherUid: "t_s1",
        keyId: "k_s1",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        usageType: "fact_search",
        inputTokens: 120,
        outputTokens: 0,
      },
      { storage },
    );
    expect(queuedOk).toBe(false);

    // Simulate the server actually received it earlier -> permission-denied + doc exists -> cleared without duplicate!
    mem.collections.aiUsage!.push({
      id: "use_offline_1",
      data: { usageId: "use_offline_1" },
    });
    mem.alreadyExistsOnRetry = true;
    const flushedCount = await flushPendingAiUsage("t_s1", { storage });
    expect(flushedCount).toBe(1);
    expect(storage.getItem("aulaplay:pending-ai-usage:t_s1")).toBeNull();
  });

  it("CT06 & CT07: agrega painel por escola/fora, calcula limites 80%/100% e gera CSV seguro", () => {
    expect(resolveSchoolAlertLevel(79, 100).alertLevel).toBe("none");
    expect(resolveSchoolAlertLevel(80, 100).alertLevel).toBe("warning_80");
    expect(resolveSchoolAlertLevel(99, 100).alertLevel).toBe("warning_80");
    expect(resolveSchoolAlertLevel(100, 100).alertLevel).toBe("limit_100");
    expect(resolveSchoolAlertLevel(500, null).alertLevel).toBe("none");

    const records: AiUsageRecord[] = [
      ...Array.from({ length: 80 }, (_, idx) => ({
        usageId: `u_s1_${idx}`,
        month: "2026-12",
        schoolId: "s1",
        scopeType: "school" as const,
        teacherUid: "t_s1",
        keyId: "k_s1",
        provider: "gemini" as const,
        model: "gemini-3.5-flash-lite",
        usageType: "import_text" as const,
        uses: 1,
        inputTokens: 10,
        outputTokens: 5,
        createdAtIso: "2026-12-27T10:00:00.000Z",
      })),
      {
        usageId: "u_personal",
        month: "2026-12",
        schoolId: null,
        scopeType: "teacher",
        teacherUid: "t_formula",
        keyId: "k_p",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        usageType: "translate",
        uses: 1,
        inputTokens: 200,
        outputTokens: 100,
        createdAtIso: "2026-12-27T11:00:00.000Z",
      },
    ];

    const summary = aggregateMonthlyAiUsage(
      "2026-12",
      records,
      [
        { schoolId: "s1", name: "Escola Alpha", active: true, monthlyAiLimitUses: 100 },
        { schoolId: "s2", name: "Escola Beta", active: true, monthlyAiLimitUses: null },
      ],
      [
        { uid: "t_s1", displayName: "Ana", email: "ana@escola.test" },
        { uid: "t_formula", displayName: "=SUM(A1:A2)", email: "+evil@escola.test" },
      ],
    );

    expect(summary.totals).toEqual({
      uses: 81,
      inputTokens: 1000,
      outputTokens: 500,
      totalTokens: 1500,
    });
    expect(summary.alerts).toHaveLength(1);
    expect(summary.alerts[0]?.alertLevel).toBe("warning_80");
    expect(summary.outsideSchools.uses).toBe(1);

    const csv = buildMonthlyUsageCsv(summary, {
      headers: {
        month: "Mês",
        group: "Escola / Origem",
        teacher: "Professor",
        email: "E-mail",
        keyOrigin: "Tipo de chave",
        uses: "Usos",
        inputTokens: "Tokens entrada",
        outputTokens: "Tokens saída",
        totalTokens: "Tokens totais",
      },
      outsideSchoolsLabel: "Fora das escolas",
      originSchool: "Chave da escola",
      originTeacher: "Chave do professor",
      originGeneral: "Chave geral",
    });

    expect(csv).toContain(`"'=SUM(A1:A2)"`);
    expect(csv).toContain(`"'+evil@escola.test"`);
    expect(csv).not.toContain("AIza");
    expect(csv).not.toContain("AQ.");
  });

  it("CT09: oculta chaves nos formatos AIza..., AQ... e nvapi-... em mensagens de erro", () => {
    const raw =
      "Failed with AIzaSyAbCdEfGhIjKlMnOp and AQ.AbCdEfGhIjKlMnOp123 and nvapi-AbCdEfGhIjKl";
    const redacted = redactAiSecrets(raw);
    expect(redacted).not.toContain("AIzaSy");
    expect(redacted).not.toContain("AQ.AbCd");
    expect(redacted).not.toContain("nvapi-AbCd");
    expect(redacted).toContain("AIza[REDACTED]");
    expect(redacted).toContain("AQ[REDACTED]");
    expect(redacted).toContain("nvapi-[REDACTED]");

    const quotaMsg = toUserMessage(
      new AiServiceError(429, "AQ.SecretLeak12345", "quota_limit"),
      "Erro genérico.",
      "pt-BR",
    );
    expect(quotaMsg).not.toContain("AQ.SecretLeak");
    expect(quotaMsg).toContain("limite");
  });
});
