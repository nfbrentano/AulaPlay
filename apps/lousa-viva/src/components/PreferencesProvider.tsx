"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocale } from "@/components/LocaleProvider";
import { useAppTheme } from "@/components/ThemeProvider";
import { Dialog, GameButton } from "@/components/ui";
import {
  applyMotionToDom,
  areSingleKeyShortcutsEnabled,
  setSingleKeyShortcuts,
  subscribeSingleKeyShortcuts,
  isSoundMuted,
  loadMotionPreference,
  REDUCED_MOTION_QUERY,
  saveMotionPreference,
  setSoundMuted,
  subscribeSound,
  type MotionPreference,
} from "@/lib/display-preferences";
import { isSpeechSupported, type SpeechRate } from "@/lib/speech";
import {
  isAutoReadOn,
  loadSpeechRate,
  saveSpeechRate,
  setAutoRead,
  subscribeSpeechPreferences,
} from "@/lib/speech-preferences";

interface PreferencesContextValue {
  openPreferences: () => void;
  closePreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  openPreferences: () => {},
  closePreferences: () => {},
});

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}

export function useSoundMuted(): boolean {
  return useSyncExternalStore(subscribeSound, isSoundMuted, () => false);
}

export function useSingleKeyShortcuts(): boolean {
  return useSyncExternalStore(
    subscribeSingleKeyShortcuts,
    areSingleKeyShortcutsEnabled,
    () => true,
  );
}

/** One dialog for the whole app, so it survives menus and screen changes. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openPreferences = useCallback(() => setOpen(true), []);
  const closePreferences = useCallback(() => setOpen(false), []);
  const value = useMemo(
    () => ({ openPreferences, closePreferences }),
    [openPreferences, closePreferences],
  );

  useEffect(() => {
    applyMotionToDom();
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    mq.addEventListener("change", applyMotionToDom);
    return () => mq.removeEventListener("change", applyMotionToDom);
  }, []);

  return (
    <PreferencesContext.Provider value={value}>
      {children}
      <PreferencesDialog open={open} onClose={closePreferences} />
    </PreferencesContext.Provider>
  );
}

interface ChoiceGroupProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (next: T) => void;
}

function ChoiceGroup<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-bold">{legend}</legend>
      <div className="flex gap-2">
        {options.map(([id, label]) => (
          <label
            key={id}
            className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-line-control px-2 text-center text-sm font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PreferencesDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t, locale, setLocale } = useLocale();
  const { preference, setPreference } = useAppTheme();
  const muted = useSoundMuted();
  const singleKeys = useSingleKeyShortcuts();
  const [motion, setMotion] = useState<MotionPreference>("auto");
  const autoRead = useSyncExternalStore(
    subscribeSpeechPreferences,
    isAutoReadOn,
    () => false,
  );
  const rate = useSyncExternalStore<SpeechRate>(
    subscribeSpeechPreferences,
    loadSpeechRate,
    () => "normal",
  );
  useEffect(() => {
    if (open) setMotion(loadMotionPreference());
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.preferences.title}
      subtitle={t.preferences.hint}
      size="sm"
      footer={
        <GameButton variant="primary" onClick={onClose}>
          {t.common.done}
        </GameButton>
      }
    >
      {open && (
        <div className="space-y-4">
          <ChoiceGroup
            name="pref-theme"
            legend={t.preferences.themeLegend}
            value={preference}
            options={[
              ["auto", t.preferences.themeAuto],
              ["light", t.preferences.themeLight],
              ["dark", t.preferences.themeDark],
            ]}
            onChange={setPreference}
          />
          <ChoiceGroup
            name="pref-language"
            legend={t.preferences.languageLegend}
            value={locale}
            options={[
              ["pt-BR", t.lang.ptBr],
              ["en-US", t.lang.enUs],
            ]}
            onChange={setLocale}
          />
          <ChoiceGroup
            name="pref-sound"
            legend={t.preferences.soundLegend}
            value={muted ? "off" : "on"}
            options={[
              ["on", t.preferences.soundOn],
              ["off", t.preferences.soundOff],
            ]}
            onChange={(next) => setSoundMuted(next === "off")}
          />
          {isSpeechSupported() && (
            <>
              <ChoiceGroup
                name="pref-auto-read"
                legend={t.readAloud.autoLegend}
                value={autoRead ? "on" : "off"}
                options={[
                  ["off", t.readAloud.autoOff],
                  ["on", t.readAloud.autoOn],
                ]}
                onChange={(next) => setAutoRead(next === "on")}
              />
              <ChoiceGroup
                name="pref-speech-rate"
                legend={t.readAloud.rateLegend}
                value={rate}
                options={[
                  ["normal", t.readAloud.rateNormal],
                  ["slow", t.readAloud.rateSlow],
                ]}
                onChange={saveSpeechRate}
              />
            </>
          )}
          <ChoiceGroup
            name="pref-single-keys"
            legend={t.preferences.shortcutsLegend}
            value={singleKeys ? "on" : "off"}
            options={[
              ["on", t.preferences.shortcutsOn],
              ["off", t.preferences.shortcutsOff],
            ]}
            onChange={(next) => setSingleKeyShortcuts(next === "on")}
          />
          <ChoiceGroup
            name="pref-motion"
            legend={t.preferences.motionLegend}
            value={motion}
            options={[
              ["auto", t.preferences.motionAuto],
              ["reduced", t.preferences.motionReduced],
            ]}
            onChange={(next) => {
              setMotion(next);
              saveMotionPreference(next);
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
