import type { CanonicalLessonPayload } from "@lousa-viva/contracts";
import { describe, expect, it } from "vitest";
import { QuizExtractor } from "../quiz-extractor.js";
import { isTrueFalseOptions, splitByStyle } from "../question-style.js";
import type { AiGenerationRequest } from "../types.js";

const lesson: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: { id: "l1", title: "Água", language: "pt-BR" },
  slides: [
    {
      index: 1,
      kind: "content",
      title: "Ciclo da água",
      bodyText: "A água dos rios evapora com o calor do Sol, forma nuvens e volta como chuva.",
    },
  ],
};

const mc = (n: number) => ({
  type: "multiple_choice",
  prompt: `Escolha ${n}?`,
  options: (["A", "B", "C", "D"] as const).map((id) => ({ id, text: `${id}${n}` })),
  correctOptionId: "A",
});
const tf = (n: number, first = "Verdadeiro", second = "Falso") => ({
  type: "true_false",
  prompt: `Afirmação ${n}.`,
  options: [{ id: "A", text: first }, { id: "B", text: second }],
  correctOptionId: "B",
});

describe("question style on the server", () => {
  it("splits and recognizes pairs", () => {
    expect(splitByStyle("mixed", 5)).toEqual({ multipleChoice: 3, trueFalse: 2 });
    expect(isTrueFalseOptions(["False", "True"])).toBe(true);
    expect(isTrueFalseOptions(["Sim", "Não"])).toBe(false);
  });

  it.each([
    ["true_false", 4, 0],
    ["mixed", 2, 2],
  ] as const)("%s keeps the requested kinds", async (questionStyle, trueFalse, choice) => {
    const requests: AiGenerationRequest[] = [];
    const extractor = new QuizExtractor({
      aiGenerator: {
        generate: async (request) => {
          requests.push(request);
          return { questions: [mc(1), mc(2), mc(3), tf(1), tf(2), tf(3), tf(4)] };
        },
      },
    });
    const deck = await extractor.extract(lesson, { targetCount: 4, questionStyle });
    expect(requests[0]!.questionStyle).toBe(questionStyle);
    expect(deck.questions.filter((q) => q.type === "true_false")).toHaveLength(trueFalse);
    expect(deck.questions.filter((q) => q.type === "multiple_choice")).toHaveLength(choice);
  });
});
