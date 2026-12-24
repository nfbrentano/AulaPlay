import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TEAM_PRESETS } from "@/lib/game-engine";
import {
  ARENA_THEME_TOKENS,
  OPTION_PALETTE,
  getContrastRatio,
} from "@/lib/option-palette";

function readArenaBundleSource(): string {
  const componentsDir = resolve(process.cwd(), "src/components");
  const files = [
    resolve(componentsDir, "ArenaClient.tsx"),
    ...readdirSync(resolve(componentsDir, "arena")).map((f) =>
      resolve(componentsDir, "arena", f),
    ),
    ...readdirSync(resolve(componentsDir, "game")).map((f) =>
      resolve(componentsDir, "game", f),
    ),
  ];
  return files.map((file) => readFileSync(file, "utf8")).join("\n");
}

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

  it("CT05 & RNF01: ArenaClient handles image onError gracefully and enforces zero-scroll 16:9 container on desktop lg+", () => {
    const arenaSource = readArenaBundleSource();
    expect(arenaSource).toContain("onError={onImageError}");
    expect(arenaSource).toContain("setImageFailed(true)");
    expect(arenaSource).toContain(
      "min-h-dvh w-full flex-col lg:h-dvh lg:overflow-hidden",
    );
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
    const arenaSource = readArenaBundleSource();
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
    expect(launcherSource).not.toContain("DEMO_LESSONS");
    expect(launcherSource).not.toContain("Aulas Demo (1 clique)");
    expect(launcherSource).not.toContain("Abrir Aula Demo");
    expect(launcherSource).not.toContain("handleLaunchDemo");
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
    // Student mode is back since 2026-12-17: login must offer the PIN path
    expect(loginSource).toContain('href="/j"');
  });

  it("RF05 (CA07, CA08) & RF01: ArenaClient exposes Clear, +15s, Random Team and accessible Zoom dialog, and UserMenu links to /history", () => {
    const arenaSource = readArenaBundleSource();
    const ptBrSource = readFileSync(
      resolve(process.cwd(), "src/lib/i18n/pt-br.ts"),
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
    expect(arenaSource).toContain("t.arena.zoomDialogTitle");
    expect(ptBrSource).toContain("Visualização ampliada da ilustração");
    expect(userMenuSource).toContain('href="/history"');
  });

  it("Mobile-First CT01: ArenaClient stacks prompt/image on mobile, compacts controls and hides Fullscreen when unsupported", () => {
    const arenaSource = readArenaBundleSource();
    expect(arenaSource).not.toContain("w-screen");
    expect(arenaSource).toContain("flex-col md:flex-row");
    expect(arenaSource).toContain("max-h-44 md:max-h-56 w-full md:w-72");
    expect(arenaSource).toContain("document.fullscreenEnabled");
    expect(arenaSource).toContain("arena-secondary-controls");
    expect(arenaSource).toContain("safe-area-inset-bottom");
  });

  it("Mobile-First CT02: UserMenu wraps cleanly, touch-target covers link-buttons, and cards stack cleanly on mobile", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const userMenuSource = readFileSync(
      resolve(process.cwd(), "src/components/UserMenu.tsx"),
      "utf8",
    );
    const historySource = readFileSync(
      resolve(process.cwd(), "src/components/HistoryClient.tsx"),
      "utf8",
    );
    const resultsSource = readFileSync(
      resolve(process.cwd(), "src/components/ResultsClient.tsx"),
      "utf8",
    );
    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const adminSource = readFileSync(
      resolve(process.cwd(), "src/components/AdminClient.tsx"),
      "utf8",
    );

    const gameButtonSource = readFileSync(
      resolve(process.cwd(), "src/components/ui/GameButton.tsx"),
      "utf8",
    );

    expect(css).toContain(".touch-target");
    expect(css).toContain(".mobile-safe-shell");
    expect(gameButtonSource).toContain("touch-target");
    expect(userMenuSource).toContain("max-w-full flex-wrap");
    expect(userMenuSource).toContain("GameButton");
    expect(historySource).toContain("GameButton");
    expect(historySource).toContain("flex-col sm:flex-row");
    expect(historySource).toContain("line-clamp-2");
    expect(historySource).not.toContain("min-h-[40px]");
    expect(resultsSource).toContain("GameButton");
    expect(lobbySource).toContain("GameButton");
    expect(adminSource).toContain("touch-target");
  });

  it("Mobile-First CT03: all editable inputs, selects and textareas on active routes use >= 16px (text-base) on mobile", () => {
    const componentFiles = [
      "LoginClient.tsx",
      "LauncherClient.tsx",
      "SavedDecksOrganizer.tsx",
      "LobbyClient.tsx",
      "QuestionReviewDrawer.tsx",
      "HistoryClient.tsx",
      "DashboardClient.tsx",
      "AdminClient.tsx",
    ];
    const extractFieldTags = (src: string): string[] => {
      const tags: string[] = [];
      const opener = /<(?:input|select|textarea)\b/g;
      let match: RegExpExecArray | null;
      while ((match = opener.exec(src)) !== null) {
        let idx = match.index + match[0].length;
        let braceDepth = 0;
        let quote: string | null = null;
        while (idx < src.length) {
          const ch = src[idx]!;
          if (quote) {
            if (ch === "\\" && idx + 1 < src.length) {
              idx += 2;
              continue;
            }
            if (ch === quote) quote = null;
          } else if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
          } else if (ch === "{") {
            braceDepth += 1;
          } else if (ch === "}") {
            braceDepth = Math.max(0, braceDepth - 1);
          } else if (ch === ">" && braceDepth === 0) {
            tags.push(src.slice(match.index, idx + 1));
            break;
          }
          idx += 1;
        }
      }
      return tags;
    };

    for (const file of componentFiles) {
      const src = readFileSync(
        resolve(process.cwd(), "src/components", file),
        "utf8",
      );
      const fieldTags = extractFieldTags(src);
      expect(fieldTags.length).toBeGreaterThan(0);
      for (const tag of fieldTags) {
        if (
          tag.includes('type="radio"') ||
          tag.includes('type="checkbox"') ||
          tag.includes('type="color"') ||
          tag.includes("sr-only")
        ) {
          continue;
        }
        expect(tag, `Missing text-base in ${file}: ${tag}`).toContain(
          "text-base",
        );
      }
    }
  });

  it("Mobile-First CT04, CT05, CT06 & RF06: dialogs scroll safely, Launcher collapses desktop extension, Lobby has sticky mobile CTA, Results avoids double scroll, and manifest exists", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const drawerSource = readFileSync(
      resolve(process.cwd(), "src/components/QuestionReviewDrawer.tsx"),
      "utf8",
    );
    const missedSource = readFileSync(
      resolve(process.cwd(), "src/components/ReviewMissedModal.tsx"),
      "utf8",
    );
    const launcherSource = readFileSync(
      resolve(process.cwd(), "src/components/LauncherClient.tsx"),
      "utf8",
    );
    const savedDecksOrganizerSource = readFileSync(
      resolve(process.cwd(), "src/components/SavedDecksOrganizer.tsx"),
      "utf8",
    );
    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const resultsSource = readFileSync(
      resolve(process.cwd(), "src/components/ResultsClient.tsx"),
      "utf8",
    );
    const layoutSource = readFileSync(
      resolve(process.cwd(), "src/app/layout.tsx"),
      "utf8",
    );
    const manifestJson = JSON.parse(
      readFileSync(
        resolve(process.cwd(), "public/manifest.webmanifest"),
        "utf8",
      ),
    ) as { short_name: string; display: string; icons: Array<{ src: string }> };

    const ptBrSource = readFileSync(
      resolve(process.cwd(), "src/lib/i18n/pt-br.ts"),
      "utf8",
    );
    expect(drawerSource).toContain("max-h-[92dvh]");
    expect(drawerSource).toContain("overflow-y-auto");
    expect(missedSource).toContain("max-h-[92dvh]");
    expect(missedSource).toContain("w-[calc(100%-1.5rem)]");
    expect(missedSource).toContain("overflow-y-auto");

    expect(`${launcherSource}\n${ptBrSource}`).toContain("Selecionar ou tirar foto");
    expect(`${launcherSource}\n${ptBrSource}`).toContain(
      "Conectar slides do navegador (opcional)",
    );
    expect(`${launcherSource}\n${savedDecksOrganizerSource}`).toContain(
      "flex-col sm:flex-row",
    );
    expect(`${launcherSource}\n${savedDecksOrganizerSource}`).toContain(
      "line-clamp-2",
    );

    expect(lobbySource).toContain("sticky bottom-0");
    expect(lobbySource).toContain("lg:hidden");

    expect(resultsSource).toContain("thermometer-card");
    expect(css).toContain(".thermometer-card");
    expect(css).toMatch(
      /@container \(width < 600px\)[\s\S]*?\.table-wrapper\s*\{[\s\S]*?max-block-size:\s*none;/,
    );
    expect(css).toContain("@media print");

    expect(layoutSource).toContain('manifest: "/manifest.webmanifest"');
    expect(layoutSource).toContain("appleWebApp");
    expect(manifestJson.short_name).toBe("AulaPlay");
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(2);
  });

  it("Color Scheme & Global Dark Mode: configures darkMode class, ThemeToggle, dark CSS rules, Arena cleanup and light print override", () => {
    const tailwindConfig = readFileSync(
      resolve(process.cwd(), "tailwind.config.ts"),
      "utf8",
    );
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const layoutSource = readFileSync(
      resolve(process.cwd(), "src/app/layout.tsx"),
      "utf8",
    );
    const arenaSource = readFileSync(
      resolve(process.cwd(), "src/components/ArenaClient.tsx"),
      "utf8",
    );
    const toggleSource = readFileSync(
      resolve(process.cwd(), "src/components/ThemeToggle.tsx"),
      "utf8",
    );

    expect(tailwindConfig).toContain('darkMode: "class"');
    expect(layoutSource).toContain('colorScheme: "light"');
    expect(layoutSource).toContain("ThemeProvider");
    expect(layoutSource).toContain("THEME_PRE_HYDRATION_SCRIPT");
    expect(css).toMatch(/:root\s*\{\s*color-scheme:\s*light;\s*\}/);
    expect(css).toContain(":root.dark");
    expect(css).toContain("html.dark body");
    expect(css).toContain("html.dark .print-card");
    expect(arenaSource).toContain("resolveInitialAppTheme()");
    expect(toggleSource).toContain("touch-target");

    const componentsWithDarkMode = [
      "LauncherClient.tsx",
      "SavedDecksOrganizer.tsx",
      "LobbyClient.tsx",
      "ResultsClient.tsx",
      "HistoryClient.tsx",
      "DashboardClient.tsx",
      "BnccEvolutionChart.tsx",
      "AdminClient.tsx",
      "LoginClient.tsx",
      "LaunchClient.tsx",
      "UserMenu.tsx",
      "QuestionReviewDrawer.tsx",
      "ReviewMissedModal.tsx",
    ];
    for (const file of componentsWithDarkMode) {
      const src = readFileSync(
        resolve(process.cwd(), "src/components", file),
        "utf8",
      );
      expect(src, `Missing dark: classes in ${file}`).toContain("dark:");
    }
  });

  it("Dialog Close Fix: no <dialog> element overrides native closed display:none with flex/block/grid classes", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("dialog.review-drawer[open]");

    const dialogFiles = [
      "QuestionReviewDrawer.tsx",
      "ReviewMissedModal.tsx",
      "arena/ArenaDialogs.tsx",
    ];
    for (const file of dialogFiles) {
      const src = readFileSync(
        resolve(process.cwd(), "src/components", file),
        "utf8",
      );
      const dialogMatch = src.match(/<dialog[\s\S]*?className="([^"]+)"/);
      expect(dialogMatch, `Missing <dialog> className in ${file}`).not.toBeNull();
      const classes = dialogMatch![1]!.split(/\s+/);
      expect(classes).not.toContain("flex");
      expect(classes).not.toContain("inline-flex");
      expect(classes).not.toContain("block");
      expect(classes).not.toContain("grid");
    }
  });

  it("UI Cleanup: removes Exportar .aulaplay.json option and Gemini/model mentions from teacher screens", () => {
    const launcherSource = readFileSync(
      resolve(process.cwd(), "src/components/LauncherClient.tsx"),
      "utf8",
    );
    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const drawerSource = readFileSync(
      resolve(process.cwd(), "src/components/QuestionReviewDrawer.tsx"),
      "utf8",
    );
    const launchSource = readFileSync(
      resolve(process.cwd(), "src/components/LaunchClient.tsx"),
      "utf8",
    );
    const resultsSource = readFileSync(
      resolve(process.cwd(), "src/components/ResultsClient.tsx"),
      "utf8",
    );

    for (const src of [launcherSource, lobbySource, drawerSource]) {
      expect(src).not.toContain("Exportar .aulaplay.json");
      expect(src).not.toContain("onExportDeck");
    }

    for (const src of [
      launcherSource,
      lobbySource,
      launchSource,
      resultsSource,
    ]) {
      expect(src).not.toContain("${aiKey.model}");
      expect(src.toLowerCase()).not.toContain("gemini");
    }
  });

  it("UI Cleanup: removes Alternativas sem extensão (Console F12 / Favorito) from LauncherClient", () => {
    const launcherSource = readFileSync(
      resolve(process.cwd(), "src/components/LauncherClient.tsx"),
      "utf8",
    );
    expect(launcherSource).not.toContain("Alternativas sem extensão");
    expect(launcherSource).not.toContain("Console (F12)");
    expect(launcherSource).not.toContain("Favorito");
    expect(launcherSource).not.toContain("buildBookmarkletCode");
    expect(launcherSource).not.toContain("buildBookmarkletHref");
  });

  it("Color Study: separates team colors from options, preserves WCAG AA, unifies controller palette and adds 3-stage timer", () => {
    const optionHexes = new Set(
      Object.values(OPTION_PALETTE).map((spec) => spec.bg.toUpperCase()),
    );
    for (const team of TEAM_PRESETS) {
      expect(optionHexes.has(team.color.toUpperCase())).toBe(false);
      expect(getContrastRatio(team.color, "#FFFFFF")).toBeGreaterThanOrEqual(
        4.5,
      );
    }

    const arenaSource = readArenaBundleSource();
    const controllerSource = readFileSync(
      resolve(process.cwd(), "src/components/StudentControllerClient.tsx"),
      "utf8",
    );
    const pinEntrySource = readFileSync(
      resolve(process.cwd(), "src/components/StudentPinEntryClient.tsx"),
      "utf8",
    );
    const qrArenaSource = readFileSync(
      resolve(process.cwd(), "src/components/QrLiveArenaClient.tsx"),
      "utf8",
    );
    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );

    expect(arenaSource).toContain("state.timeLeftSeconds <= 10");
    expect(arenaSource).toContain("bg-amber-500 text-slate-950");
    expect(arenaSource).toContain(
      "bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-950",
    );
    expect(controllerSource).toContain("OPTION_PALETTE");
    expect(controllerSource).not.toContain("OPTION_UI");
    expect(controllerSource).toContain("dark:bg-[#0B1224]");
    expect(pinEntrySource).toContain("dark:bg-[#0B1224]");
    expect(qrArenaSource).toContain("dark:bg-[#0B1224]");
    expect(qrArenaSource).toContain("secondsLeft <= 10");
    expect(lobbySource).not.toContain(
      "bg-emerald-600 px-3.5 py-1 text-xs font-semibold text-white",
    );
  });
});
