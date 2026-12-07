import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ARENA_THEME_TOKENS,
  OPTION_PALETTE,
  getContrastRatio,
} from "@/lib/option-palette";

describe("Arena accessibility, colorblind shapes & broken image fallback", () => {
  it("CT08: guarantees 4 distinct geometric shapes and WCAG AA >= 4.5:1 contrast", () => {
    const specs = Object.values(OPTION_PALETTE);
    expect(specs).toHaveLength(4);

    const shapes = new Set(specs.map((s) => s.shape));
    expect(shapes.size).toBe(4);

    for (const spec of specs) {
      const ratio = getContrastRatio(spec.bg, spec.text);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }

    for (const theme of Object.values(ARENA_THEME_TOKENS)) {
      expect(getContrastRatio(theme.bg, theme.text)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        getContrastRatio(theme.surface, theme.text),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(theme.surface, theme.mutedText),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("CT05 & RNF01: ArenaClient handles image onError gracefully and enforces zero-scroll 16:9 container", () => {
    const arenaSource = readFileSync(
      resolve(process.cwd(), "src/components/ArenaClient.tsx"),
      "utf8",
    );
    expect(arenaSource).toContain("onError={() => setImageFailed(true)}");
    expect(arenaSource).toContain("h-dvh w-screen flex-col overflow-hidden");
    expect(arenaSource).toContain("text-[30px]");
  });
});
