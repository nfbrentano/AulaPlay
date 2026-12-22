import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DEFAULT_PROD_ORIGIN = "https://aulaplay-web.web.app";

export function isValidInviteEmail(email) {
  const cleaned = typeof email === "string" ? email.trim().toLowerCase() : "";
  return cleaned.length > 0 && cleaned.length <= 320 && BASIC_EMAIL_PATTERN.test(cleaned);
}

export function buildCompleteSignupLinkUrl(origin = DEFAULT_PROD_ORIGIN) {
  const cleaned = String(origin || DEFAULT_PROD_ORIGIN)
    .trim()
    .replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) {
    throw new Error(`URL base inválida: "${origin}". Use http:// ou https://.`);
  }
  return `${cleaned}/concluir-cadastro`;
}

export function generateEphemeralPassword() {
  const bytes = randomBytes(24);
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*_-";
  let out = "Aa1!";
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function parseDotEnvText(content) {
  const result = {};
  for (const rawLine of String(content).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) {
      result[key] = val;
    }
  }
  return result;
}

export function loadFirebaseConfigFromEnv(appDir, env = process.env) {
  const merged = { ...env };
  for (const envFile of [".env.local", ".env"]) {
    const fullPath = path.join(appDir, envFile);
    if (fs.existsSync(fullPath)) {
      const parsed = parseDotEnvText(fs.readFileSync(fullPath, "utf8"));
      for (const [k, v] of Object.entries(parsed)) {
        if (merged[k] === undefined || merged[k] === "") {
          merged[k] = v;
        }
      }
    }
  }

  const firebaseConfig = {
    apiKey: (merged.NEXT_PUBLIC_FIREBASE_API_KEY || "").trim(),
    authDomain: (merged.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim(),
    projectId: (merged.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim(),
    storageBucket: (merged.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "").trim(),
    messagingSenderId: (merged.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
    appId: (merged.NEXT_PUBLIC_FIREBASE_APP_ID || "").trim(),
  };

  return {
    env: merged,
    firebaseConfig,
    isConfigured: Boolean(
      firebaseConfig.apiKey &&
        firebaseConfig.authDomain &&
        firebaseConfig.projectId &&
        firebaseConfig.appId,
    ),
  };
}

export function parseInviteCliArgs(argv, env = process.env) {
  let email = "";
  let origin = "";
  let emulator = false;
  let resend = false;
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--emulator") {
      emulator = true;
    } else if (arg === "--resend") {
      resend = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--email") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Informe um valor após --email.");
      }
      email = next;
      i += 1;
    } else if (arg.startsWith("--email=")) {
      email = arg.slice("--email=".length);
    } else if (arg === "--url" || arg === "--origin") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`Informe um valor após ${arg}.`);
      }
      origin = next;
      i += 1;
    } else if (arg.startsWith("--url=")) {
      origin = arg.slice("--url=".length);
    } else if (arg.startsWith("--origin=")) {
      origin = arg.slice("--origin=".length);
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  if (help) {
    return { help: true };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!isValidInviteEmail(cleanEmail)) {
    throw new Error(
      "E-mail obrigatório e inválido. Uso: node scripts/invite-teacher.mjs --email professor@escola.edu.br",
    );
  }

  const publicAppUrl = (env.NEXT_PUBLIC_APP_URL || "").trim();
  const nonLocalPublicAppUrl =
    publicAppUrl && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(publicAppUrl)
      ? publicAppUrl
      : "";

  const resolvedOrigin =
    origin.trim() ||
    (env.AULAPLAY_INVITE_URL || "").trim() ||
    (emulator ? "http://localhost:3000" : "") ||
    nonLocalPublicAppUrl ||
    DEFAULT_PROD_ORIGIN;

  return {
    help: false,
    email: cleanEmail,
    continueUrl: buildCompleteSignupLinkUrl(resolvedOrigin),
    emulator,
    resend,
    dryRun,
  };
}
