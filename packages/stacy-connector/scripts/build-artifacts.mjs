import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { buildBookmarkletHref } from "../dist/bookmarklet.js";
import { buildStacyExtension } from "./build-extension.mjs";

const distDir = resolve(process.cwd(), "dist");
mkdirSync(distDir, { recursive: true });

const connectorOut = resolve(distDir, "stacy-lousa-connector.min.js");
await build({
  entryPoints: [resolve(process.cwd(), "src/connector.ts")],
  outfile: connectorOut,
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
});

const connectorMinJs = await import("node:fs").then((fs) =>
  fs.readFileSync(connectorOut),
);
const connectorGzipBytes = gzipSync(connectorMinJs).byteLength;
if (connectorGzipBytes >= 5 * 1024) {
  throw new Error(
    `Connector bundle too large: ${connectorGzipBytes} bytes gzip (limit < 5120)`,
  );
}

const bookmarkletHref = buildBookmarkletHref();
const bookmarkletBytes = Buffer.byteLength(bookmarkletHref, "utf8");
if (bookmarkletBytes >= 4 * 1024) {
  throw new Error(
    `Bookmarklet too large: ${bookmarkletBytes} bytes (limit < 4096)`,
  );
}
writeFileSync(resolve(distDir, "bookmarklet.txt"), bookmarkletHref, "utf8");

console.log(
  `Built @lousa-viva/stacy-connector: connector=${connectorGzipBytes}B gzip, bookmarklet=${bookmarkletBytes}B`,
);

await buildStacyExtension();
