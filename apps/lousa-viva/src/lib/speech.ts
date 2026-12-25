import type { ContentLanguage } from "@lousa-viva/contracts";
import type { SpeechSegment } from "@/lib/speech-text";

export type SpeechRate = "normal" | "slow";

export type SpeechEndReason = "done" | "stopped" | "error" | "blocked";

export type VoiceStatus = "local" | "online" | "none";

export const SEGMENT_START_TIMEOUT_MS = 3_000;

const RATE: Record<SpeechRate, number> = { normal: 1, slow: 0.7 };

/** How long a segment may run before the voice is considered stuck. */
export function segmentTimeoutMs(text: string): number {
  return 5_000 + Math.ceil(text.length / 5) * 1_000;
}

function synth(): SpeechSynthesis | null {
  if (typeof window === "undefined") return null;
  if (typeof window.SpeechSynthesisUtterance !== "function") return null;
  return window.speechSynthesis ?? null;
}

export function isSpeechSupported(): boolean {
  return synth() !== null;
}

export function listVoices(): SpeechSynthesisVoice[] {
  return synth()?.getVoices() ?? [];
}

export function subscribeVoices(listener: () => void): () => void {
  const speech = synth();
  if (!speech?.addEventListener) return () => {};
  speech.addEventListener("voiceschanged", listener);
  return () => speech.removeEventListener("voiceschanged", listener);
}

const PREFERRED_REGION: Record<ContentLanguage, string> = {
  pt: "pt-br",
  en: "en-us",
  es: "es-es",
  fr: "fr-fr",
};

function normalizedTag(voice: SpeechSynthesisVoice): string {
  return voice.lang.toLowerCase().replace("_", "-");
}

// Apple's synthetic character voices are listed first and are hard to follow.
const HARD_TO_FOLLOW = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

/** Installed voices win over online ones; then clarity and the usual region. */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  language: ContentLanguage,
  allowOnline: boolean,
): SpeechSynthesisVoice | null {
  const score = (voice: SpeechSynthesisVoice) =>
    (voice.localService ? 8 : 0) +
    (HARD_TO_FOLLOW.test(voice.name) ? 0 : 4) +
    (normalizedTag(voice) === PREFERRED_REGION[language] ? 2 : 0) +
    (voice.default ? 1 : 0);
  return (
    voices
      .filter((voice) => normalizedTag(voice).split("-")[0] === language)
      .filter((voice) => allowOnline || voice.localService)
      .sort((a, b) => score(b) - score(a))[0] ?? null
  );
}

export function voiceStatus(
  voices: readonly SpeechSynthesisVoice[],
  language: ContentLanguage,
): VoiceStatus {
  if (pickVoice(voices, language, false)) return "local";
  return pickVoice(voices, language, true) ? "online" : "none";
}

interface ActiveReading {
  finish: (reason: SpeechEndReason) => void;
}

// One reading per device: a new one always ends the previous one.
let active: ActiveReading | null = null;
const listeners = new Set<() => void>();
// Chrome may never fire `end` for an utterance that was garbage collected.
let currentUtterance: SpeechSynthesisUtterance | null = null;

export function subscribeReading(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function stopSpeaking(): void {
  active?.finish("stopped");
}

export interface SpeakOptions {
  rate: SpeechRate;
  allowOnline: boolean;
  onEnd?: (reason: SpeechEndReason) => void;
}

/**
 * Reads the segments in order. Returns the handle of this reading, or null
 * when nothing can be read. `onEnd` always runs exactly once.
 */
export function speak(
  segments: readonly SpeechSegment[],
  options: SpeakOptions,
): { stop: () => void } | null {
  const speech = synth();
  if (!speech || segments.length === 0) return null;
  const voices = listVoices();
  const queue = segments.map((item) => ({
    ...item,
    voice: pickVoice(voices, item.language, options.allowOnline),
  }));
  if (queue.some((item) => !item.voice)) return null;

  stopSpeaking();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  let anyStarted = false;

  const reading: ActiveReading = {
    finish(reason) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (active === reading) active = null;
      currentUtterance = null;
      if (reason !== "done") speech.cancel();
      listeners.forEach((listener) => listener());
      options.onEnd?.(reason);
    },
  };

  const next = (index: number) => {
    if (finished) return;
    const item = queue[index];
    if (!item) {
      reading.finish("done");
      return;
    }
    const utterance = new window.SpeechSynthesisUtterance(item.text);
    utterance.voice = item.voice;
    utterance.lang = item.voice!.lang;
    utterance.rate = RATE[options.rate];
    const arm = (ms: number, reason: SpeechEndReason) => {
      clearTimeout(timer);
      timer = setTimeout(() => reading.finish(reason), ms);
    };
    utterance.onstart = () => {
      if (finished) return;
      anyStarted = true;
      arm(segmentTimeoutMs(item.text), "error");
    };
    utterance.onend = () => {
      if (!finished && currentUtterance === utterance) next(index + 1);
    };
    utterance.onerror = (event) => {
      if (finished || currentUtterance !== utterance) return;
      reading.finish(event.error === "not-allowed" ? "blocked" : "error");
    };
    currentUtterance = utterance;
    // Silence with no event at all is how some browsers block speech.
    arm(SEGMENT_START_TIMEOUT_MS, anyStarted ? "error" : "blocked");
    speech.speak(utterance);
  };

  active = reading;
  listeners.forEach((listener) => listener());
  next(0);
  return { stop: () => reading.finish("stopped") };
}
