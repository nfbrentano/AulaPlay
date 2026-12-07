import type {
  CanonicalLessonPayload,
  CanonicalSlide,
  GameQuestion,
  GameQuestionOption,
  OptionId,
} from "@lousa-viva/contracts";
import { resolveQuestionBnccCode } from "./bncc.js";
import type { OpenQuestionCandidate, PartialQuizCandidate } from "./types.js";

const OPTION_IDS: readonly OptionId[] = ["A", "B", "C", "D"];

const OPTION_LINE_PATTERN =
  /^\s*(?:\(([A-Da-d])\)|([A-Da-d])(?:[).]| ?[:\-–—]))\s+(.+)$/;

const INLINE_KEY_LINE_PATTERN =
  /^\s*(?:gabarito(?:\s+oficial)?|resposta\s+correta|resposta)\s*[:\-–—]?\s*(.+)$/i;

const TRAILING_INLINE_KEY_PATTERN =
  /^(.*?)\s+(?:gabarito(?:\s+oficial)?|resposta\s+correta)\s*[:\-–—]\s*([A-Da-d]|verdadeiro|falso)\b(?:\s*(?:[—–\-:]|\.)\s*(.+))?$/i;

const ANSWER_KEY_HEADER_PATTERN =
  /\b(?:gabarito|respostas?(?:\s+(?:corretas?|das?\s+(?:quest[õo]es|atividades)|dos?\s+exerc[íi]cios|finais?))?|chave\s+de\s+respostas?|corre[çc][ãa]o)\b/i;

const TRUE_FALSE_MARKER_PATTERN =
  /\b(?:verdadeiro\s+ou\s+falso|v\s*\/\s*f|v\s+ou\s+f)\b/i;

const QUESTION_MARKER_PATTERN =
  /\b(?:quest[ãa]o|pergunta|desafio)\b|\?/i;

const QUESTION_NUMBER_PATTERN =
  /\b(?:quest[ãa]o|pergunta)\s*(?:n[°º.]?\s*)?(\d+)\b/i;

interface ParsedAnswer {
  token: string;
  explanation?: string;
}

export interface Layer2Result {
  completeQuestions: GameQuestion[];
  partialQuestions: PartialQuizCandidate[];
  openQuestions: OpenQuestionCandidate[];
}

function getSlideLines(slide: CanonicalSlide): string[] {
  const lines: string[] = [];
  const pushUnique = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      return;
    }
    const normalized = trimmed.replace(/\s+/g, " ").toLowerCase();
    const prev = lines[lines.length - 1]?.replace(/\s+/g, " ").toLowerCase();
    if (normalized === prev) {
      return;
    }
    lines.push(trimmed);
  };

  if (slide.title?.trim()) {
    pushUnique(slide.title);
  }
  if (slide.bodyText?.trim()) {
    for (const line of slide.bodyText.split(/\r?\n/)) {
      pushUnique(line);
    }
  }
  const existingSet = new Set(
    lines.map((item) => item.replace(/\s+/g, " ").toLowerCase()),
  );
  if (slide.bulletPoints) {
    for (const bullet of slide.bulletPoints) {
      const trimmed = bullet.trim();
      const norm = trimmed.replace(/\s+/g, " ").toLowerCase();
      if (trimmed && !existingSet.has(norm)) {
        existingSet.add(norm);
        lines.push(trimmed);
      }
    }
  }
  return lines;
}

function expandInlineOptions(line: string): string[] {
  // Split lines such as "A) Terra B) Marte C) Vênus D) Júpiter"
  const inlineMatches = [
    ...line.matchAll(/(?:^|\s)(?:\(([A-Da-d])\)|([A-Da-d])(?:[).]| [:–—-]))\s+/g),
  ];
  if (inlineMatches.length < 2) {
    return [line];
  }

  const segments: string[] = [];
  const firstIndex = inlineMatches[0]!.index ?? 0;
  if (firstIndex > 0) {
    const prefix = line.slice(0, firstIndex).trim();
    if (prefix) {
      segments.push(prefix);
    }
  }

  for (let i = 0; i < inlineMatches.length; i += 1) {
    const start = inlineMatches[i]!.index ?? 0;
    const end =
      i + 1 < inlineMatches.length
        ? (inlineMatches[i + 1]!.index ?? line.length)
        : line.length;
    const part = line.slice(start, end).trim();
    if (part) {
      segments.push(part);
    }
  }
  return segments;
}

function countLabeledOptions(lines: string[]): number {
  const found = new Set<string>();
  for (const rawLine of lines) {
    for (const line of expandInlineOptions(rawLine)) {
      const match = line.match(OPTION_LINE_PATTERN);
      if (match) {
        const letter = (match[1] ?? match[2] ?? "").toUpperCase();
        if (letter) {
          found.add(letter);
        }
      }
    }
  }
  return found.size;
}

