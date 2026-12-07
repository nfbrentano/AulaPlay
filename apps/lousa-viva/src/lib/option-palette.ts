import type { OptionId } from "@lousa-viva/contracts";

export type OptionShape = "triangle" | "diamond" | "circle" | "square";

export interface OptionVisualSpec {
  id: OptionId;
  shape: OptionShape;
  shapeName: string;
  bg: string;
  border: string;
  text: string;
}

export const OPTION_PALETTE: Record<OptionId, OptionVisualSpec> = {
  A: {
    id: "A",
    shape: "triangle",
    shapeName: "Triângulo",
    bg: "#B91C1C",
    border: "#991B1B",
    text: "#FFFFFF",
  },
  B: {
    id: "B",
    shape: "diamond",
    shapeName: "Losango",
    bg: "#1D4ED8",
    border: "#1E40AF",
    text: "#FFFFFF",
  },
  C: {
    id: "C",
    shape: "circle",
    shapeName: "Círculo",
    bg: "#92400E",
    border: "#78350F",
    text: "#FFFFFF",
  },
  D: {
    id: "D",
    shape: "square",
    shapeName: "Quadrado",
    bg: "#047857",
    border: "#065F46",
    text: "#FFFFFF",
  },
};

export interface ArenaThemePalette {
  bg: string;
  surface: string;
  text: string;
  mutedText: string;
  border: string;
}

export const ARENA_THEME_TOKENS: Record<"light" | "dark", ArenaThemePalette> = {
  light: {
    bg: "#F8FAFC",
    surface: "#FFFFFF",
    text: "#0F172A",
    mutedText: "#334155",
    border: "#CBD5E1",
  },
  dark: {
    bg: "#0B1120",
    surface: "#1E293B",
    text: "#F8FAFC",
    mutedText: "#CBD5E1",
    border: "#334155",
  },
};

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function linearizeChannel(c: number): number {
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
