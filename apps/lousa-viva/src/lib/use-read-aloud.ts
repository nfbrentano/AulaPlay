"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ContentLanguage } from "@lousa-viva/contracts";
import { isSoundMuted, subscribeSound } from "@/lib/display-preferences";
import {
  isSpeechSupported,
  listVoices,
  speak,
  subscribeVoices,
  voiceStatus,
} from "@/lib/speech";
import {
  giveOnlineVoiceConsent,
  hasOnlineVoiceConsent,
  isAutoReadOn,
  loadSpeechRate,
  subscribeSpeechPreferences,
} from "@/lib/speech-preferences";
import type { SpeechSegment } from "@/lib/speech-text";

/** `teacher` may accept an online voice; a student never gets the question. */
export type OnlineVoicePolicy = "teacher" | "allowed" | "local_only";

export type ReadAloudAvailability =
  | "idle"
  | "loading"
  | "ready"
  | "needs_consent"
  | "unavailable";

const VOICES_WAIT_MS = 2_000;

export interface ReadAloud {
  availability: ReadAloudAvailability;
  /** Set when unavailable: the content language with no usable voice. */
  missingLanguage?: ContentLanguage;
  speaking: boolean;
  /** The browser refused to speak without a tap. */
  blocked: boolean;
  toggle: () => void;
  askingConsent: boolean;
  closeConsent: () => void;
  stop: () => void;
  acceptOnlineVoice: () => void;
}

export function useReadAloud(params: {
  segments: readonly SpeechSegment[];
  /** Identifies the question (or visible side); a change ends the reading. */
  contentKey: string;
  /** Set for content that may be read by itself, once. */
  autoKey: string | null;
  onlineVoice: OnlineVoicePolicy;
  enabled?: boolean;
}): ReadAloud {
  const {
    segments,
    contentKey,
    autoKey,
    onlineVoice,
    enabled = true,
  } = params;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [waited, setWaited] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [askingConsent, setAskingConsent] = useState(false);
  const consent = useSyncExternalStore(
    subscribeSpeechPreferences,
    hasOnlineVoiceConsent,
    () => false,
  );
  const autoRead = useSyncExternalStore(
    subscribeSpeechPreferences,
    isAutoReadOn,
    () => false,
  );
  const muted = useSyncExternalStore(subscribeSound, isSoundMuted, () => false);
  const handle = useRef<{ stop: () => void } | null>(null);
  const lastAutoKey = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
    setVoices(listVoices());
    const unsubscribe = subscribeVoices(() => setVoices(listVoices()));
    const timer = setTimeout(() => {
      setVoices(listVoices());
      setWaited(true);
    }, VOICES_WAIT_MS);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const allowOnline =
    onlineVoice === "allowed" || (onlineVoice === "teacher" && consent);

  let availability: ReadAloudAvailability = "idle";
  let missingLanguage: ContentLanguage | undefined;
  if (enabled && mounted && segments.length > 0) {
    if (!isSpeechSupported()) {
      availability = "unavailable";
      missingLanguage = segments[0]!.language;
    } else {
      availability = "ready";
      for (const { language } of segments) {
        const status = voiceStatus(voices, language);
        if (status === "local" || (status === "online" && allowOnline)) continue;
        if (status === "online" && onlineVoice === "teacher") {
          availability = "needs_consent";
          continue;
        }
        availability = voices.length === 0 && !waited ? "loading" : "unavailable";
        missingLanguage = language;
        break;
      }
    }
  }

  const stop = useCallback(() => handle.current?.stop(), []);

  const start = useCallback(
    (online: boolean) => {
      const next = speak(segments, {
        rate: loadSpeechRate(),
        allowOnline: online,
        onEnd: (reason) => {
          // A newer reading has already replaced the handle.
          if (handle.current !== next) return;
          handle.current = null;
          setSpeaking(false);
          setBlocked(reason === "blocked");
        },
      });
      if (!next) return;
      handle.current = next;
      setBlocked(false);
      setSpeaking(true);
    },
    [segments],
  );

  const toggle = useCallback(() => {
    if (handle.current) stop();
    else if (availability === "ready") start(allowOnline);
    else if (availability === "needs_consent") setAskingConsent(true);
  }, [allowOnline, availability, start, stop]);

  const acceptOnlineVoice = useCallback(() => {
    giveOnlineVoiceConsent();
    setAskingConsent(false);
    start(true);
  }, [start]);

  // New content, a hidden tab or leaving the screen ends the voice.
  useEffect(() => stop, [contentKey, enabled, stop]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stop);
    };
  }, [stop]);

  useEffect(() => {
    if (!autoRead || muted || !autoKey || availability !== "ready") return;
    if (lastAutoKey.current === autoKey) return;
    lastAutoKey.current = autoKey;
    start(allowOnline);
  }, [
    allowOnline,
    autoKey,
    autoRead,
    availability,
    muted,
    start,
  ]);

  // Muting also ends the reading in progress; "Listen" still works after it.
  useEffect(() => {
    if (muted) stop();
  }, [muted, stop]);

  return {
    availability,
    missingLanguage,
    speaking,
    blocked,
    toggle,
    askingConsent: askingConsent && availability === "needs_consent",
    closeConsent: () => setAskingConsent(false),
    stop,
    acceptOnlineVoice,
  };
}