function parseSingleAnswerText(rawText: string): ParsedAnswer | null {
  const cleaned = rawText
    .replace(/^(?:gabarito(?:\s+oficial)?|resposta\s+correta|resposta)\s*[:-]?\s*/i, "")
    .trim();
  if (!cleaned) {
    return null;
  }

  const tfMatch = cleaned.match(
    /^(verdadeiro|falso|v|f)\b(?:\s*(?:[—–\-:]|\.)\s*(.+))?$/i,
  );
  if (tfMatch) {
    return {
      token: tfMatch[1]!.toUpperCase(),
      ...(tfMatch[2]?.trim() ? { explanation: tfMatch[2].trim() } : {}),
    };
  }

  const letterMatch = cleaned.match(
    /^(?:alternativa\s+|letra\s+)?\(?([A-Da-d])\)?(?:\b|\))(?:\s*(?:[—–\-:.]|\))\s*(.+))?$/i,
  );
  if (letterMatch) {
    return {
      token: letterMatch[1]!.toUpperCase(),
      ...(letterMatch[2]?.trim() ? { explanation: letterMatch[2].trim() } : {}),
    };
  }

  return null;
}

function parseConsolidatedKeyPairs(
  lines: string[],
): Map<number, ParsedAnswer> {
  const map = new Map<number, ParsedAnswer>();
  const joined = lines.join("\n");

  const pairRegex =
    /(?:quest[ãa]o\s*(?:n[°º.]?\s*)?)?(\d{1,2})\s*[-:.)]\s*(?:(?:letra|alternativa)\s+)?\(?([A-Da-d]|verdadeiro|falso)\)?(?:\b|\))(?:\s*(?:[—–\-:]|\.)\s*([^\n,;]+))?/gi;

  for (const match of joined.matchAll(pairRegex)) {
    const qNum = Number.parseInt(match[1]!, 10);
    const token = match[2]!.toUpperCase();
    const explanation = match[3]?.trim();
    if (Number.isInteger(qNum) && qNum >= 1 && !map.has(qNum)) {
      map.set(qNum, {
        token,
        ...(explanation ? { explanation } : {}),
      });
    }
  }
  return map;
}

function isAnswerKeySlide(slide: CanonicalSlide, lines: string[]): boolean {
  if (slide.kind === "answer_key") {
    return true;
  }
  if (lines.length === 0) {
    return false;
  }
  const fullText = lines.join("\n");
  if (!ANSWER_KEY_HEADER_PATTERN.test(fullText)) {
    return false;
  }
  const headerText = lines.slice(0, 2).join("\n");
  if (
    ANSWER_KEY_HEADER_PATTERN.test(headerText) &&
    parseConsolidatedKeyPairs(lines).size >= 2
  ) {
    return true;
  }
  return countLabeledOptions(lines) < 2;
}

function resolveOptionIdFromToken(
  token: string,
  type: "multiple_choice" | "true_false",
  options: GameQuestionOption[],
): OptionId | undefined {
  const upper = token.trim().toUpperCase();
  if (type === "true_false") {
    if (upper === "V" || upper === "VERDADEIRO" || upper === "TRUE" || upper === "A") {
      return "A";
    }
    if (upper === "F" || upper === "FALSO" || upper === "FALSE" || upper === "B") {
      return "B";
    }
    return undefined;
  }

  if (upper === "A" || upper === "B" || upper === "C" || upper === "D") {
    return options.some((opt) => opt.id === upper) ? upper : undefined;
  }
  return undefined;
}

function stripQuestionHeadingPrefix(line: string): string {
  return line
    .replace(/^(?:quest[ãa]o|pergunta)\s*(?:n[°º.]?\s*)?\d*\s*[:\-–—.)]?\s*/i, "")
    .trim();
}

function buildPromptText(promptLines: string[]): string {
  if (promptLines.length === 0) {
    return "";
  }
  const cleanedLines: string[] = [];
  for (let i = 0; i < promptLines.length; i += 1) {
    const line = promptLines[i]!;
    if (i === 0 && promptLines.length > 1) {
      const withoutPrefix = stripQuestionHeadingPrefix(line);
      if (withoutPrefix) {
        cleanedLines.push(withoutPrefix);
      }
    } else if (i === 0) {
      const withoutPrefix = stripQuestionHeadingPrefix(line);
      cleanedLines.push(withoutPrefix || line);
    } else {
      cleanedLines.push(line);
    }
  }
  return cleanedLines.join(" ").replace(/\s+/g, " ").trim();
}

