import type { SpeechRate } from "@/lib/speech";

export const AUTO_READ_STORAGE_KEY = "lousa:speech-auto";
export const RATE_STORAGE_KEY = "lousa:speech-rate";
export const ONLINE_VOICE_STORAGE_KEY = "lousa:speech-online-ok";

// Session values win, so a blocked localStorage still works.
const session = new Map<string, string>();
const listeners = new Set<() => void>();

function read(key: string): string | null {
  const kept = session.get(key);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  session.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Kept in memory for this session
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSpeechPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const isAutoReadOn = (): boolean => read(AUTO_READ_STORAGE_KEY) === "on";
export const setAutoRead = (on: boolean): void =>
  write(AUTO_READ_STORAGE_KEY, on ? "on" : "off");

export const loadSpeechRate = (): SpeechRate =>
  read(RATE_STORAGE_KEY) === "slow" ? "slow" : "normal";
export const saveSpeechRate = (rate: SpeechRate): void =>
  write(RATE_STORAGE_KEY, rate);

/** The teacher's own agreement, on this device, to use an online voice. */
export const hasOnlineVoiceConsent = (): boolean =>
  read(ONLINE_VOICE_STORAGE_KEY) === "yes";
export const giveOnlineVoiceConsent = (): void =>
  write(ONLINE_VOICE_STORAGE_KEY, "yes");
