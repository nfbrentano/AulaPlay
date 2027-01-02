import { describe, expect, it, vi } from "vitest";
import {
  InMemoryRateLimiter,
  MAX_TEXT_PAYLOAD_BYTES,
  handleAiProxyRequest,
  type AiProxyStoreAdapter,
  type ServerAiUsageInput,
  type StoredAiKeyDoc,
  type StoredSchoolQuotaDoc,
  type StoredTeacherProfile,
} from "../ai-proxy-core";
import {
  EXPIRED_ROOM_GRACE_MS,
  LIVE_ROOM_SUBCOLLECTIONS,
  cleanupExpiredLiveRoomsCore,
  type CleanupStoreAdapter,
} from "../cleanup-core";
import {
  TEACHER_SUBCOLLECTIONS,
  deleteTeacherAccountCore,
  type AuthAdminAdapter,
  type InviteStoreAdapter,
} from "../invite-core";

function createAiProxyHarness(opts?: {
  teachers?: StoredTeacherProfile[];
  schools?: StoredSchoolQuotaDoc[];
  keys?: StoredAiKeyDoc[];
  initialSchoolUses?: Record<string, number>;
  initialSchoolImageUses?: Record<string, number>;
}) {
  const teachers = new Map((opts?.teachers ?? []).map((t) => [t.uid, t]));
  const schools = new Map((opts?.schools ?? []).map((s) => [s.schoolId, s]));
  const keys = opts?.keys ?? [];
  const schoolUses = new Map(Object.entries(opts?.initialSchoolUses ?? {}));
  const schoolImageUses = new Map(
    Object.entries(opts?.initialSchoolImageUses ?? {}),
  );
  const usages: ServerAiUsageInput[] = [];

  const store: AiProxyStoreAdapter = {
    async getTeacherProfile(uid) {
      return teachers.get(uid) ?? null;
    },
    async getSchoolsByIds(ids) {
      return ids
        .map((id) => schools.get(id))
        .filter((s): s is StoredSchoolQuotaDoc => Boolean(s));
    },
    async listActiveKeysForTeacher(uid) {
      return keys.filter(
        (k) => k.active && k.scope === "teacher" && k.assignedToUid === uid,
      );
    },
    async listActiveKeysForSchool(schoolId) {
      return keys.filter(
        (k) => k.active && k.scope === "school" && k.schoolId === schoolId,
      );
    },
    async listActiveGeneralKeys() {
      return keys.filter((k) => k.active && k.scope === "all_teachers");
    },
    async countSchoolMonthlyUses(schoolId) {
      return schoolUses.get(schoolId) ?? 0;
    },
    async countSchoolMonthlyImageUses(schoolId) {
      return schoolImageUses.get(schoolId) ?? 0;
    },
    async recordAiUsage(input) {
      usages.push(input);
      if (input.scopeType === "school" && input.schoolId) {
        schoolUses.set(
          input.schoolId,
          (schoolUses.get(input.schoolId) ?? 0) + 1,
        );
        if (input.usageType === "generate_image_raster") {
          schoolImageUses.set(
            input.schoolId,
            (schoolImageUses.get(input.schoolId) ?? 0) + 1,
          );
        }
      }
    },
  };

  const auth = {
    async verifyIdToken(token: string) {
      if (token === "valid-prof-a") return { uid: "profA", email: "a@esc.br" };
      if (token === "valid-inactive")
        return { uid: "profOff", email: "off@esc.br" };
      return null;
    },
  };

  return { store, auth, usages, rateLimiter: new InMemoryRateLimiter() };
}

