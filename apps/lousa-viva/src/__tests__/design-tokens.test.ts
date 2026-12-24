import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import { beforeAll, describe, expect, it } from "vitest";
import tailwindConfig from "../../tailwind.config";
import {
  ARENA_THEME_TOKENS,
  COLOR_TOKENS,
  WHEEL_SLICE_COLORS,
  themeCssVariables,
  type ColorTokens,
  type ThemeName,
} from "@/lib/design-tokens";
import { OPTION_PALETTE, getContrastRatio } from "@/lib/option-palette";

const SRC = resolve(process.cwd(), "src");
const THEMES: ThemeName[] = ["light", "dark"];

const tsxFiles = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => join(SRC, file));

function findInTsx(pattern: RegExp): string[] {
  return tsxFiles.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, index) =>
        pattern.test(line)
          ? [`${relative(SRC, file)}:${index + 1} ${line.trim()}`]
          : [],
      ),
  );
}

describe("Design tokens (SDD 2026-12-24)", () => {
  it("CT02: keeps hexadecimal colors out of the .tsx files", () => {
    expect(findInTsx(/#[0-9A-Fa-f]{6}\b/)).toEqual([]);
  });

  it("CT03: has no text class below 12px", () => {
    expect(findInTsx(/text-\[(?:\d|1[01])(?:\.\d+)?px\]/)).toEqual([]);
  });

  it("does not put an opacity modifier on a token, which Tailwind would drop", () => {
    const names = Object.keys(tailwindConfig.theme!.extend!.colors!).join("|");
    expect(
      findInTsx(new RegExp(`(?:bg|text|border|outline)-(?:${names})/\\d`)),
    ).toEqual([]);
  });

  it("CT05: keeps color and shape of the A-D options", () => {
    const summary = Object.values(OPTION_PALETTE).map(
      ({ id, shape, bg, border, text }) => [id, shape, bg, border, text],
    );
    expect(summary).toEqual([
      ["A", "triangle", "#D91E48", "#9F1239", "#FFFFFF"],
      ["B", "diamond", "#2563EB", "#1D4ED8", "#FFFFFF"],
      ["C", "circle", "#F59E0B", "#D97706", "#0F172A"],
      ["D", "square", "#0F766E", "#115E59", "#FFFFFF"],
    ]);
  });

  describe("CT07: contrast", () => {
    const pairs: [keyof ColorTokens, keyof ColorTokens, number][] = [
      ["content", "page", 4.5],
      ["content", "surface", 4.5],
      ["contentMuted", "page", 4.5],
      ["contentMuted", "surface", 4.5],
      ["onPrimary", "primary", 4.5],
      ["onPrimary", "primaryHover", 4.5],
      ["onPrimary", "accent", 4.5],
      ["onPrimary", "accentHover", 4.5],
      ["onSuccess", "success", 4.5],
      ["onSuccess", "successHover", 4.5],
      ["onWarning", "warning", 4.5],
      ["onWarning", "warningHover", 4.5],
      ["onDanger", "danger", 4.5],
      ["onDanger", "dangerHover", 4.5],
      ["lineControl", "surface", 3],
      ["lineControl", "page", 3],
      ["successGraphic", "surface", 3],
      ["focus", "page", 3],
      ["focus", "surface", 3],
    ];
    const cases = THEMES.flatMap((theme) =>
      pairs.map(([front, back, min]) => ({ theme, front, back, min })),
    );

    it.each(cases)("$theme: $front on $back >= $min", (pair) => {
      const colors = COLOR_TOKENS[pair.theme];
      expect(
        getContrastRatio(colors[pair.front], colors[pair.back]),
      ).toBeGreaterThanOrEqual(pair.min);
    });

    it.each(THEMES)("%s: tokens used on the arena surfaces", (theme) => {
      const arena = ARENA_THEME_TOKENS[theme];
      const colors = COLOR_TOKENS[theme];
      for (const background of [arena.bg, arena.surface]) {
        expect(getContrastRatio(arena.text, background)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(arena.mutedText, background)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(colors.content, background)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(colors.lineControl, background)).toBeGreaterThanOrEqual(3);
        expect(getContrastRatio(colors.focus, background)).toBeGreaterThanOrEqual(3);
      }
    });

    it("wheel slices", () => {
      for (const { bg, text } of WHEEL_SLICE_COLORS) {
        expect(getContrastRatio(bg, text), bg).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe("generated CSS", () => {
    let root: postcss.Root;

    beforeAll(async () => {
      const css = readFileSync(join(SRC, "app/globals.css"), "utf8");
      const result = await postcss([tailwindcss(tailwindConfig)]).process(css, {
        from: undefined,
      });
      root = postcss.parse(result.css);
    });

    function declarations(selector: string): Record<string, string> {
      const found: Record<string, string> = {};
      root.walkRules((rule) => {
        if (rule.parent?.type === "atrule") return;
        const selectors = rule.selectors.map((s) => s.replaceAll('"', "'"));
        if (!selectors.includes(selector)) return;
        rule.walkDecls(/^--(?:arena|color)-/, (decl) => {
          found[decl.prop] = decl.value;
        });
      });
      return found;
    }

    it.each([
      [":root", "light"],
      ["[data-arena-theme='light']", "light"],
      [":root.dark", "dark"],
      ["[data-arena-theme='dark']", "dark"],
    ] as const)("CT04: %s carries the %s token values", (selector, theme) => {
      expect(declarations(selector)).toEqual(themeCssVariables(theme));
    });

    it("CA01: token utilities change with the theme without a dark: class", () => {
      const css = root.toString();
      expect(css).toMatch(/\.bg-page\s*\{\s*background-color: var\(--color-page\)/);
      expect(css).toMatch(/\.border-line-control\s*\{\s*border-color: var\(--color-line-control\)/);
    });
  });
});
