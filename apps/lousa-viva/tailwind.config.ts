import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Config } from "tailwindcss";

const appDir = dirname(fileURLToPath(import.meta.url));

const config: Config = {
  darkMode: "class",
  content: [
    join(appDir, "src/app/**/*.{js,ts,jsx,tsx,mdx}"),
    join(appDir, "src/components/**/*.{js,ts,jsx,tsx,mdx}"),
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
