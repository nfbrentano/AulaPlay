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

  it("Touch & Mouse UX: globals.css enforces manipulation, reduced-motion press, isolated hover, focus-visible and 44px coarse targets", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain("-webkit-tap-highlight-color: transparent");
    expect(css).toContain("scale: 0.97");
    expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("nav a");
    expect(css).toContain('label:has(input[type="checkbox"], input[type="radio"])');
    expect(css).toContain("scroll-padding-bottom");
  });

  it("Touch & Mouse UX: Arena, Controller, PinEntry and Login expose responsive grids, select-none, enterKeyHint and dvh", () => {
    const arenaSource = readFileSync(
      resolve(process.cwd(), "src/components/ArenaClient.tsx"),
      "utf8",
    );
    const controllerSource = readFileSync(
      resolve(process.cwd(), "src/components/StudentControllerClient.tsx"),
      "utf8",
    );
    const pinEntrySource = readFileSync(
      resolve(process.cwd(), "src/components/StudentPinEntryClient.tsx"),
      "utf8",
    );
    const loginSource = readFileSync(
      resolve(process.cwd(), "src/components/LoginClient.tsx"),
      "utf8",
    );

    expect(arenaSource).toContain("grid-cols-1 sm:grid-cols-2");
    expect(arenaSource).toContain("snap-x snap-proximity");
    expect(arenaSource).toContain("select-none");
    expect(arenaSource).toContain("pointer-fine-only");
    expect(controllerSource).toContain("select-none");
    expect(controllerSource).toContain('enterKeyHint="send"');
    expect(pinEntrySource).toContain('enterKeyHint="go"');
    expect(loginSource).toContain('enterKeyHint="done"');
    expect(loginSource).not.toContain("focus:outline-none");
    expect(loginSource).not.toContain("min-h-screen");
  });

  it("RF05 (CA08): pointer-fine-only preserves inline-flex without display: initial and LauncherClient exposes Demo Lessons showcase", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const launcherSource = readFileSync(
      resolve(process.cwd(), "src/components/LauncherClient.tsx"),
      "utf8",
    );

    expect(css).toContain("@media (hover: none), (pointer: coarse)");
    expect(css).not.toContain("display: initial");
    expect(launcherSource).toContain("DEMO_LESSONS");
    expect(launcherSource).toContain("Aulas Demo (1 clique)");
    expect(launcherSource).not.toContain("Entrar como Aluno");

    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const loginSource = readFileSync(
      resolve(process.cwd(), "src/components/LoginClient.tsx"),
      "utf8",
    );
    expect(lobbySource).not.toContain("QR Code Ao Vivo (Celulares)");
    expect(loginSource).not.toContain('href="/j"');
  });

  it("RF05 (CA07, CA08) & RF01: ArenaClient exposes Clear, +15s, Random Team and accessible Zoom dialog, and UserMenu links to /history", () => {
    const arenaSource = readFileSync(
      resolve(process.cwd(), "src/components/ArenaClient.tsx"),
      "utf8",
    );
    const userMenuSource = readFileSync(
      resolve(process.cwd(), "src/components/UserMenu.tsx"),
      "utf8",
    );

    expect(arenaSource).toContain("CLEAR_SELECTION");
    expect(arenaSource).toContain("ADD_TIME");
    expect(arenaSource).toContain("PICK_RANDOM_TEAM");
    expect(arenaSource).toContain('closedby: "any"');
    expect(arenaSource).toContain("Visualização ampliada da ilustração");
    expect(userMenuSource).toContain('href="/history"');
  });
});