describe("aiGenerateProxy (Fase 2)", () => {
  it("CT02 / CA08: rejeita requisições sem token válido (401) e professor inativo (403)", async () => {
    const h = createAiProxyHarness({
      teachers: [{ uid: "profOff", active: false, schoolIds: [] }],
    });

    const noAuth = await handleAiProxyRequest(
      { method: "POST", body: { parts: [{ text: "Oi" }] } },
      { store: h.store, auth: h.auth, rateLimiter: h.rateLimiter },
    );
    expect(noAuth.status).toBe(401);

    const badAuth = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer invalid-token",
        body: { parts: [{ text: "Oi" }] },
      },
      { store: h.store, auth: h.auth, rateLimiter: h.rateLimiter },
    );
    expect(badAuth.status).toBe(401);

    const inactive = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-inactive",
        body: { parts: [{ text: "Oi" }] },
      },
      { store: h.store, auth: h.auth, rateLimiter: h.rateLimiter },
    );
    expect(inactive.status).toBe(403);
    expect(h.usages).toHaveLength(0);
  });

  it("CT02 / CA02 / CA03: executa Gemini e NVIDIA NIM sem expor apiKey e grava 1 doc em /aiUsage", async () => {
    const geminiSecret = "AIzaSuperSecretSchoolKey1234567890";
    const h = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: ["sA"] }],
      schools: [
        {
          schoolId: "sA",
          name: "Escola A",
          active: true,
          monthlyAiLimitUses: 100,
          enforceMonthlyAiHardLimit: false,
          allowAiRasterImages: false,
          monthlyAiImageLimit: null,
          aiRasterModel: null,
        },
      ],
      keys: [
        {
          keyId: "key_gemini_a",
          label: "Gemini A",
          provider: "gemini",
          model: "gemini-3.5-flash-lite",
          apiKey: geminiSecret,
          scope: "school",
          assignedToUid: null,
          schoolId: "sA",
          active: true,
          updatedAtMs: 1000,
        },
      ],
    });

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '```json\n{"questions":[]}\n```' }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 80,
            thoughtsTokenCount: 20,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: {
          action: "generate_content",
          usageType: "import_text",
          parts: [{ text: "Gere um quiz sobre frações." }],
        },
      },
      {
        store: h.store,
        auth: h.auth,
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: () => Date.UTC(2026, 11, 29, 15, 0, 0),
        rateLimiter: h.rateLimiter,
      },
    );

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(geminiSecret);
    expect(res.body.apiKey).toBeUndefined();
    expect(res.body.text).toBe('{"questions":[]}');
    expect(res.body.provider).toBe("gemini");
    expect(res.body.usedFallback).toBe(false);
    expect(h.usages).toHaveLength(1);
    expect(h.usages[0]).toMatchObject({
      month: "2026-12",
      schoolId: "sA",
      scopeType: "school",
      teacherUid: "profA",
      keyId: "key_gemini_a",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      usageType: "import_text",
      inputTokens: 120,
      outputTokens: 100,
    });
  });

  it("CT03 / CA04: bloqueia geração com 429 quando enforceMonthlyAiHardLimit=true e permite quando false", async () => {
    const baseKeys: StoredAiKeyDoc[] = [
      {
        keyId: "k1",
        label: "Gemini A",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        apiKey: "AIzaSecret1234567890",
        scope: "school",
        assignedToUid: null,
        schoolId: "sA",
        active: true,
        updatedAtMs: 1000,
      },
    ];

    const hHard = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: ["sA"] }],
      schools: [
        {
          schoolId: "sA",
          name: "Escola A",
          active: true,
          monthlyAiLimitUses: 100,
          enforceMonthlyAiHardLimit: true,
          allowAiRasterImages: false,
          monthlyAiImageLimit: null,
          aiRasterModel: null,
        },
      ],
      keys: baseKeys,
      initialSchoolUses: { sA: 100 },
    });
    const fetchHard = vi.fn();

    const blocked = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { parts: [{ text: "Teste" }] },
      },
      {
        store: hHard.store,
        auth: hHard.auth,
        fetchImpl: fetchHard as unknown as typeof fetch,
        rateLimiter: hHard.rateLimiter,
      },
    );
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("quota_exceeded");
    expect(blocked.body.reason).toBe("quota_limit");
    expect(fetchHard).not.toHaveBeenCalled();

    const hSoft = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: ["sA"] }],
      schools: [
        {
          schoolId: "sA",
          name: "Escola A",
          active: true,
          monthlyAiLimitUses: 100,
          enforceMonthlyAiHardLimit: false,
          allowAiRasterImages: false,
          monthlyAiImageLimit: null,
          aiRasterModel: null,
        },
      ],
      keys: baseKeys,
      initialSchoolUses: { sA: 100 },
    });
    const fetchSoft = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
        }),
        { status: 200 },
      ),
    );
    const allowed = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { parts: [{ text: "Teste" }] },
      },
      {
        store: hSoft.store,
        auth: hSoft.auth,
        fetchImpl: fetchSoft as unknown as typeof fetch,
        rateLimiter: hSoft.rateLimiter,
      },
    );
    expect(allowed.status).toBe(200);
    expect(fetchSoft).toHaveBeenCalledTimes(1);
    expect(hSoft.usages).toHaveLength(1);
  });

  it("CT04 / CA05: faz failover automático Gemini -> NVIDIA NIM em erro 429 e registra provider real", async () => {
    const h = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: ["sA"] }],
      schools: [
        {
          schoolId: "sA",
          name: "Escola A",
          active: true,
          monthlyAiLimitUses: 500,
          enforceMonthlyAiHardLimit: true,
          allowAiRasterImages: false,
          monthlyAiImageLimit: null,
          aiRasterModel: null,
        },
      ],
      keys: [
        {
          keyId: "k_gem",
          label: "Gemini Primary",
          provider: "gemini",
          model: "gemini-3.5-flash-lite",
          apiKey: "AIzaPrimarySecretKey123",
          scope: "school",
          assignedToUid: null,
          schoolId: "sA",
          active: true,
          isFallback: false,
          updatedAtMs: 2000,
        },
        {
          keyId: "k_nv",
          label: "NVIDIA Reserve",
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          apiKey: "nvapi-FallbackSecretKey456",
          scope: "school",
          assignedToUid: null,
          schoolId: "sA",
          active: true,
          isFallback: true,
          updatedAtMs: 1000,
        },
      ],
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: "Rate limit exceeded" } }),
          { status: 429 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              { message: { content: '{"title":"Fallback","questions":[]}' } },
            ],
            usage: { prompt_tokens: 45, completion_tokens: 25 },
          }),
          { status: 200 },
        ),
      );

    const res = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: {
          usageType: "regenerate",
          parts: [{ text: "Regenere a questão." }],
        },
      },
      {
        store: h.store,
        auth: h.auth,
        fetchImpl: fetchMock as unknown as typeof fetch,
        rateLimiter: h.rateLimiter,
      },
    );

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("nvidia_nim");
    expect(res.body.keyId).toBe("k_nv");
    expect(res.body.usedFallback).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(h.usages).toHaveLength(1);
    expect(h.usages[0]).toMatchObject({
      keyId: "k_nv",
      provider: "nvidia_nim",
      model: "meta/llama-3.3-70b-instruct",
      inputTokens: 45,
      outputTokens: 25,
    });
  });

  it("RNF02: rejeita payload textual maior que 256 KB e respeita rate limit por uid", async () => {
    const h = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: [] }],
      keys: [
        {
          keyId: "k_gen",
          label: "Geral",
          provider: "gemini",
          model: "gemini-3.5-flash-lite",
          apiKey: "AIzaGeneralSecretKey123",
          scope: "all_teachers",
          assignedToUid: null,
          schoolId: null,
          active: true,
          updatedAtMs: 1000,
        },
      ],
    });

    const tooLarge = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { parts: [{ text: "a".repeat(MAX_TEXT_PAYLOAD_BYTES + 10) }] },
      },
      { store: h.store, auth: h.auth, rateLimiter: h.rateLimiter },
    );
    expect(tooLarge.status).toBe(413);

    const fetchOk = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        }),
        { status: 200 },
      ),
    );
    const limiter = new InMemoryRateLimiter();
    const first = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { parts: [{ text: "Oi" }] },
      },
      {
        store: h.store,
        auth: h.auth,
        fetchImpl: fetchOk as unknown as typeof fetch,
        rateLimitPerHour: 1,
        rateLimiter: limiter,
      },
    );
    expect(first.status).toBe(200);

    const second = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { parts: [{ text: "Oi" }] },
      },
      {
        store: h.store,
        auth: h.auth,
        fetchImpl: fetchOk as unknown as typeof fetch,
        rateLimitPerHour: 1,
        rateLimiter: limiter,
      },
    );
    expect(second.status).toBe(429);
    expect(second.body.code).toBe("rate_limited");
  });

  it("get_status nunca retorna apiKey e reporta disponibilidade da escola", async () => {
    const h = createAiProxyHarness({
      teachers: [{ uid: "profA", active: true, schoolIds: ["sA"] }],
      schools: [
        {
          schoolId: "sA",
          name: "Escola A",
          active: true,
          monthlyAiLimitUses: 200,
          enforceMonthlyAiHardLimit: true,
          allowAiRasterImages: true,
          monthlyAiImageLimit: 10,
          aiRasterModel: "gemini-3.1-flash-lite-image",
        },
      ],
      keys: [
        {
          keyId: "k_gem",
          label: "Gemini A",
          provider: "gemini",
          model: "gemini-3.5-flash-lite",
          apiKey: "AIzaNeverExposeMe12345",
          scope: "school",
          assignedToUid: null,
          schoolId: "sA",
          active: true,
          updatedAtMs: 1000,
        },
      ],
      initialSchoolUses: { sA: 42 },
    });

    const statusRes = await handleAiProxyRequest(
      {
        method: "POST",
        authorizationHeader: "Bearer valid-prof-a",
        body: { action: "get_status" },
      },
      { store: h.store, auth: h.auth, rateLimiter: h.rateLimiter },
    );

    expect(statusRes.status).toBe(200);
    expect(JSON.stringify(statusRes.body)).not.toContain("AIzaNeverExposeMe");
    expect(statusRes.body).toMatchObject({
      status: "ok",
      provider: "gemini",
      scopeType: "school",
      schoolId: "sA",
      schoolAllowAiRasterImages: true,
      enforceMonthlyAiHardLimit: true,
      monthlyAiUses: 42,
      monthlyAiLimitUses: 200,
    });
  });
});

