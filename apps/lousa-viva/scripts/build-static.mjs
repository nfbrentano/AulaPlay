import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const srcDir = path.join(appDir, "src");

const apiDir = path.join(srcDir, "app", "api");
const apiBackupDir = path.join(srcDir, ".api-disabled-for-export");
const middlewareFile = path.join(srcDir, "middleware.ts");
const middlewareBackupFile = path.join(srcDir, ".middleware-disabled-for-export.ts");

function moveIfExists(fromPath, toPath) {
  if (fs.existsSync(fromPath)) {
    fs.renameSync(fromPath, toPath);
    return true;
  }
  return false;
}

let movedApi = false;
let movedMiddleware = false;

try {
  // Recover from any interrupted previous run
  if (fs.existsSync(apiBackupDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(apiBackupDir, apiDir);
  }
  if (fs.existsSync(middlewareBackupFile) && !fs.existsSync(middlewareFile)) {
    fs.renameSync(middlewareBackupFile, middlewareFile);
  }

  movedApi = moveIfExists(apiDir, apiBackupDir);
  movedMiddleware = moveIfExists(middlewareFile, middlewareBackupFile);

  const nextBin = path.join(appDir, "node_modules", ".bin", "next");
  const result = spawnSync(nextBin, ["build"], {
    cwd: appDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_STATIC_EXPORT: "true",
      NEXT_PUBLIC_STATIC_EXPORT: "true",
    },
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
} finally {
  if (movedMiddleware && fs.existsSync(middlewareBackupFile)) {
    fs.renameSync(middlewareBackupFile, middlewareFile);
  }
  if (movedApi && fs.existsSync(apiBackupDir)) {
    fs.renameSync(apiBackupDir, apiDir);
  }
}
