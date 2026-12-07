import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync, deflateSync } from "node:zlib";
import { build } from "esbuild";

const currentDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(currentDir, "../../..");
const extRoot = resolve(repoRoot, "packages/stacy-extension");
const extSrc = resolve(extRoot, "src");
const extDist = resolve(extRoot, "dist");
const publicDownloadsDir = resolve(repoRoot, "apps/lousa-viva/public/downloads");

function makeCrc32Table() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrc32Table();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function generateSolidBadgePng(size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Draw rounded indigo square with crisp white play/game diamond in the center
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const radius = Math.max(2, Math.round(size * 0.22));
  const center = (size - 1) / 2;
  const diamondRadius = size * 0.26;

  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // filter type None
    for (let x = 0; x < size; x += 1) {
      const px = rowOffset + 1 + x * 4;

      // Rounded rect hit test
      const dxCorner = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dyCorner = Math.max(radius - y, 0, y - (size - 1 - radius));
      const insideBg = dxCorner * dxCorner + dyCorner * dyCorner <= radius * radius;

      if (!insideBg) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      const manhattan = Math.abs(x - center) + Math.abs(y - center);
      if (manhattan <= diamondRadius) {
        // White center emblem
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        // Indigo gradient (#4f46e5 -> #3730a3)
        const t = y / Math.max(1, size - 1);
        raw[px] = Math.round(79 * (1 - t) + 55 * t);
        raw[px + 1] = Math.round(70 * (1 - t) + 48 * t);
        raw[px + 2] = Math.round(229 * (1 - t) + 163 * t);
        raw[px + 3] = 255;
      }
    }
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function collectFilesRecursively(dir, baseDir = dir) {
  const entries = readdirSync(dir);
  const results = [];
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...collectFilesRecursively(full, baseDir));
    } else {
      results.push({
        relPath: relative(baseDir, full).replace(/\\/g, "/"),
        data: readFileSync(full),
      });
    }
  }
  return results;
}

function buildZipArchive(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPath, "utf8");
    const uncompressed = file.data;
    const compressed = deflateRawSync(uncompressed, { level: 9 });
    const fileCrc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed 2.0
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x21, 12);
    localHeader.writeUInt32LE(fileCrc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localRecord = Buffer.concat([localHeader, nameBuf, compressed]);
    localParts.push(localRecord);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x21, 14);
    centralHeader.writeUInt32LE(fileCrc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(Buffer.concat([centralHeader, nameBuf]));
    offset += localRecord.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

export async function buildStacyExtension() {
  mkdirSync(resolve(extDist, "icons"), { recursive: true });
  mkdirSync(resolve(extDist, "content"), { recursive: true });
  mkdirSync(resolve(extDist, "popup"), { recursive: true });
  mkdirSync(publicDownloadsDir, { recursive: true });

  copyFileSync(resolve(extSrc, "manifest.json"), resolve(extDist, "manifest.json"));
  copyFileSync(resolve(extSrc, "service-worker.js"), resolve(extDist, "service-worker.js"));
  copyFileSync(resolve(extSrc, "sw-helpers.js"), resolve(extDist, "sw-helpers.js"));
  copyFileSync(resolve(extSrc, "popup/popup.html"), resolve(extDist, "popup/popup.html"));
  copyFileSync(resolve(extSrc, "popup/popup.css"), resolve(extDist, "popup/popup.css"));
  copyFileSync(resolve(extSrc, "popup/popup.js"), resolve(extDist, "popup/popup.js"));

  for (const size of [16, 48, 128]) {
    writeFileSync(
      resolve(extDist, `icons/icon-${size}.png`),
      generateSolidBadgePng(size),
    );
  }

  await build({
    entryPoints: [resolve(extSrc, "content.ts")],
    outfile: resolve(extDist, "content/content.js"),
    bundle: true,
    minify: true,
    format: "iife",
    target: "chrome114",
    platform: "browser",
  });

  await build({
    entryPoints: [resolve(extSrc, "universal-frame.ts")],
    outfile: resolve(extDist, "content/universal-frame.js"),
    bundle: true,
    minify: true,
    format: "iife",
    target: "chrome114",
    platform: "browser",
  });

  await build({
    entryPoints: [resolve(extSrc, "capture-hud.ts")],
    outfile: resolve(extDist, "content/capture-hud.js"),
    bundle: true,
    minify: true,
    format: "iife",
    target: "chrome114",
    platform: "browser",
  });

  const distFiles = collectFilesRecursively(extDist);
  const zipBuffer = buildZipArchive(distFiles);
  const zipPath = resolve(publicDownloadsDir, "stacy-lousa-extension.zip");
  writeFileSync(zipPath, zipBuffer);

  console.log(
    `Built @lousa-viva/stacy-extension: ${distFiles.length} files, zip=${zipBuffer.byteLength}B`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildStacyExtension();
}
