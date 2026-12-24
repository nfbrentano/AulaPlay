/**
 * Single source of the interface tokens. `tailwind.config.ts` turns these
 * values into CSS variables and utility classes, and the contrast tests read
 * the same objects. See `docs/design-system.md` for when to use each one.
 */
export type ThemeName = "light" | "dark";

export interface ColorTokens {
  page: string;
  surface: string;
  content: string;
  contentMuted: string;
  /** Decorative separators and card outlines. */
  line: string;
  /** Outline of fields and other controls (>= 3:1 against the surface). */
  lineControl: string;
  primary: string;
  primaryHover: string;
  onPrimary: string;
  accent: string;
  accentHover: string;
  success: string;
  successHover: string;
  onSuccess: string;
  /** Bars and chart lines; not meant to hold text. */
  successGraphic: string;
  warning: string;
  warningHover: string;
  onWarning: string;
  danger: string;
  dangerHover: string;
  onDanger: string;
  focus: string;
}

const SOLID_COLORS = {
  primary: "#4F46E5",
  primaryHover: "#4338CA",
  onPrimary: "#FFFFFF",
  accent: "#7C3AED",
  accentHover: "#6D28D9",
  success: "#047857",
  successHover: "#065F46",
  onSuccess: "#FFFFFF",
  warning: "#F59E0B",
  warningHover: "#FBBF24",
  onWarning: "#020617",
  danger: "#DC2626",
  dangerHover: "#B91C1C",
  onDanger: "#FFFFFF",
};

export const COLOR_TOKENS: Record<ThemeName, ColorTokens> = {
  light: {
    ...SOLID_COLORS,
    page: "#F8FAFC",
    surface: "#FFFFFF",
    content: "#0F172A",
    contentMuted: "#475569",
    line: "#E2E8F0",
    lineControl: "#64748B",
    successGraphic: "#059669",
    focus: "#4F46E5",
  },
  dark: {
    ...SOLID_COLORS,
    page: "#020617",
    surface: "#0F172A",
    content: "#F1F5F9",
    contentMuted: "#CBD5E1",
    line: "#334155",
    lineControl: "#64748B",
    successGraphic: "#10B981",
    focus: "#A5B4FC",
  },
};

export interface ArenaThemePalette {
  bg: string;
  surface: string;
  text: string;
  mutedText: string;
  border: string;
}

/** Projected stage and the student screens that follow it. */
export const ARENA_THEME_TOKENS: Record<ThemeName, ArenaThemePalette> = {
  light: {
    bg: "#F3F6FC",
    surface: "#FFFFFF",
    text: "#0F172A",
    mutedText: "#475569",
    border: "#CBD5E1",
  },
  dark: {
    bg: "#0B1224",
    surface: "#162036",
    text: "#F8FAFC",
    mutedText: "#CBD5E1",
    border: "#334155",
  },
};

export const WHEEL_SLICE_COLORS = [
  { bg: "#0369A1", text: "#FFFFFF" },
  { bg: "#C2410C", text: "#FFFFFF" },
  { bg: "#4D7C0F", text: "#FFFFFF" },
  { bg: "#BE185D", text: "#FFFFFF" },
  { bg: "#6D28D9", text: "#FFFFFF" },
  { bg: "#0F766E", text: "#FFFFFF" },
  { bg: "#B45309", text: "#FFFFFF" },
  { bg: "#1E293B", text: "#FFFFFF" },
];

export const WHEEL_FRAME_COLORS: Record<
  ThemeName,
  { pointer: string; rim: string; rimBorder: string }
> = {
  light: { pointer: "#0F172A", rim: "#FFFFFF", rimBorder: "#CBD5E1" },
  dark: { pointer: "#FACC15", rim: "#0F172A", rimBorder: "#475569" },
};

export const RADIUS_TOKENS = {
  control: "0.75rem",
  card: "1rem",
  pill: "9999px",
};

export const SHADOW_TOKENS = {
  card: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  raised: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
  overlay: "0 25px 50px -12px rgb(0 0 0 / 0.25)",
};

export const LAYER_TOKENS = {
  raised: "10",
  sticky: "20",
  header: "30",
  popover: "40",
  overlay: "50",
};

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** Name of the CSS variable that carries a color token. */
export function colorVariable(name: keyof ColorTokens): string {
  return `--color-${kebab(name)}`;
}

export function themeCssVariables(theme: ThemeName): Record<string, string> {
  const arena = ARENA_THEME_TOKENS[theme];
  const colors = COLOR_TOKENS[theme];
  const variables: Record<string, string> = {
    "--arena-bg": arena.bg,
    "--arena-surface": arena.surface,
    "--arena-text": arena.text,
    "--arena-muted": arena.mutedText,
    "--arena-border": arena.border,
  };
  for (const name of Object.keys(colors) as (keyof ColorTokens)[]) {
    variables[colorVariable(name)] = colors[name];
  }
  return variables;
}

/** `{ "primary-hover": "var(--color-primary-hover)", ... }` for Tailwind. */
export function tailwindColors(): Record<string, string> {
  const names = Object.keys(COLOR_TOKENS.light) as (keyof ColorTokens)[];
  return {
    ...Object.fromEntries(
      names.map((name) => [kebab(name), `var(${colorVariable(name)})`]),
    ),
    "arena-page": "var(--arena-bg)",
    "arena-surface": "var(--arena-surface)",
    "arena-content": "var(--arena-text)",
    "arena-muted": "var(--arena-muted)",
    "arena-line": "var(--arena-border)",
  };
}