describe("deleteTeacherAccountCore (exclusão recursiva e anonimização)", () => {
  it("CT05 / CA06: remove subcoleções, marca removedAuthors, anonimiza publicações e remove Auth + root doc", async () => {
    const removedAuthors = new Set<string>();
    const publications = [
      { id: "p1", authorUid: "profDel", authorName: "Prof Del", originalAuthorUid: null as string | null, originalAuthorName: null as string | null },
      { id: "p2", authorUid: "other", authorName: "Outro", originalAuthorUid: "profDel", originalAuthorName: "Prof Del" },
    ];
    const subDocs = new Map<string, string[]>([
      ["decks", ["d1", "d2"]],
      ["sessions", ["s1"]],
      ["preferences", ["display"]],
    ]);
    const deletedTeachers = new Set<string>();
    const deletedAuthUsers = new Set<string>();
    const callOrder: string[] = [];

    const store: InviteStoreAdapter = {
      async isAdmin(uid) {
        return uid === "admin1";
      },
      async getTeacherByUid() {
        return null;
      },
      async getTeacherByEmail() {
        return null;
      },
      async saveNewInvitedTeacher() {},
      async updateTeacherInviteFields() {},
      async claimInviteTokenTransaction() {
        throw new Error("unused");
      },
      async finalizeTeacherOnboarding() {},
      async setTeacherActive() {},
      async markAuthorRemoved(uid) {
        callOrder.push("markAuthorRemoved");
        removedAuthors.add(uid);
      },
      async anonymizeTeacherPublications(uid) {
        callOrder.push("anonymizeTeacherPublications");
        let count = 0;
        for (const pub of publications) {
          if (pub.authorUid === uid && pub.authorName !== null) {
            pub.authorName = null as unknown as string;
            count += 1;
          }
          if (pub.originalAuthorUid === uid && pub.originalAuthorName !== null) {
            pub.originalAuthorName = null;
            count += 1;
          }
        }
        return count;
      },
      async deleteTeacherSubcollections(_uid, names) {
        callOrder.push("deleteTeacherSubcollections");
        expect(names).toEqual(TEACHER_SUBCOLLECTIONS);
        let total = 0;
        for (const n of names) {
          total += subDocs.get(n)?.length ?? 0;
          subDocs.set(n, []);
        }
        return total;
      },
      async deleteTeacherDoc(uid) {
        callOrder.push("deleteTeacherDoc");
        deletedTeachers.add(uid);
      },
    };

    const auth: AuthAdminAdapter = {
      async createUser() {
        throw new Error("unused");
      },
      async getUserByEmail() {
        return null;
      },
      async updateUser() {},
      async createCustomToken() {
        return "tok";
      },
      async deleteUser(uid) {
        callOrder.push("deleteUser");
        deletedAuthUsers.add(uid);
      },
    };

    const result = await deleteTeacherAccountCore(
      { adminUid: "admin1", uid: "profDel" },
      { store, auth, now: () => 1_700_000_000_000 },
    );

    expect(result).toEqual({
      anonymizedPublications: 2,
      deletedSubcollectionDocs: 4,
    });
    expect(removedAuthors.has("profDel")).toBe(true);
    expect(publications[0]?.authorName).toBeNull();
    expect(publications[1]?.originalAuthorName).toBeNull();
    expect(publications[1]?.authorName).toBe("Outro");
    expect(subDocs.get("decks")).toEqual([]);
    expect(subDocs.get("sessions")).toEqual([]);
    expect(subDocs.get("preferences")).toEqual([]);
    expect(deletedTeachers.has("profDel")).toBe(true);
    expect(deletedAuthUsers.has("profDel")).toBe(true);
    expect(callOrder).toEqual([
      "markAuthorRemoved",
      "anonymizeTeacherPublications",
      "deleteTeacherSubcollections",
      "deleteTeacherDoc",
      "deleteUser",
    ]);
  });
});

