import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import {
  LAYER_TOKENS,
  RADIUS_TOKENS,
  SHADOW_TOKENS,
  tailwindColors,
  themeCssVariables,
} from "./src/lib/design-tokens";

const appDir = dirname(fileURLToPath(import.meta.url));

const config: Config = {
  darkMode: "class",
  content: [
    join(appDir, "src/app/**/*.{js,ts,jsx,tsx,mdx}"),
    join(appDir, "src/components/**/*.{js,ts,jsx,tsx,mdx}"),
  ],
  theme: {
    extend: {
      colors: tailwindColors(),
      borderRadius: RADIUS_TOKENS,
      boxShadow: SHADOW_TOKENS,
      zIndex: LAYER_TOKENS,
      maxWidth: {
        "page-focus": "28rem",
        "page-reading": "48rem",
        "page-panel": "72rem",
        "page-wide": "90rem",
        "page-stage": "112rem",
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root, [data-arena-theme='light']": themeCssVariables("light"),
        ":root.dark, [data-arena-theme='dark']": themeCssVariables("dark"),
        // Printed pages are always light, whatever theme is on screen.
        "@media print": { ":root.dark": themeCssVariables("light") },
      });
    }),
  ],
};

export default config;