interface ParsedSlideQuiz {
  slide: CanonicalSlide;
  explicitNumber?: number;
  prompt: string;
  type: "multiple_choice" | "true_false";
  options: GameQuestionOption[];
  inlineAnswer?: ParsedAnswer;
}

function parseQuizSlide(slide: CanonicalSlide, lines: string[]): ParsedSlideQuiz {
  const promptLines: string[] = [];
  const optionsById = new Map<OptionId, string>();
  let inlineAnswer: ParsedAnswer | undefined;
  let explicitNumber: number | undefined;

  for (const rawLine of lines) {
    const numMatch = rawLine.match(QUESTION_NUMBER_PATTERN);
    if (numMatch && explicitNumber === undefined) {
      explicitNumber = Number.parseInt(numMatch[1]!, 10);
    }

    for (const segment of expandInlineOptions(rawLine)) {
      const keyLineMatch = segment.match(INLINE_KEY_LINE_PATTERN);
      if (keyLineMatch && optionsById.size >= 1) {
        const parsedInline = parseSingleAnswerText(segment);
        if (parsedInline) {
          inlineAnswer = parsedInline;
          continue;
        }
      }

      const inlineOnlyKey = segment.match(INLINE_KEY_LINE_PATTERN);
      if (
        inlineOnlyKey &&
        TRUE_FALSE_MARKER_PATTERN.test(lines.join(" ")) &&
        !TRUE_FALSE_MARKER_PATTERN.test(segment)
      ) {
        const parsedInline = parseSingleAnswerText(segment);
        if (parsedInline) {
          inlineAnswer = parsedInline;
          continue;
        }
      }

      const optMatch = segment.match(OPTION_LINE_PATTERN);
      if (optMatch) {
        const id = (optMatch[1] ?? optMatch[2] ?? "").toUpperCase() as OptionId;
        let text = optMatch[3]?.trim() ?? "";
        const trailingKeyMatch = text.match(TRAILING_INLINE_KEY_PATTERN);
        if (trailingKeyMatch?.[1]?.trim() && trailingKeyMatch[2]) {
          text = trailingKeyMatch[1].trim();
          inlineAnswer = {
            token: trailingKeyMatch[2].toUpperCase(),
            ...(trailingKeyMatch[3]?.trim()
              ? { explanation: trailingKeyMatch[3].trim() }
              : {}),
          };
        }
        if (OPTION_IDS.includes(id) && text) {
          optionsById.set(id, text);
          continue;
        }
      }

      if (optionsById.size === 0) {
        promptLines.push(segment);
      } else {
        const parsedTrailingKey = parseSingleAnswerText(segment);
        if (parsedTrailingKey && INLINE_KEY_LINE_PATTERN.test(segment)) {
          inlineAnswer = parsedTrailingKey;
        }
      }
    }
  }

  const fullText = lines.join(" ");
  const hasTrueFalseMarker = TRUE_FALSE_MARKER_PATTERN.test(fullText);

  let options: GameQuestionOption[] = OPTION_IDS.filter((id) =>
    optionsById.has(id),
  ).map((id) => ({
    id,
    text: optionsById.get(id)!,
  }));

  let type: "multiple_choice" | "true_false" = "multiple_choice";

  if (
    hasTrueFalseMarker &&
    (options.length === 0 ||
      (options.length === 2 &&
        options[0]!.text.toLowerCase().startsWith("verdadeir") &&
        options[1]!.text.toLowerCase().startsWith("fals")))
  ) {
    type = "true_false";
    options = [
      { id: "A", text: "Verdadeiro" },
      { id: "B", text: "Falso" },
    ];
  } else if (
    options.length === 2 &&
    options[0]!.text.toLowerCase() === "verdadeiro" &&
    options[1]!.text.toLowerCase() === "falso"
  ) {
    type = "true_false";
  }

  const prompt = buildPromptText(promptLines)
    .replace(/^(?:verdadeiro\s+ou\s+falso\s*[?:.\-–—]*\s*)/i, (match, offset) =>
      offset === 0 && promptLines.join(" ").trim().length > match.trim().length + 5
        ? ""
        : match,
    )
    .trim();

  return {
    slide,
    ...(explicitNumber !== undefined ? { explicitNumber } : {}),
    prompt: prompt || buildPromptText(promptLines),
    type,
    options,
    ...(inlineAnswer ? { inlineAnswer } : {}),
  };
}

