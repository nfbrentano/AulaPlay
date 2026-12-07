import type {
  CanonicalLessonPayload,
  GameQuestion,
  GameQuestionOption,
  OptionId,
} from "@lousa-viva/contracts";
import { resolveQuestionBnccCode } from "./bncc.js";
import type { PartialQuizCandidate } from "./types.js";

const OPTION_IDS: readonly OptionId[] = ["A", "B", "C", "D"];

export interface Layer1Result {
  completeQuestions: GameQuestion[];
  partialQuestions: PartialQuizCandidate[];
  consumedSlideIndexes: Set<number>;
}

function isTrueFalseOptions(options: string[]): boolean {
  if (options.length !== 2) {
    return false;
  }
  const normalized = options.map((opt) => opt.trim().toLowerCase());
  return (
    (normalized[0] === "verdadeiro" && normalized[1] === "falso") ||
    (normalized[0] === "falso" && normalized[1] === "verdadeiro") ||
    (normalized[0] === "v" && normalized[1] === "f")
  );
}

export function extractLayer1Structured(
  payload: CanonicalLessonPayload,
): Layer1Result {
  const completeQuestions: GameQuestion[] = [];
  const partialQuestions: PartialQuizCandidate[] = [];
  const consumedSlideIndexes = new Set<number>();

  for (const slide of payload.slides) {
    const structured = slide.structuredQuiz;
    if (!structured) {
      continue;
    }

    consumedSlideIndexes.add(slide.index);

    const mappedOptions: GameQuestionOption[] = structured.options
      .slice(0, 4)
      .map((text, idx) => ({
        id: OPTION_IDS[idx]!,
        text: text.trim(),
      }));

    const questionType = isTrueFalseOptions(structured.options)
      ? "true_false"
      : "multiple_choice";

    const bnccCode = resolveQuestionBnccCode(slide, payload.lesson.bnccCodes);
    const explanation = structured.explanation?.trim();

    if (
      structured.correctIndex !== undefined &&
      structured.correctIndex >= 0 &&
      structured.correctIndex < mappedOptions.length
    ) {
      const correctOptionId = OPTION_IDS[structured.correctIndex]!;
      completeQuestions.push({
        id: `q_s${slide.index}`,
        sourceSlideIndex: slide.index,
        type: questionType,
        prompt: structured.question.trim(),
        ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
        options: mappedOptions,
        correctOptionId,
        ...(explanation ? { explanation } : {}),
        ...(bnccCode ? { bnccCode } : {}),
        timeLimitSeconds: 30,
        points: 1000,
        confidence: "high",
      });
    } else {
      partialQuestions.push({
        sourceSlideIndex: slide.index,
        type: questionType,
        prompt: structured.question.trim(),
        options: mappedOptions,
        ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
        ...(bnccCode ? { bnccCode } : {}),
        ...(explanation ? { explanation } : {}),
      });
    }
  }

  return {
    completeQuestions,
    partialQuestions,
    consumedSlideIndexes,
  };
}
