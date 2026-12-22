import type { NextConfig } from "next";

const isStaticExport = process.env.NEXT_STATIC_EXPORT === "true";

const nextConfig: NextConfig = {
  ...(isStaticExport
    ? {
        output: "export" as const,
        images: { unoptimized: true },
      }
    : {}),
  env: {
    NEXT_PUBLIC_STATIC_EXPORT: isStaticExport ? "true" : "false",
  },
  transpilePackages: [
    "@lousa-viva/contracts",
    "@lousa-viva/quiz-extractor",
    "@lousa-viva/stacy-connector",
  ],
  serverExternalPackages: ["unpdf", "ioredis"],
  poweredByHeader: false,
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.resolve = config.resolve ?? {};
      config.resolve.alias = {
        ...config.resolve.alias,
        ioredis: false,
        "@google/genai": false,
        fs: false,
        https: false,
      };
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        https: false,
      };
      config.plugins = config.plugins ?? [];
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /^node:(fs|https)$/,
          (resource: { request: string }) => {
            resource.request = resource.request.replace(/^node:/, "");
          },
        ),
      );
    }
    return config;
  },
};

export default nextConfig;
