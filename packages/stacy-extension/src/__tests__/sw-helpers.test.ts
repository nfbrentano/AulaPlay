import { describe, expect, it, vi } from "vitest";
import {
  buildGoogleSlidesExportCandidates,
  CAPTURE_COOLDOWN_MS,
  checkVisionQueueBudget,
  computeCaptureWaitMs,
  downscaleCapturedDataUrl,
  fetchWithTimeout,
  isDirectPdfUrl,
  MAX_VISION_SLIDES,
  probeUrlIsPdf,
  resolveDirectPdfDownloadUrl,
} from "../sw-helpers.js";

describe("Extension Service Worker Helpers (CT01, CT02, CT03, CT04, RF06)", () => {
  it("CT01: downscales 2880x1800 Retina captures to <= 1280px JPEG and enforces storage quota budget", async () => {
    const drawImage = vi.fn();
    let constructedWidth = 0;
    let constructedHeight = 0;
    const closeSpy = vi.fn();

    class FakeOffscreenCanvas {
      constructor(width: number, height: number) {
        constructedWidth = width;
        constructedHeight = height;
      }
      getContext() {
        return { drawImage };
      }
      async convertToBlob(opts: { type: string; quality: number }) {
        expect(opts.type).toBe("image/jpeg");
        expect(opts.quality).toBeLessThanOrEqual(0.75);
        // Simulate compressed ~90 KB JPEG output
        const compressed = new Uint8Array(90_000).fill(0xab);
        compressed[0] = 0xff;
        compressed[1] = 0xd8;
        compressed[2] = 0xff;
        return {
          async arrayBuffer() {
            return compressed.buffer;
          },
        };
      }
    }

    const fakeRetinaDataUrl = `data:image/jpeg;base64,${"A".repeat(1_200_000)}`;
    const out = await downscaleCapturedDataUrl(fakeRetinaDataUrl, {
      fetchImpl: (async () => ({
        blob: async () => new Blob(["fake"]),
      })) as unknown as typeof fetch,
      createImageBitmapImpl: (async () => ({
        width: 2880,
        height: 1800,
        close: closeSpy,
      })) as unknown as typeof createImageBitmap,
      OffscreenCanvasImpl:
        FakeOffscreenCanvas as unknown as typeof OffscreenCanvas,
    });

    expect(constructedWidth).toBe(1280);
    expect(constructedHeight).toBe(800);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(out.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(out.length).toBeLessThan(250_000);

    // 15 compressed frames (~120 KB base64 each = ~1.8 MB) fit comfortably inside the 7.5 MB budget
    const fifteenCompressed = Array.from({ length: MAX_VISION_SLIDES }, () => out);
    const budgetOk = checkVisionQueueBudget({}, 101, fifteenCompressed);
    expect(budgetOk.ok).toBe(true);
    expect(budgetOk.totalChars).toBeLessThan(3_000_000);

    // Uncompressed oversized queue (> 7.5 MB) is safely rejected before hitting chrome.storage.local 10 MB quota
    const oversized = Array.from({ length: 8 }, () => "B".repeat(1_100_000));
    const budgetExceeded = checkVisionQueueBudget({}, 101, oversized);
    expect(budgetExceeded.ok).toBe(false);
  });

  it("CT02: preserves /u/N/ multi-account prefix in Google Drive and Google Slides export URLs", () => {
    expect(
      isDirectPdfUrl("https://drive.google.com/u/2/file/d/1AbCdEf987/view"),
    ).toBe(true);
    expect(
      resolveDirectPdfDownloadUrl(
        "https://drive.google.com/u/2/file/d/1AbCdEf987/view?usp=sharing",
      ),
    ).toBe("https://drive.google.com/u/2/uc?export=download&id=1AbCdEf987");
    expect(
      resolveDirectPdfDownloadUrl(
        "https://drive.google.com/file/d/1AbCdEf987/view",
      ),
    ).toBe("https://drive.google.com/uc?export=download&id=1AbCdEf987");

    const candidates = buildGoogleSlidesExportCandidates("1SlideId", "/u/1");
    expect(candidates[0]?.url).toBe(
      "https://docs.google.com/presentation/u/1/d/1SlideId/export/pptx",
    );
    expect(candidates[1]?.url).toBe(
      "https://docs.google.com/presentation/u/1/d/1SlideId/export/pdf",
    );
  });

  it("CT03: translates fetch timeouts and offline TypeError into clear PT-BR messages with lousaOrigin", async () => {
    const offlineFetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(
      fetchWithTimeout(
        "http://localhost:3000/api/ingest/vision",
        { method: "POST" },
        {
          timeoutMs: 5_000,
          lousaOrigin: "http://localhost:3000",
          fetchImpl: offlineFetch as unknown as typeof fetch,
        },
      ),
    ).rejects.toThrow(/Não foi possível conectar ao AulaPlay em http:\/\/localhost:3000/i);

    const timeoutFetch = vi.fn(async () => {
      const err = new Error("The operation timed out.");
      err.name = "TimeoutError";
      throw err;
    });

    await expect(
      fetchWithTimeout(
        "http://localhost:3000/api/ingest/document",
        { method: "POST" },
        {
          timeoutMs: 50,
          lousaOrigin: "http://localhost:3000",
          fetchImpl: timeoutFetch as unknown as typeof fetch,
        },
      ),
    ).rejects.toThrow(/Tempo esgotado ao conectar com o AulaPlay \(http:\/\/localhost:3000\)/i);
  });

  it("CT04: probes extensionless URLs and detects application/pdf via HEAD or GET fallback", async () => {
    const headPdfFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/pdf; charset=binary" }),
    }));
    expect(
      await probeUrlIsPdf("https://arxiv.org/pdf/2301.00001", {
        fetchImpl: headPdfFetch as unknown as typeof fetch,
      }),
    ).toBe(true);

    // Server returns 405 on HEAD, falls back to ranged GET and detects %PDF- magic header
    const head405ThenGetPdf = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 405,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 206,
        headers: new Headers({ "content-type": "application/octet-stream" }),
        arrayBuffer: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]).buffer,
      });

    expect(
      await probeUrlIsPdf("https://lms.escola.edu.br/download/42", {
        fetchImpl: head405ThenGetPdf as unknown as typeof fetch,
      }),
    ).toBe(true);

    const htmlFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
    }));
    expect(
      await probeUrlIsPdf("https://example.com/aula", {
        fetchImpl: htmlFetch as unknown as typeof fetch,
      }),
    ).toBe(false);
  });

  it("RF06: computes remaining cooldown wait time for rapid consecutive captures", () => {
    expect(computeCaptureWaitMs(undefined, 10_000)).toBe(0);
    expect(computeCaptureWaitMs(9_800, 10_000, CAPTURE_COOLDOWN_MS)).toBe(
      CAPTURE_COOLDOWN_MS - 200,
    );
    expect(computeCaptureWaitMs(9_000, 10_000, CAPTURE_COOLDOWN_MS)).toBe(0);
  });
});
