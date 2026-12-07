import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async () => {
  const actual =
    await vi.importActual<typeof import("next/server")>("next/server");
  return {
    ...actual,
    connection: vi.fn(async () => {}),
  };
});

import { NextRequest } from "next/server";
import { GET } from "./route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_CRIPTOYA_ALL = {
  binance: { ask: 1210, bid: 1190, time: 1773165600 },
  belo: { ask: 1220, bid: 1200, time: 1773165660 },
  bitsoalpha: { ask: 1215, bid: 1195, time: 1773165720 },
  fiwind: { ask: 1225, bid: 1185, time: 1773165780 },
  lemoncash: { ask: 1235, bid: 1215, time: 1773165840 },
};

const SAMPLE_DOLARAPI = [
  {
    casa: "bolsa",
    compra: 1240,
    venta: 1255,
    fechaActualizacion: "2026-03-10T21:00:00.000Z",
  },
  {
    casa: "contadoconliqui",
    compra: 1265,
    venta: 1280,
    fechaActualizacion: "2026-03-10T21:00:00.000Z",
  },
  {
    casa: "tarjeta",
    compra: 0,
    venta: 1365,
    fechaActualizacion: "2026-03-10T18:00:00.000Z",
  },
];

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];
const originalFetch = globalThis.fetch;

function stubUpstreamFetch(
  handler: (url: string) => Promise<Response>
): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        return originalFetch(input, init);
      }
      return handler(url);
    })
  );
}

describe("GET /api/share-card", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders a valid PNG image with cache headers when upstreams succeed", async () => {
    stubUpstreamFetch((url) => {
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
            last_update: "2026-03-10T15:00:00-03:00",
          })
        );
      }
      if (url.includes("dolarapi")) {
        return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
      }
      return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
    });

    const request = new NextRequest(
      "http://localhost:3000/api/share-card?exchange=belo"
    );
    const response = await GET(request);
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("image/png");
    expect(response.headers.get("Cache-Control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300"
    );
    expect(Array.from(bytes.slice(0, 4))).toEqual(PNG_SIGNATURE);
  });

  it("degrades gracefully to a valid PNG when secondary upstreams fail", async () => {
    stubUpstreamFetch((url) => {
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
            last_update: "2026-03-10T15:00:00-03:00",
          })
        );
      }
      return Promise.reject(new DOMException("Timed out", "TimeoutError"));
    });

    const request = new NextRequest(
      "http://localhost:3000/api/share-card?exchange=belo"
    );
    const response = await GET(request);
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("image/png");
    expect(Array.from(bytes.slice(0, 4))).toEqual(PNG_SIGNATURE);
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 400 without public cache header when exchange query param is unsupported", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const response = await GET(
      new NextRequest("http://localhost:3000/api/share-card?exchange=unknown")
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(body.error).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 502 without public cache header when Bluelytics fails", async () => {
    stubUpstreamFetch(() =>
      Promise.resolve(new Response(null, { status: 503 }))
    );

    const response = await GET(
      new NextRequest("http://localhost:3000/api/share-card")
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(body.error).toBeTruthy();
    expect(console.error).toHaveBeenCalled();
  });
});
