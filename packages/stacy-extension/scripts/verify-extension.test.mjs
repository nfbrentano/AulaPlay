import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const extDist = resolve(currentDir, "../dist");
const publicZip = resolve(
  currentDir,
  "../../../apps/lousa-viva/public/downloads/stacy-lousa-extension.zip",
);

test("Manifest V3 extension artifacts, exact PNG icon dimensions, CSP-clean HTML, and downloadable ZIP", () => {
  const manifestPath = resolve(extDist, "manifest.json");
  assert.equal(existsSync(manifestPath), true, "dist/manifest.json must exist");

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.action?.default_popup, "action.default_popup must be defined");
  assert.equal(manifest.background?.service_worker, "service-worker.js");
  assert.equal(manifest.permissions.includes("tabs"), true);
  assert.equal(manifest.permissions.includes("scripting"), true);
  assert.equal(manifest.permissions.includes("storage"), true);
  assert.equal(manifest.permissions.includes("activeTab"), true);
  assert.equal(
    manifest.host_permissions.includes("<all_urls>"),
    false,
    "host_permissions must be scoped, not <all_urls>",
  );
  assert.equal(
    manifest.host_permissions.includes("https://docs.google.com/*"),
    true,
  );
  assert.equal(
    manifest.host_permissions.includes("https://www.canva.com/*"),
    true,
  );

  for (const size of [16, 48, 128]) {
    const iconRel = manifest.icons[String(size)];
    assert.ok(iconRel, `icon ${size} declared`);
    const iconPath = resolve(extDist, iconRel);
    assert.equal(existsSync(iconPath), true, `${iconRel} file must exist`);
    const buf = readFileSync(iconPath);
    // PNG signature + IHDR width/height at offsets 16..24
    assert.equal(buf[0], 0x89);
    assert.equal(buf.toString("ascii", 1, 4), "PNG");
    assert.equal(buf.readUInt32BE(16), size);
    assert.equal(buf.readUInt32BE(20), size);
  }

  const popupHtml = readFileSync(resolve(extDist, "popup/popup.html"), "utf8");
  assert.equal(
    /<script(?![^>]*\bsrc=)[^>]*>/i.test(popupHtml),
    false,
    "popup.html must not contain inline scripts",
  );
  assert.equal(
    /\bon[a-z]+\s*=/i.test(popupHtml),
    false,
    "popup.html must not contain inline event handlers",
  );

  assert.equal(
    existsSync(resolve(extDist, "sw-helpers.js")),
    true,
    "sw-helpers.js must be copied into dist",
  );
  assert.equal(
    /<button[^>]*id="launch-btn"[^>]*\bdisabled\b/i.test(popupHtml),
    true,
    "popup launch button must start disabled until initPopup finishes",
  );
  const swHelpersCode = readFileSync(resolve(extDist, "sw-helpers.js"), "utf8");
  assert.equal(
    swHelpersCode.includes("AbortSignal.timeout"),
    true,
    "sw-helpers.js must enforce fetch timeouts with AbortSignal.timeout",
  );
  assert.equal(
    swHelpersCode.includes("OffscreenCanvas"),
    true,
    "sw-helpers.js must downscale captures with OffscreenCanvas",
  );
  assert.equal(
    swHelpersCode.includes("MAX_QUEUE_TOTAL_CHARS"),
    true,
    "sw-helpers.js must enforce storage budget limit",
  );
  assert.equal(
    existsSync(resolve(extDist, "content/content.js")),
    true,
    "bundled content/content.js must exist",
  );
  assert.equal(
    existsSync(resolve(extDist, "content/universal-frame.js")),
    true,
    "bundled content/universal-frame.js must exist",
  );
  assert.equal(
    existsSync(resolve(extDist, "content/capture-hud.js")),
    true,
    "bundled content/capture-hud.js must exist",
  );
  const popupJs = readFileSync(resolve(extDist, "popup/popup.js"), "utf8");
  assert.equal(
    popupJs.includes("https://aulaplay-web.web.app"),
    true,
    "popup.js must default to https://aulaplay-web.web.app",
  );
  assert.equal(
    swHelpersCode.includes('DEFAULT_PRODUCTION_LOUSA_ORIGIN = "https://aulaplay-web.web.app"'),
    true,
    "sw-helpers.js must define production AulaPlay default origin",
  );
  assert.equal(existsSync(publicZip), true, "public downloadable ZIP must exist");
  const zipBytes = readFileSync(publicZip);
  assert.equal(zipBytes.readUInt32LE(0), 0x04034b50, "valid PKZIP header");
});
