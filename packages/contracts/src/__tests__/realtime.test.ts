import { describe, expect, it } from "vitest";
import {
  RealtimeHostToServerMessageSchema,
  RealtimeServerToStudentMessageSchema,
  RealtimeStudentToServerMessageSchema,
  SAFE_ADJECTIVES,
  SAFE_NOUNS,
  StudentQuestionPayloadSchema,
  generateSafeNickname,
  validateCustomNickname,
} from "../index.js";

describe("Realtime contracts & safe nickname dictionary", () => {
  it("provides at least 1,600 unique safe nickname combinations", () => {
    expect(SAFE_NOUNS.length).toBeGreaterThanOrEqual(40);
    expect(SAFE_ADJECTIVES.length).toBeGreaterThanOrEqual(40);
    expect(SAFE_NOUNS.length * SAFE_ADJECTIVES.length).toBeGreaterThanOrEqual(
      1600,
    );

    const used = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const nick = generateSafeNickname(used);
      expect(used.has(nick)).toBe(false);
      used.add(nick);
    }
  });

  it("blocks profanity, leetspeak bypasses and PII in custom nicknames", () => {
    expect(validateCustomNickname("Coruja 6A").ok).toBe(true);
    expect(validateCustomNickname("1d10t4").ok).toBe(false);
    expect(validateCustomNickname("aluno@escola.com").ok).toBe(false);
    expect(validateCustomNickname("11999998888").ok).toBe(false);
  });

  it("enforces anti-cheat student payload without correctOptionId", () => {
    const payload = StudentQuestionPayloadSchema.parse({
      id: "q1",
      questionNumber: 1,
      totalQuestions: 5,
      type: "multiple_choice",
      prompt: "Qual é a capital do Brasil?",
      options: [
        { id: "A", text: "Brasília" },
        { id: "B", text: "São Paulo" },
      ],
      timeLimitSeconds: 30,
      mirrorOptionText: true,
      startedAtMs: 1000,
      deadlineMs: 31000,
    });
    expect(payload).not.toHaveProperty("correctOptionId");

    expect(
      RealtimeHostToServerMessageSchema.safeParse({
        type: "HOST_START_GAME",
        hostToken: "secret",
      }).success,
    ).toBe(true);

    expect(
      RealtimeHostToServerMessageSchema.safeParse({
        type: "HOST_END_GAME",
        hostToken: "secret",
      }).success,
    ).toBe(true);

    expect(
      RealtimeStudentToServerMessageSchema.safeParse({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: "tok_1",
        questionId: "q1",
        optionId: "A",
      }).success,
    ).toBe(true);

    expect(
      RealtimeStudentToServerMessageSchema.safeParse({
        type: "STUDENT_LEAVE",
        playerToken: "tok_1",
      }).success,
    ).toBe(true);

    expect(
      RealtimeServerToStudentMessageSchema.safeParse({
        type: "KICKED",
        reason: "Removido pelo professor.",
      }).success,
    ).toBe(true);
  });
});
