import type { ContentLanguage } from "@lousa-viva/contracts";
import {
  DEFAULT_CONTENT_LANGUAGE,
  type DeckLanguages,
} from "./content-language";
import {
  getAnagramState,
  getFlashCardsState,
  getMemoryBoard,
  getSpeakingState,
  getTugOfWarState,
  getUnjumbleState,
  tokenizeUnjumbleSentence,
  type EditableDeckQuestion,
  type MatchState,
} from "./game-engine";
import { questionSegments, textSegments, type SpeechSegment } from "./speech-text";

export interface ReadAloudContent {
  segments: SpeechSegment[];
  /** Changes end the reading: new question, answer, reveal or pause. */
  contentKey: string;
  /** Identifies a question that may be read by itself, once. */
  autoKey: string | null;
}

const NOTHING: ReadAloudContent = {
  segments: [],
  contentKey: "none",
  autoKey: null,
};

export function languagesOf(source: DeckLanguages): {
  language: ContentLanguage;
  optionsLanguage: ContentLanguage;
} {
  const language = source.language ?? DEFAULT_CONTENT_LANGUAGE;
  return { language, optionsLanguage: source.optionsLanguage ?? language };
}

/** The answer in words; the card games show this instead of a letter. */
function cardAnswer(question: EditableDeckQuestion): string {
  return (
    question.targetAnswer?.trim() ||
    question.targetSentence?.trim() ||
    question.options.find((o) => o.id === question.correctOptionId)?.text ||
    ""
  );
}

/** Only what the board is showing: never the answer before it is revealed. */
export function boardReadAloudContent(
  state: MatchState,
  question: EditableDeckQuestion,
  screen: {
    isOpenBoxGrid: boolean;
    isWheelSpinScreen: boolean;
    /** Set when the sentence itself is the answer and stays hidden. */
    instruction?: { text: string; language: ContentLanguage };
  },
): ReadAloudContent {
  const revealed = state.phase === "REVEAL_ANSWER";
  if (state.phase !== "QUESTION_ACTIVE" && !revealed) return NOTHING;
  if (screen.isOpenBoxGrid || screen.isWheelSpinScreen) return NOTHING;

  const { language, optionsLanguage } = languagesOf(state);
  const paused = Boolean(state.paused);
  const content = (
    segments: SpeechSegment[],
    visible: string,
    autoKey: string | null,
  ): ReadAloudContent => ({
    segments,
    contentKey: `${state.phase}:${question.id}:${paused}:${visible}`,
    autoKey: paused || revealed ? null : autoKey,
  });

  if (state.dynamic === "memory_game") {
    const board = getMemoryBoard(state);
    const open = board?.flippedCardIds ?? [];
    return {
      segments: open.flatMap((id) => {
        const card = board?.cards.find((c) => c.id === id);
        return card
          ? textSegments(
              [card.text],
              card.face === "question" ? language : optionsLanguage,
            )
          : [];
      }),
      contentKey: `memory:${open.join(",")}:${paused}`,
      autoKey: null,
    };
  }

  if (state.dynamic === "flash_cards") {
    const cards = getFlashCardsState(state);
    if (!cards) return NOTHING;
    const promptVisible = cards.invertSides === cards.isFlipped;
    return content(
      [
        ...(promptVisible
          ? textSegments([question.prompt], language)
          : textSegments([cardAnswer(question)], optionsLanguage)),
        ...(cards.isFlipped
          ? textSegments([question.explanation], language)
          : []),
      ],
      String(cards.isFlipped),
      cards.isFlipped ? null : question.id,
    );
  }

  if (state.dynamic === "speaking_cards") {
    const flipped = Boolean(getSpeakingState(state)?.cardFlipped);
    return content(
      [
        ...textSegments([question.prompt], language),
        ...(flipped
          ? [
              ...textSegments([cardAnswer(question)], optionsLanguage),
              ...textSegments([question.explanation], language),
            ]
          : []),
      ],
      String(flipped),
      flipped ? null : question.id,
    );
  }

  const unjumble =
    state.dynamic === "unjumble" ? getUnjumbleState(state) : null;
  const anagram = state.dynamic === "anagram" ? getAnagramState(state) : null;

  if (revealed) {
    const answer = anagram
      ? anagram.targetText
      : unjumble
        ? tokenizeUnjumbleSentence(unjumble.targetSentence).join(" ")
        : `${question.correctOptionId}. ${
            question.options.find((o) => o.id === question.correctOptionId)
              ?.text ?? ""
          }`;
    return content(
      [
        ...textSegments([answer], optionsLanguage),
        ...textSegments([question.explanation], language),
      ],
      "answer",
      null,
    );
  }

  const answered = JSON.stringify([state.selections, getTugOfWarState(state)]);
  const segments = screen.instruction
    ? textSegments([screen.instruction.text], screen.instruction.language)
    : questionSegments({
        prompt: question.prompt,
        // Anagram and sentence games have no options on screen.
        options: anagram || unjumble ? [] : question.options,
        eliminatedOptionIds: state.eliminatedOptionIds,
        language,
        optionsLanguage,
      });
  return content(segments, answered, question.id);
}

/** QR room screens (phone and teacher). `reveal` only once it is on screen. */
export function liveReadAloudContent(params: {
  question:
    | (DeckLanguages & {
        id: string;
        prompt: string;
        options: ReadonlyArray<{ id: string; text: string }>;
      })
    | null
    | undefined;
  /** The question itself is on screen and still open. */
  open: boolean;
  reveal?: { correctOptionId: string; explanation?: string } | null;
  /** The student's own answer: choosing one ends the reading. */
  answer?: string | null;
}): ReadAloudContent {
  const { question, open, reveal, answer } = params;
  if (!question || (!open && !reveal)) return NOTHING;
  const { language, optionsLanguage } = languagesOf(question);
  const contentKey = `${question.id}:${reveal ? "reveal" : (answer ?? "open")}`;

  if (reveal) {
    const correct = question.options.find((o) => o.id === reveal.correctOptionId);
    return {
      segments: [
        ...textSegments(
          [`${reveal.correctOptionId}. ${correct?.text ?? ""}`],
          optionsLanguage,
        ),
        ...textSegments([reveal.explanation], language),
      ],
      contentKey,
      autoKey: null,
    };
  }

  return {
    segments: questionSegments({
      prompt: question.prompt,
      options: question.options,
      language,
      optionsLanguage,
    }),
    contentKey,
    autoKey: answer ? null : question.id,
  };
}
