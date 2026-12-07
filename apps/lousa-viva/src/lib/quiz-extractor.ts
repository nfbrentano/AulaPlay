import {
  GeminiMultimodalSlideExtractor,
  QuizExtractor,
} from "@lousa-viva/quiz-extractor";
import { getSessionStore } from "./session-store";

export function getQuizExtractor(): QuizExtractor {
  return new QuizExtractor({
    sessionStore: getSessionStore(),
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
  });
}

export function getMultimodalSlideExtractor(): GeminiMultimodalSlideExtractor {
  return new GeminiMultimodalSlideExtractor({
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
  });
}
