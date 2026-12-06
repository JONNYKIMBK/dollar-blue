import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/today", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns quotes, cache headers, and passes timeout signals to upstream fetches", async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request, _init?: RequestInit) => {
        void _init;
        const url = String(input);
        if (url.includes("bluelytics")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
              last_update: "2026-03-10T15:00:00-03:00",
            })
          );
        }
        return Promise.resolve(jsonResponse({ ask: 1235, bid: 1215 }));
      }
    );
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest(
      "http://localhost:3000/api/today?exchange=lemoncash"
    );
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300"
    );
    expect(body).toEqual({
      oficial: { value_sell: 1050, value_buy: 1010 },
      blue: { value_sell: 1220, value_buy: 1200 },
      crypto: { value_sell: 1235, value_buy: 1215 },
      exchange: "lemoncash",
      cryptoAvailable: true,
      lastUpdate: "2026-03-10T15:00:00-03:00",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("falls back to binance when exchange query param is unsupported", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1000, value_buy: 980 },
            blue: { value_sell: 1200, value_buy: 1180 },
          })
        );
      }
      return Promise.resolve(jsonResponse({ ask: 1210, bid: 1190 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest(
      "http://localhost:3000/api/today?exchange=invalid-exchange"
    );
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.exchange).toBe("binance");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://criptoya.com/api/binance/usdt/ars/0.1",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("degrades gracefully with cryptoAvailable false and logs when CriptoYa fails", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1000, value_buy: 980 },
            blue: { value_sell: 1200, value_buy: 1180 },
          })
        );
      }
      return Promise.reject(new DOMException("Timed out", "TimeoutError"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/today");
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.cryptoAvailable).toBe(false);
    expect(body.crypto).toEqual({ value_sell: 0, value_buy: 0 });
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 502 without public cache header and logs when Bluelytics fails", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 503 })));
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/today");
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(body.error).toBeTruthy();
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 502 when Bluelytics returns non-numeric quote values", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: "bad", value_buy: 980 },
            blue: { value_sell: 1200, value_buy: 1180 },
          })
        );
      }
      return Promise.resolve(jsonResponse({ ask: 1210, bid: 1190 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/today");
    const response = await GET(request);

    expect(response.status).toBe(502);
    expect(console.error).toHaveBeenCalled();
  });
});