export function extractLayer2Heuristic(
  payload: CanonicalLessonPayload,
  consumedSlideIndexes: Set<number>,
): Layer2Result {
  const totalSlides = payload.slides.length;
  const finalThirdStartIndex =
    totalSlides >= 6 ? Math.ceil((totalSlides * 2) / 3) : 1;

  const slideLinesMap = new Map<number, string[]>();
  const answerKeySlideIndexes = new Set<number>();
  const singleSlideKeys = new Map<number, ParsedAnswer>();
  const consolidatedKeys = new Map<number, ParsedAnswer>();

  for (const slide of payload.slides) {
    if (consumedSlideIndexes.has(slide.index)) {
      continue;
    }
    const lines = getSlideLines(slide);
    slideLinesMap.set(slide.index, lines);

    if (isAnswerKeySlide(slide, lines)) {
      answerKeySlideIndexes.add(slide.index);
      const consolidated = parseConsolidatedKeyPairs(lines);
      if (consolidated.size >= 2) {
        for (const [qNum, ans] of consolidated.entries()) {
          if (!consolidatedKeys.has(qNum)) {
            consolidatedKeys.set(qNum, ans);
          }
        }
      } else {
        for (const line of lines) {
          const single = parseSingleAnswerText(line);
          if (single) {
            singleSlideKeys.set(slide.index, single);
            break;
          }
        }
        if (consolidated.size === 1 && !singleSlideKeys.has(slide.index)) {
          const onlyEntry = consolidated.entries().next().value;
          if (onlyEntry) {
            singleSlideKeys.set(slide.index, onlyEntry[1]);
          }
        }
      }
    }
  }

  const candidateSlides = payload.slides.filter((slide) => {
    if (consumedSlideIndexes.has(slide.index)) {
      return false;
    }
    if (answerKeySlideIndexes.has(slide.index)) {
      return false;
    }
    const lines = slideLinesMap.get(slide.index) ?? [];
    if (lines.length === 0) {
      return false;
    }
    const joined = lines.join("\n");
    const optionCount = countLabeledOptions(lines);
    const hasTf = TRUE_FALSE_MARKER_PATTERN.test(joined);
    const inFinalThird = slide.index >= finalThirdStartIndex;
    const hasExplicitMarker = QUESTION_MARKER_PATTERN.test(joined);

    if (slide.kind === "quiz") {
      return true;
    }
    if (optionCount >= 2 || hasTf) {
      return true;
    }
    if (inFinalThird && hasExplicitMarker) {
      return true;
    }
    if (QUESTION_NUMBER_PATTERN.test(joined)) {
      return true;
    }
    return false;
  });

  const completeQuestions: GameQuestion[] = [];
  const partialQuestions: PartialQuizCandidate[] = [];
  const openQuestions: OpenQuestionCandidate[] = [];

  let sequentialQuestionCounter = 0;

  for (const slide of candidateSlides) {
    const lines = slideLinesMap.get(slide.index) ?? [];
    const parsed = parseQuizSlide(slide, lines);
    if (!parsed.prompt) {
      continue;
    }

    const bnccCode = resolveQuestionBnccCode(slide, payload.lesson.bnccCodes);

    if (parsed.options.length < 2) {
      openQuestions.push({
        sourceSlideIndex: slide.index,
        prompt: parsed.prompt,
        ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
        ...(bnccCode ? { bnccCode } : {}),
      });
      continue;
    }

    sequentialQuestionCounter += 1;

    const interleavedKey = singleSlideKeys.get(slide.index + 1);
    const consolidatedKey =
      (parsed.explicitNumber !== undefined
        ? consolidatedKeys.get(parsed.explicitNumber)
        : undefined) ?? consolidatedKeys.get(sequentialQuestionCounter);

    const matchedAnswer =
      parsed.inlineAnswer ?? interleavedKey ?? consolidatedKey;

    const correctOptionId = matchedAnswer
      ? resolveOptionIdFromToken(
          matchedAnswer.token,
          parsed.type,
          parsed.options,
        )
      : undefined;

    if (correctOptionId) {
      completeQuestions.push({
        id: `q_s${slide.index}`,
        sourceSlideIndex: slide.index,
        type: parsed.type,
        prompt: parsed.prompt,
        ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
        options: parsed.options,
        correctOptionId,
        ...(matchedAnswer?.explanation
          ? { explanation: matchedAnswer.explanation }
          : {}),
        ...(bnccCode ? { bnccCode } : {}),
        timeLimitSeconds: 30,
        points: 1000,
        confidence: "high",
      });
    } else {
      partialQuestions.push({
        sourceSlideIndex: slide.index,
        type: parsed.type,
        prompt: parsed.prompt,
        options: parsed.options,
        ...(slide.imageUrl ? { imageUrl: slide.imageUrl } : {}),
        ...(bnccCode ? { bnccCode } : {}),
      });
    }
  }

  return {
    completeQuestions,
    partialQuestions,
    openQuestions,
  };
}
