import { describe, expect, it, vi } from "vitest";
import {
  MAX_IMAGE_BYTES,
  MEDIA_CACHE_CONTROL,
  handleMediaProxyRequest,
  isPrivateOrReservedIp,
  signMediaUrl,
  type DnsLookupFn,
} from "@/lib/media-proxy";

const TEST_SECRET = "test-media-proxy-secret-32-chars-minimum";
const ALLOWED_HOSTS = ["cdn.e-stacy.com.br", "*.e-stacy.com.br"];
const publicDnsLookup: DnsLookupFn = async () => [
  { address: "104.21.10.50", family: 4 },
];

describe("/api/media-proxy", () => {
  it("CT05: serves allowed signed HTTPS PNG image with immutable cache header", async () => {
    const targetUrl = "https://cdn.e-stacy.com.br/lessons/solar-system.png";
    const signedPath = signMediaUrl(targetUrl, TEST_SECRET);
    const pngBytes = new Uint8Array(50 * 1024).fill(0x89);

    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(pngBytes, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "content-length": String(pngBytes.byteLength),
        },
      });
    });

    const response = await handleMediaProxyRequest(
      new Request(`http://localhost:3000${signedPath}`),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: mockFetch,
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe(MEDIA_CACHE_CONTROL);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");

    const returnedBytes = new Uint8Array(await response.arrayBuffer());
    expect(returnedBytes).toEqual(pngBytes);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("CT06: returns 403 without outbound fetch for missing/invalid signatures and SSRF targets", async () => {
    const mockFetch = vi.fn<typeof fetch>();

    const invalidCases = [
      // Missing signature
      "http://localhost:3000/api/media-proxy?url=" +
        encodeURIComponent("https://cdn.e-stacy.com.br/a.png"),
      // Tampered signature
      "http://localhost:3000/api/media-proxy?url=" +
        encodeURIComponent("https://cdn.e-stacy.com.br/a.png") +
        "&sig=tampered",
      // Metadata IP signed
      `http://localhost:3000${signMediaUrl(
        "http://169.254.169.254/latest/meta-data",
        TEST_SECRET,
      )}`,
      // Loopback IP signed
      `http://localhost:3000${signMediaUrl(
        "https://127.0.0.1/internal.png",
        TEST_SECRET,
      )}`,
      // Localhost signed
      `http://localhost:3000${signMediaUrl(
        "https://localhost/internal.png",
        TEST_SECRET,
      )}`,
      // Host outside allowlist signed
      `http://localhost:3000${signMediaUrl(
        "https://evil.example.com/payload.png",
        TEST_SECRET,
      )}`,
    ];

    for (const reqUrl of invalidCases) {
      const response = await handleMediaProxyRequest(new Request(reqUrl), {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: mockFetch,
      });
      expect(response.status).toBe(403);
    }

    expect(mockFetch).not.toHaveBeenCalled();

    // DNS resolving to private IP should also return 403 with zero fetch calls
    const dnsPrivateResponse = await handleMediaProxyRequest(
      new Request(
        `http://localhost:3000${signMediaUrl(
          "https://cdn.e-stacy.com.br/ssrf.png",
          TEST_SECRET,
        )}`,
      ),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: async () => [{ address: "10.0.0.12", family: 4 }],
        fetchImpl: mockFetch,
      },
    );
    expect(dnsPrivateResponse.status).toBe(403);
    expect(mockFetch).not.toHaveBeenCalled();

    // Redirect to disallowed host must be blocked with 403
    const redirectFetch = vi.fn<typeof fetch>(async () => {
      return new Response(null, {
        status: 302,
        headers: {
          location: "https://attacker.example.com/steal.png",
        },
      });
    });

    const redirectResponse = await handleMediaProxyRequest(
      new Request(
        `http://localhost:3000${signMediaUrl(
          "https://cdn.e-stacy.com.br/redirect.png",
          TEST_SECRET,
        )}`,
      ),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: redirectFetch,
      },
    );
    expect(redirectResponse.status).toBe(403);
    expect(redirectFetch).toHaveBeenCalledTimes(1);
  });

  it("CT07: blocks SVG/HTML (415) and payloads over 5 MB (413)", async () => {
    const svgUrl = signMediaUrl(
      "https://cdn.e-stacy.com.br/vector.svg",
      TEST_SECRET,
    );
    const svgResponse = await handleMediaProxyRequest(
      new Request(`http://localhost:3000${svgUrl}`),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: async () =>
          new Response("<svg><script>alert(1)</script></svg>", {
            status: 200,
            headers: { "content-type": "image/svg+xml; charset=utf-8" },
          }),
      },
    );
    expect(svgResponse.status).toBe(415);

    const htmlUrl = signMediaUrl(
      "https://cdn.e-stacy.com.br/page.html",
      TEST_SECRET,
    );
    const htmlResponse = await handleMediaProxyRequest(
      new Request(`http://localhost:3000${htmlUrl}`),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: async () =>
          new Response("<html><body>hi</body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          }),
      },
    );
    expect(htmlResponse.status).toBe(415);

    const hugeUrl = signMediaUrl(
      "https://cdn.e-stacy.com.br/huge.png",
      TEST_SECRET,
    );
    const hugeBytes = new Uint8Array(MAX_IMAGE_BYTES + 1024 * 1024);
    const hugeResponse = await handleMediaProxyRequest(
      new Request(`http://localhost:3000${hugeUrl}`),
      {
        secret: TEST_SECRET,
        allowedHosts: ALLOWED_HOSTS,
        dnsLookup: publicDnsLookup,
        fetchImpl: async () =>
          new Response(hugeBytes, {
            status: 200,
            headers: {
              "content-type": "image/png",
              // Omit Content-Length to exercise stream byte limit as well
            },
          }),
      },
    );
    expect(hugeResponse.status).toBe(413);
  });

  it("identifies IPv4 and IPv6 private/reserved addresses", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("104.21.10.50")).toBe(false);
  });
});
