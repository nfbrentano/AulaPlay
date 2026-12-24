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
    bg: "#D91E48",
    border: "#9F1239",
    text: "#FFFFFF",
  },
  B: {
    id: "B",
    shape: "diamond",
    shapeName: "Losango",
    bg: "#2563EB",
    border: "#1D4ED8",
    text: "#FFFFFF",
  },
  C: {
    id: "C",
    shape: "circle",
    shapeName: "Círculo",
    bg: "#F59E0B",
    border: "#D97706",
    text: "#0F172A",
  },
  D: {
    id: "D",
    shape: "square",
    shapeName: "Quadrado",
    bg: "#0F766E",
    border: "#115E59",
    text: "#FFFFFF",
  },
};

export { ARENA_THEME_TOKENS, type ArenaThemePalette } from "@/lib/design-tokens";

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
