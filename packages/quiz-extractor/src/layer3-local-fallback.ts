import {
  GameQuestionSchema,
  sanitizeText,
  type CanonicalLessonPayload,
  type GameQuestion,
  type OptionId,
} from "@lousa-viva/contracts";
import { resolveQuestionBnccCode } from "./bncc.js";
import {
  MAX_AI_OPTION_LENGTH,
  MAX_AI_PROMPT_LENGTH,
  type OpenQuestionCandidate,
} from "./types.js";

const OPTION_IDS: readonly OptionId[] = ["A", "B", "C", "D"];

interface SlideFact {
  slideIndex: number;
  topic: string;
  statement: string;
  imageUrl?: string;
  bnccCode?: string;
}

function clampText(text: string, maxLength: number): string {
  const cleaned = sanitizeText(text).replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  const budget = Math.max(1, maxLength - 1);
  const sliced = cleaned.slice(0, budget);
  const lastSpace = sliced.lastIndexOf(" ");
  const base =
    lastSpace >= Math.floor(budget * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trimEnd()}…`;
}

function extractSlideFacts(payload: CanonicalLessonPayload): SlideFact[] {
  const facts: SlideFact[] = [];
  const seenStatements = new Set<string>();

  for (const slide of payload.slides) {
    if (slide.kind === "answer_key") {
      continue;
    }

    const rawLines = [
      ...(slide.bulletPoints ?? []),
      ...(slide.bodyText ? slide.bodyText.split(/\r?\n/) : []),
    ]
      .map((line) => line.replace(/^[-•*]\s*/, "").replace(/\s+/g, " ").trim())
      .filter((line) => line.length >= 15 && !line.endsWith("?"));

    const candidateStatement = rawLines[0] ?? slide.bodyText?.trim() ?? "";
    const statement = clampText(candidateStatement, MAX_AI_OPTION_LENGTH);
    if (statement.length < 10) {
      continue;
    }

    const norm = statement.toLowerCase();
    if (seenStatements.has(norm)) {
      continue;
    }
    seenStatements.add(norm);

    const topic = clampText(
      slide.title?.trim() || payload.lesson.title,
      65,
    );
    const bnccCode = resolveQuestionBnccCode(slide, payload.lesson.bnccCodes);

    facts.push({
      slideIndex: slide.index,
      topic,
      statement,
      ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
      ...(bnccCode ? { bnccCode } : {}),
    });
  }

  return facts;
}

/**
 * Synthesizes playable `needs_review` questions directly from slide facts when
 * `GEMINI_API_KEY` is not configured in local/pilot environments.
 */
export function buildLocalFallbackQuestions(
  payload: CanonicalLessonPayload,
  openQuestions: OpenQuestionCandidate[],
  maxCount: number = 6,
): GameQuestion[] {
  const facts = extractSlideFacts(payload);
  const lessonBncc = payload.lesson.bnccCodes?.[0]?.trim().toUpperCase();
  const questions: GameQuestion[] = [];

  if (openQuestions.length > 0 && facts.length >= 4) {
    for (let i = 0; i < Math.min(openQuestions.length, maxCount); i += 1) {
      const openQ = openQuestions[i]!;
      const primaryFact = facts[i % facts.length]!;
      const distractors = facts
        .filter((_, idx) => idx !== i % facts.length)
        .slice(0, 3);

      const correctSlot = i % 4;
      const orderedTexts: string[] = [];
      let dIdx = 0;
      for (let slot = 0; slot < 4; slot += 1) {
        if (slot === correctSlot) {
          orderedTexts.push(primaryFact.statement);
        } else {
          orderedTexts.push(
            distractors[dIdx]?.statement ??
              `Conceito alternativo não abordado no slide ${openQ.sourceSlideIndex}`,
          );
          dIdx += 1;
        }
      }

      const correctOptionId = OPTION_IDS[correctSlot]!;
      questions.push(
        GameQuestionSchema.parse({
          id: `q_local_open_${openQ.sourceSlideIndex}_${i + 1}`,
          sourceSlideIndex: openQ.sourceSlideIndex,
          type: "multiple_choice",
          prompt: clampText(openQ.prompt, MAX_AI_PROMPT_LENGTH),
          ...(openQ.imageUrl ? { imageUrl: openQ.imageUrl } : {}),
          options: orderedTexts.map((text, idx) => ({
            id: OPTION_IDS[idx]!,
            text: clampText(text, MAX_AI_OPTION_LENGTH),
          })),
          correctOptionId,
          explanation:
            "Alternativas montadas localmente a partir dos slides (revise o gabarito no Lobby ou configure GEMINI_API_KEY).",
          ...(openQ.bnccCode ?? lessonBncc
            ? { bnccCode: openQ.bnccCode ?? lessonBncc }
            : {}),
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "needs_review",
        }),
      );
    }
    return questions;
  }

  if (facts.length >= 4) {
    const target = Math.min(maxCount, facts.length);
    for (let i = 0; i < target; i += 1) {
      const targetFact = facts[i]!;
      const distractors: string[] = [];
      for (let offset = 1; offset < facts.length && distractors.length < 3; offset += 1) {
        const candidate = facts[(i + offset) % facts.length]!;
        if (candidate.statement !== targetFact.statement) {
          distractors.push(candidate.statement);
        }
      }
      if (distractors.length < 3) {
        continue;
      }

      const correctSlot = i % 4;
      const orderedTexts: string[] = [];
      let dIdx = 0;
      for (let slot = 0; slot < 4; slot += 1) {
        if (slot === correctSlot) {
          orderedTexts.push(targetFact.statement);
        } else {
          orderedTexts.push(distractors[dIdx]!);
          dIdx += 1;
        }
      }

      const rawPrompt =
        targetFact.topic &&
        targetFact.topic.toLowerCase() !== payload.lesson.title.trim().toLowerCase()
          ? `Na aula "${clampText(payload.lesson.title, 55)}", o que foi destacado em "${targetFact.topic}"?`
          : `Qual afirmação está de acordo com o conteúdo apresentado no Slide ${targetFact.slideIndex}?`;

      questions.push(
        GameQuestionSchema.parse({
          id: `q_local_s${targetFact.slideIndex}_${i + 1}`,
          sourceSlideIndex: targetFact.slideIndex,
          type: "multiple_choice",
          prompt: clampText(rawPrompt, MAX_AI_PROMPT_LENGTH),
          ...(targetFact.imageUrl ? { imageUrl: targetFact.imageUrl } : {}),
          options: orderedTexts.map((text, idx) => ({
            id: OPTION_IDS[idx]!,
            text: clampText(text, MAX_AI_OPTION_LENGTH),
          })),
          correctOptionId: OPTION_IDS[correctSlot]!,
          explanation: `Trecho extraído do Slide ${targetFact.slideIndex}. Revise no Lobby se desejar ajustar.`,
          ...(targetFact.bnccCode ?? lessonBncc
            ? { bnccCode: targetFact.bnccCode ?? lessonBncc }
            : {}),
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "needs_review",
        }),
      );
    }

    if (questions.length > 0) {
      return questions;
    }
  }

  // Minimal 1–3 slide lesson fallback -> True/False statements directly from available facts or open questions
  const tfSources =
    facts.length > 0
      ? facts.map((f) => ({
          slideIndex: f.slideIndex,
          prompt: `Julgue a afirmação da aula: "${f.statement}"`,
          imageUrl: f.imageUrl,
          bnccCode: f.bnccCode ?? lessonBncc,
        }))
      : openQuestions.map((oq) => ({
          slideIndex: oq.sourceSlideIndex,
          prompt: oq.prompt,
          imageUrl: oq.imageUrl,
          bnccCode: oq.bnccCode ?? lessonBncc,
        }));

  for (let i = 0; i < Math.min(tfSources.length, maxCount); i += 1) {
    const src = tfSources[i]!;
    questions.push(
      GameQuestionSchema.parse({
        id: `q_local_tf_${src.slideIndex}_${i + 1}`,
        sourceSlideIndex: src.slideIndex,
        type: "true_false",
        prompt: clampText(src.prompt, MAX_AI_PROMPT_LENGTH),
        ...(src.imageUrl ? { imageUrl: src.imageUrl } : {}),
        options: [
          { id: "A", text: "Verdadeiro" },
          { id: "B", text: "Falso" },
        ],
        correctOptionId: "A",
        explanation:
          "Questão gerada localmente a partir do slide (confira o gabarito no botão Revisar Perguntas).",
        ...(src.bnccCode ? { bnccCode: src.bnccCode } : {}),
        timeLimitSeconds: 30,
        points: 1000,
        confidence: "needs_review",
      }),
    );
  }

  return questions;
}
