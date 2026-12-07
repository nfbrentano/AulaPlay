import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { InMemorySessionStore, type GameSession } from "@lousa-viva/contracts";
import {
  lookupRealtimeRoom,
  provisionRealtimeRoom,
} from "@/lib/room-provisioning";

function createTestSession(): GameSession {
  const now = "2026-11-26T13:00:00.000Z";
  const expires = "2026-11-27T13:00:00.000Z";
  return {
    sessionId: "sess_qr_1",
    hostSecretHash: "hash",
    source: "demo",
    createdAt: now,
    expiresAt: expires,
    gameDeck: {
      deckId: "deck_1",
      lessonId: "lsn_1",
      contentHash: "c".repeat(64),
      title: "Sistema Solar",
      metadata: {
        bnccCodes: ["EF06CI05"],
        extractionMode: "deterministic",
      },
      createdAt: now,
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual é o Planeta Vermelho?",
          options: [
            { id: "A", text: "Vênus" },
            { id: "B", text: "Marte" },
          ],
          correctOptionId: "B",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
      ],
    },
  };
}

describe("Rooms API, QR Code SVG & mobile controller constraints", () => {
  it("CT01 & CT03: provisions 6-digit PIN + SVG QR Code and rejects non-existent PIN 000000", async () => {
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    try {
      await store.set("session:sess_qr_1", createTestSession(), 86400);

      const room = await provisionRealtimeRoom("sess_qr_1", {
        sessionStore: store,
        appUrl: "https://lousa.stacy-addons.app",
        realtimeWsUrl: "wss://rt.lousa.stacy-addons.app",
        randomPin: () => "482910",
      });

      expect(room).not.toBeNull();
      expect(room?.pin).toBe("482910");
      expect(room?.joinUrl).toBe("https://lousa.stacy-addons.app/j/482910");
      expect(room?.qrSvg).toContain("<svg");

      const found = await lookupRealtimeRoom("482910", {
        sessionStore: store,
        realtimeWsUrl: "wss://rt.lousa.stacy-addons.app",
      });
      expect(found?.exists).toBe(true);

      const missing = await lookupRealtimeRoom("000000", {
        sessionStore: store,
      });
      expect(missing).toBeNull();
    } finally {
      store.dispose();
    }
  });

  it("CT02 & RNF02/RNF04: StudentControllerClient has >= 64px touch targets and zero PII fields", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/StudentControllerClient.tsx"),
      "utf8",
    );
    expect(source).toContain("min-h-[72px] min-w-[64px]");
    expect(source).not.toContain('type="email"');
    expect(source).not.toContain("cpf");
    expect(source).not.toContain("telefone");
  });
});
