import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from "jose";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import {
  FIREBASE_SESSION_COOKIE_NAME,
  hasPlausibleJwtStructure,
  isProtectedTeacherPage,
  sanitizeNextPath,
  translateFirebaseAuthError,
} from "@/lib/firebase-auth-shared";
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  verifyFirebaseIdToken,
} from "@/lib/firebase-auth-server";
import { createVisionIngestHandler } from "@/lib/vision-ingest";
import { createDocumentIngestHandler } from "@/lib/document-ingest";

describe("Firebase Auth, Route Guards, Server Token Verification & Firestore Rules", () => {
  beforeEach(() => {
    globalThis.__lousaSessionStore = new InMemorySessionStore({
      sweepIntervalMs: 0,
    });
  });

  it("CT03: translates Firebase Auth error codes into friendly PT-BR messages", () => {
    expect(
      translateFirebaseAuthError({ code: "auth/invalid-credential" }),
    ).toMatch(/E-mail ou senha incorretos/i);
    expect(
      translateFirebaseAuthError({ code: "auth/popup-closed-by-user" }),
    ).toMatch(/fechada antes de concluir/i);
    expect(
      translateFirebaseAuthError({ code: "auth/weak-password" }),
    ).toMatch(/pelo menos 6 caracteres/i);
    expect(
      translateFirebaseAuthError({ code: "auth/unauthorized-domain" }),
    ).toMatch(/domínio ainda não está autorizado/i);
    expect(translateFirebaseAuthError(new Error("unknown"))).toMatch(
      /Não foi possível concluir a autenticação/i,
    );
  });

  it("CT04 & CT07: blocks open-redirect next params and keeps student QR/PIN routes public", () => {
    // Open-redirect protection
    expect(sanitizeNextPath("/lobby/sess_abc123")).toBe("/lobby/sess_abc123");
    expect(sanitizeNextPath("/play/sess_1?mode=teams")).toBe(
      "/play/sess_1?mode=teams",
    );
    expect(sanitizeNextPath("https://evil.com/phish")).toBe("/");
    expect(sanitizeNextPath("//evil.com/phish")).toBe("/");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/");
    expect(sanitizeNextPath("/login?next=/")).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");

    // Protected teacher routes
    expect(isProtectedTeacherPage("/")).toBe(true);
    expect(isProtectedTeacherPage("/dashboard")).toBe(true);
    expect(isProtectedTeacherPage("/history")).toBe(true);
    expect(isProtectedTeacherPage("/launch")).toBe(true);
    expect(isProtectedTeacherPage("/lobby/sess_123")).toBe(true);
    expect(isProtectedTeacherPage("/play/sess_123")).toBe(true);
    expect(isProtectedTeacherPage("/results/sess_123")).toBe(true);

    // Public student & system routes (CA07 — LGPD zero-login for students)
    expect(isProtectedTeacherPage("/j")).toBe(false);
    expect(isProtectedTeacherPage("/j/482910")).toBe(false);
    expect(isProtectedTeacherPage("/login")).toBe(false);
    expect(isProtectedTeacherPage("/api/health")).toBe(false);
    expect(isProtectedTeacherPage("/api/rooms/482910")).toBe(false);
  });

  it("CT05: verifies RS256 Firebase ID tokens cryptographically and rejects expired/forged/wrong-project tokens", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "test-kid-1";
    jwk.alg = "RS256";
    jwk.use = "sig";
    const localJwks = createLocalJWKSet({ keys: [jwk] });

    const nowSec = Math.floor(Date.now() / 1000);
    const validToken = await new SignJWT({
      email: "prof.ana@escola.edu.br",
      name: "Prof. Ana",
      auth_time: nowSec - 10,
      firebase: { sign_in_provider: "google.com" },
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-kid-1" })
      .setIssuer("https://securetoken.google.com/aulaplay-web")
      .setAudience("aulaplay-web")
      .setSubject("teacher_uid_001")
      .setIssuedAt(nowSec - 10)
      .setExpirationTime(nowSec + 3600)
      .sign(privateKey);

    expect(hasPlausibleJwtStructure(validToken)).toBe(true);
    expect(hasPlausibleJwtStructure("not-a-jwt")).toBe(false);

    const verified = await verifyFirebaseIdToken(validToken, {
      projectId: "aulaplay-web",
      jwks: localJwks,
      nowEpochSeconds: nowSec,
    });
    expect(verified).toEqual({
      uid: "teacher_uid_001",
      email: "prof.ana@escola.edu.br",
      name: "Prof. Ana",
      provider: "google.com",
    });

    // Wrong project audience -> rejected
    const wrongProject = await verifyFirebaseIdToken(validToken, {
      projectId: "other-project",
      jwks: localJwks,
      nowEpochSeconds: nowSec,
    });
    expect(wrongProject).toBeNull();

    // Expired token -> rejected
    const expired = await verifyFirebaseIdToken(validToken, {
      projectId: "aulaplay-web",
      jwks: localJwks,
      nowEpochSeconds: nowSec + 7200,
    });
    expect(expired).toBeNull();

    // Cookie header flags (HttpOnly + SameSite=Lax + Secure in prod)
    const prodCookie = buildSessionCookieHeader(validToken, true);
    expect(prodCookie).toContain(`${FIREBASE_SESSION_COOKIE_NAME}=`);
    expect(prodCookie).toContain("HttpOnly");
    expect(prodCookie).toContain("SameSite=Lax");
    expect(prodCookie).toContain("Secure");
    expect(buildClearSessionCookieHeader(true)).toContain("Max-Age=0");
  });

  it("CT05: rejects unauthenticated /api/ingest/vision and /api/ingest/document with 401 without calling Gemini", async () => {
    const extractSpy = vi.fn();
    const verifyTokenSpy = vi.fn(async (token: string) =>
      token === "valid-test-token"
        ? { uid: "teacher_1", email: "prof@escola.br" }
        : null,
    );

    const visionHandler = createVisionIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      authRequired: true,
      verifyToken: verifyTokenSpy,
      multimodalExtractor: {
        hasApiKey: () => true,
        extract: extractSpy,
      },
    });

    const tinyPngBase64 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]).toString("base64");

    // Missing token -> 401 and Gemini NEVER invoked
    const unauthVisionRes = await visionHandler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.9.9.1",
        },
        body: JSON.stringify({
          images: [{ dataUrl: `data:image/png;base64,${tinyPngBase64}` }],
        }),
      }),
    );
    expect(unauthVisionRes.status).toBe(401);
    expect(extractSpy).not.toHaveBeenCalled();

    // Invalid token in cookie -> 401
    const docHandler = createDocumentIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      authRequired: true,
      verifyToken: verifyTokenSpy,
    });
    const invalidDocRes = await docHandler(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${FIREBASE_SESSION_COOKIE_NAME}=forged-token`,
          "x-forwarded-for": "10.9.9.2",
        },
        body: JSON.stringify({
          text: "Slide 1: Teste\nConteúdo de teste.",
        }),
      }),
    );
    expect(invalidDocRes.status).toBe(401);

    // Valid Bearer token -> passes auth gate and succeeds (201)
    const okDocRes = await docHandler(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer valid-test-token",
          "x-forwarded-for": "10.9.9.3",
        },
        body: JSON.stringify({
          title: "Aula Protegida",
          text: "Questão 1: Qual planeta é o terceiro a partir do Sol?\nA) Mercúrio\nB) Vênus\nC) Terra\nD) Marte\nGabarito: C",
        }),
      }),
    );
    expect(okDocRes.status).toBe(201);
  });

  it("CT06: verifies firestore.rules enforces owner isolation, default deny-all, and Spark free pagination limit", () => {
    const rulesPath = resolve(process.cwd(), "../../firestore.rules");
    const rules = readFileSync(rulesPath, "utf8");

    expect(rules).toContain("rules_version = '2'");
    expect(rules).toContain("match /teachers/{uid}");
    expect(rules).toContain("match /decks/{deckId}");
    expect(rules).toContain("request.auth != null");
    expect(rules).toContain("request.auth.uid == userId");
    expect(rules).toContain("allow get: if isOwner(uid)");
    expect(rules).toContain("allow list: if false");
    expect(rules).toContain("allow read, write: if false");
    expect(rules).toContain("request.query.limit <= 50");
  });
});
