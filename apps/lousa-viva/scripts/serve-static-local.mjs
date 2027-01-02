// Serves a static build on this machine with the Hosting rewrites of firebase.json,
// so the site behaves as it does in production. Local use only: no security headers.
//
//   node apps/lousa-viva/scripts/serve-static-local.mjs <folder> [port]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(appDir, process.argv[2] || "node_modules/.cache/aulaplay-emulador");
const port = Number(process.argv[3] || 3200);
const { hosting } = JSON.parse(
  fs.readFileSync(path.resolve(appDir, "../../firebase.json"), "utf8"),
);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".zip": "application/zip",
};

const isFile = (file) => fs.existsSync(file) && fs.statSync(file).isFile();

function resolveFile(pathname) {
  const target = path.join(root, pathname);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  const clean = target.replace(/\/+$/, "");
  const found = [target, `${clean}.html`, path.join(clean, "index.html")].find(isFile);
  if (found) return found;
  const rule = hosting.rewrites.find((r) => pathname.startsWith(r.source.replace("**", "")));
  return rule ? path.join(root, rule.destination) : null;
}

if (!isFile(path.join(root, "index.html"))) {
  console.error(`Nenhum build em ${root}. Gere o build antes de servir.`);
  process.exit(1);
}

http
  .createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const file = resolveFile(pathname);
    const sent = file ?? path.join(root, "404.html");
    res.writeHead(file ? 200 : 404, {
      "Content-Type": TYPES[path.extname(sent)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(sent).pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
