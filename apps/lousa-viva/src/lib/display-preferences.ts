import {
  loadAudioMutedPreference,
  saveAudioMutedPreference,
} from "@/lib/match-storage";

export type MotionPreference = "auto" | "reduced";

export const MOTION_STORAGE_KEY = "lousa:motion";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

// Session values: they win over storage, so a blocked localStorage still works.
let sessionMotion: MotionPreference | null = null;
let sessionMuted: boolean | null = null;
const soundListeners = new Set<() => void>();

export function loadMotionPreference(): MotionPreference {
  if (sessionMotion) return sessionMotion;
  try {
    return window.localStorage.getItem(MOTION_STORAGE_KEY) === "reduced"
      ? "reduced"
      : "auto";
  } catch {
    return "auto";
  }
}

/** True when the user chose reduced motion, or the system asks for it. */
export function isReducedMotion(): boolean {
  if (loadMotionPreference() === "reduced") return true;
  try {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  } catch {
    return false;
  }
}

export function applyMotionToDom(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (isReducedMotion()) root.setAttribute("data-motion", "reduced");
  else root.removeAttribute("data-motion");
}

export function saveMotionPreference(preference: MotionPreference): void {
  sessionMotion = preference;
  try {
    window.localStorage.setItem(MOTION_STORAGE_KEY, preference);
  } catch {
    // Kept in memory for this session
  }
  applyMotionToDom();
}

export function isSoundMuted(): boolean {
  return sessionMuted ?? loadAudioMutedPreference();
}

export function setSoundMuted(muted: boolean): void {
  sessionMuted = muted;
  saveAudioMutedPreference(muted);
  soundListeners.forEach((listener) => listener());
}

export function subscribeSound(listener: () => void): () => void {
  soundListeners.add(listener);
  return () => {
    soundListeners.delete(listener);
  };
}
