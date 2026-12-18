import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "..", "out");

if (!fs.existsSync(outDir)) {
  console.error(`[scan-static-secrets] Output directory not found: ${outDir}`);
  process.exit(1);
}

const FORBIDDEN_PATTERNS = [
  { name: "GEMINI_API_KEY", regex: /GEMINI_API_KEY/g },
  { name: "NVIDIA_API_KEY", regex: /NVIDIA_API_KEY/g },
  { name: "NVAPI_TOKEN", regex: /nvapi-[A-Za-z0-9_-]{12,}/g },
  { name: "MEDIA_PROXY_SECRET", regex: /MEDIA_PROXY_SECRET/g },
  { name: "FIREBASE_TOKEN", regex: /FIREBASE_TOKEN/g },
  { name: "PRIVATE_KEY_BLOCK", regex: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g },
  { name: "SERVICE_ACCOUNT_TYPE", regex: /"type"\s*:\s*"service_account"/g },
];

const TEXT_EXTENSIONS = new Set([
  ".html",
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".txt",
  ".svg",
  ".map",
]);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_EXTENSIONS.has(ext)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

const files = walkFiles(outDir);
const findings = [];

for (const filePath of files) {
  const content = fs.readFileSync(filePath, "utf8");
  for (const pattern of FORBIDDEN_PATTERNS) {
    pattern.regex.lastIndex = 0;
    if (pattern.regex.test(content)) {
      findings.push({
        file: path.relative(outDir, filePath),
        pattern: pattern.name,
      });
    }
  }
}

if (findings.length > 0) {
  console.error("[scan-static-secrets] FAILED — potential secret leakages detected:");
  for (const item of findings) {
    console.error(`  - ${item.pattern} in ${item.file}`);
  }
  process.exit(1);
}

console.log(
  `[scan-static-secrets] OK — scanned ${files.length} files in out/ with 0 secret leaks.`,
);
