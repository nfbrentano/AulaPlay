import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@lousa-viva/contracts",
    "@lousa-viva/quiz-extractor",
    "@lousa-viva/stacy-connector",
  ],
  serverExternalPackages: ["unpdf"],
  poweredByHeader: false,
};

export default nextConfig;