describe("cleanupExpiredLiveRoomsCore (limpeza diária de salas expiradas)", () => {
  it("CT06 / CA07: apaga salas vencidas há mais de 1h com as 5 subcoleções sem afetar salas ativas", async () => {
    const nowMs = Date.UTC(2026, 11, 29, 12, 0, 0);
    const liveRooms = new Map<string, number>([
      ["111111", nowMs - EXPIRED_ROOM_GRACE_MS - 60_000], // expired > 1h ago
      ["222222", nowMs - 10_000], // expired 10s ago (inside grace window)
      ["333333", nowMs + 60 * 60 * 1000], // active
    ]);
    const publicRooms = new Map<string, number>([
      ["111111", nowMs - EXPIRED_ROOM_GRACE_MS - 60_000],
      ["333333", nowMs + 60 * 60 * 1000],
      ["444444", nowMs - EXPIRED_ROOM_GRACE_MS - 5000], // orphan expired publicRoom
    ]);
    const deletedSubcollections: Array<{ pin: string; subs: readonly string[] }> = [];

    const store: CleanupStoreAdapter = {
      async listExpiredLiveRoomPins(cutoffMs) {
        return [...liveRooms.entries()]
          .filter(([, exp]) => exp < cutoffMs)
          .map(([pin]) => pin);
      },
      async deleteLiveRoomWithSubcollections(pin, subs) {
        deletedSubcollections.push({ pin, subs });
        liveRooms.delete(pin);
      },
      async listExpiredPublicRoomPins(cutoffMs) {
        return [...publicRooms.entries()]
          .filter(([, exp]) => exp < cutoffMs)
          .map(([pin]) => pin);
      },
      async deletePublicRoom(pin) {
        publicRooms.delete(pin);
      },
    };

    const summary = await cleanupExpiredLiveRoomsCore(store, { nowMs });

    expect(summary.deletedLiveRooms).toEqual(["111111"]);
    expect(summary.deletedPublicRooms.sort()).toEqual(["111111", "444444"]);
    expect(deletedSubcollections).toEqual([
      { pin: "111111", subs: LIVE_ROOM_SUBCOLLECTIONS },
    ]);
    expect(liveRooms.has("111111")).toBe(false);
    expect(liveRooms.has("222222")).toBe(true);
    expect(liveRooms.has("333333")).toBe(true);
    expect(publicRooms.has("333333")).toBe(true);
    expect(publicRooms.has("444444")).toBe(false);
  });
});
