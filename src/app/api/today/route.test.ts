import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const SAMPLE_EVOLUTION = [
  { date: "2026-03-09", source: "Oficial", value_sell: 1040, value_buy: 1000 },
  { date: "2026-03-09", source: "Blue", value_sell: 1200, value_buy: 1180 },
];

const SAMPLE_ARGENTINADATOS_CRIPTO = [
  { casa: "cripto", compra: 1200, venta: 1220, fecha: "2026-03-09" },
];

const SAMPLE_ARGENTINADATOS_BOLSA = [
  { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-09" },
];

describe("GET /api/today", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns all quotes, exchange comparator, insights, cache headers, and passes timeout signals", async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request, _init?: RequestInit) => {
        void _init;
        const url = String(input);
        if (url.includes("bluelytics") && url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
              last_update: "2026-03-10T15:00:00-03:00",
            })
          );
        }
        if (url.includes("evolution.json")) {
          return Promise.resolve(jsonResponse(SAMPLE_EVOLUTION));
        }
        if (url.includes("argentinadatos") && url.includes("cripto")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_CRIPTO));
        }
        if (url.includes("argentinadatos") && url.includes("bolsa")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_BOLSA));
        }
        if (url.includes("dolarapi")) {
          return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
        }
        return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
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
    expect(body).toMatchObject({
      oficial: { value_sell: 1050, value_buy: 1010 },
      blue: { value_sell: 1220, value_buy: 1200 },
      crypto: { value_sell: 1235, value_buy: 1215 },
      mep: {
        value_sell: 1255,
        value_buy: 1240,
        updatedAt: "2026-03-10T21:00:00.000Z",
      },
      ccl: {
        value_sell: 1280,
        value_buy: 1265,
        updatedAt: "2026-03-10T21:00:00.000Z",
      },
      tarjeta: {
        value_sell: 1365,
        value_buy: null,
        updatedAt: "2026-03-10T18:00:00.000Z",
      },
      cryptoExchanges: [
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1210,
          value_buy: 1190,
          available: true,
          updatedAt: "2026-03-10T18:00:00.000Z",
        },
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 1220,
          value_buy: 1200,
          available: true,
          updatedAt: "2026-03-10T18:01:00.000Z",
        },
        {
          exchange: "bitsoalpha",
          label: "Bitso",
          value_sell: 1215,
          value_buy: 1195,
          available: true,
          updatedAt: "2026-03-10T18:02:00.000Z",
        },
        {
          exchange: "fiwind",
          label: "Fiwind",
          value_sell: 1225,
          value_buy: 1185,
          available: true,
          updatedAt: "2026-03-10T18:03:00.000Z",
        },
        {
          exchange: "lemoncash",
          label: "Lemon",
          value_sell: 1235,
          value_buy: 1215,
          available: true,
          updatedAt: "2026-03-10T18:04:00.000Z",
        },
      ],
      exchange: "lemoncash",
      cryptoAvailable: true,
      lastUpdate: "2026-03-10T15:00:00-03:00",
      sourceTimestamps: {
        bluelytics: "2026-03-10T15:00:00-03:00",
        criptoya: "2026-03-10T18:04:00.000Z",
        dolarApi: "2026-03-10T21:00:00.000Z",
      },
    });
    expect(body.insights.oficial.variation).toEqual({
      previousClose: 1040,
      previousDate: "2026-03-09",
      deltaArs: 10,
      deltaPercent: (10 / 1040) * 100,
      direction: "up",
    });
    expect(body.insights.blue.variation).toEqual({
      previousClose: 1200,
      previousDate: "2026-03-09",
      deltaArs: 20,
      deltaPercent: (20 / 1200) * 100,
      direction: "up",
    });
    expect(body.insights.crypto.variation).toEqual({
      previousClose: 1220,
      previousDate: "2026-03-09",
      deltaArs: 15,
      deltaPercent: (15 / 1220) * 100,
      direction: "up",
    });
    expect(body.insights.mep.variation).toEqual({
      previousClose: 1245,
      previousDate: "2026-03-09",
      deltaArs: 10,
      deltaPercent: (10 / 1245) * 100,
      direction: "up",
    });

    expect(fetchMock).toHaveBeenCalledTimes(6);
    for (const call of fetchMock.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("falls back to binance when exchange query param is unsupported", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics") && url.includes("latest")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1000, value_buy: 980 },
            blue: { value_sell: 1200, value_buy: 1180 },
          })
        );
      }
      if (url.includes("dolarapi")) {
        return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
      }
      return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest(
      "http://localhost:3000/api/today?exchange=invalid-exchange"
    );
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.exchange).toBe("binance");
    expect(body.crypto).toEqual({ value_sell: 1210, value_buy: 1190 });
  });

  it("degrades gracefully with cryptoAvailable false and null DolarApi rates when secondary upstreams fail", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics") && url.includes("latest")) {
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
    expect(body.mep).toBeNull();
    expect(body.ccl).toBeNull();
    expect(body.tarjeta).toBeNull();
    expect(body.insights.oficial.variation).toBeNull();
    expect(body.insights.blue.variation).toBeNull();
    expect(body.insights.crypto.variation).toBeNull();
    expect(body.insights.mep.variation).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 502 without public cache header and logs when Bluelytics fails", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 503 }))
    );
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
      if (url.includes("dolarapi")) {
        return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
      }
      return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://localhost:3000/api/today");
    const response = await GET(request);

    expect(response.status).toBe(502);
    expect(console.error).toHaveBeenCalled();
  });
});
