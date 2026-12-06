import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/graph", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns 400 when start or end query params are invalid, legacy placeholders, or inverted", async () => {
    const badStart = await GET(
      new NextRequest("http://localhost:3000/api/graph?start=bad")
    );
    expect(badStart.status).toBe(400);

    const legacyPlaceholder = await GET(
      new NextRequest("http://localhost:3000/api/graph?start=n&end=n")
    );
    expect(legacyPlaceholder.status).toBe(400);

    const badEnd = await GET(
      new NextRequest(
        "http://localhost:3000/api/graph?start=2026-03-01&end=2026-02-30"
      )
    );
    expect(badEnd.status).toBe(400);

    const inverted = await GET(
      new NextRequest(
        "http://localhost:3000/api/graph?start=2026-03-10&end=2026-03-01"
      )
    );
    expect(inverted.status).toBe(400);
  });

  it("returns merged weekday and weekend points with crypto/MEP and cache headers for start and end query params", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/cripto")) {
        return Promise.resolve(
          jsonResponse([
            { casa: "cripto", compra: 1200, venta: 1215, fecha: "2026-03-06" },
            { casa: "cripto", compra: 1210, venta: 1225, fecha: "2026-03-07" },
            { casa: "cripto", compra: 1215, venta: 1230, fecha: "2026-03-09" },
          ])
        );
      }
      if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/bolsa")) {
        return Promise.resolve(
          jsonResponse([
            { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-06" },
            { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-07" },
            { casa: "bolsa", compra: 1240, venta: 1255, fecha: "2026-03-09" },
          ])
        );
      }
      return Promise.resolve(
        jsonResponse([
          { date: "2026-03-09", source: "Oficial", value_sell: 1050, value_buy: 1010 },
          { date: "2026-03-09", source: "Blue", value_sell: 1220, value_buy: 1200 },
          { date: "2026-03-07", source: "Oficial", value_sell: 1045, value_buy: 1005 },
          { date: "2026-03-07", source: "Blue", value_sell: 1215, value_buy: 1195 },
          { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
          { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
        ])
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/graph?start=2026-03-06&end=2026-03-09"
      )
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, s-maxage=300, stale-while-revalidate=600"
    );
    expect(body.points).toEqual([
      {
        date: "2026-03-06",
        oficialSell: 1040,
        oficialBuy: 1000,
        blueSell: 1210,
        blueBuy: 1190,
        cryptoSell: 1215,
        cryptoBuy: 1200,
        mepSell: 1245,
        mepBuy: 1230,
        brechaSell: ((1210 - 1040) / 1040) * 100,
      },
      {
        date: "2026-03-07",
        oficialSell: null,
        oficialBuy: null,
        blueSell: null,
        blueBuy: null,
        cryptoSell: 1225,
        cryptoBuy: 1210,
        mepSell: null,
        mepBuy: null,
        brechaSell: null,
      },
      {
        date: "2026-03-09",
        oficialSell: 1050,
        oficialBuy: 1010,
        blueSell: 1220,
        blueBuy: 1200,
        cryptoSell: 1230,
        cryptoBuy: 1215,
        mepSell: 1255,
        mepBuy: 1240,
        brechaSell: ((1220 - 1050) / 1050) * 100,
      },
    ]);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-06", 1040, 1000, 1210, 1190, 1215, 1200],
      ["2026-03-07", null, null, null, null, 1225, 1210],
      ["2026-03-09", 1050, 1010, 1220, 1200, 1230, 1215],
    ]);
  });

  it("degrades gracefully and still returns Oficial/Blue when ArgentinaDatos fails", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("evolution.json")) {
        return Promise.resolve(
          jsonResponse([
            { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
            { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          ])
        );
      }
      return Promise.reject(new DOMException("Timed out", "TimeoutError"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/graph?start=2026-03-06&end=2026-03-06"
      )
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.points).toEqual([
      {
        date: "2026-03-06",
        oficialSell: 1040,
        oficialBuy: 1000,
        blueSell: 1210,
        blueBuy: 1190,
        cryptoSell: null,
        cryptoBuy: null,
        mepSell: null,
        mepBuy: null,
        brechaSell: ((1210 - 1040) / 1040) * 100,
      },
    ]);
    expect(console.error).toHaveBeenCalled();
  });

  it("returns default 30-weekday ART range when no query params are provided and includes live todayMep", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T01:30:00.000Z"));

    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("evolution.json")) {
        return Promise.resolve(
          jsonResponse([
            { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
            { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          ])
        );
      }
      if (url.includes("dolarapi")) {
        return Promise.resolve(
          jsonResponse([
            { casa: "bolsa", compra: 1240, venta: 1255 },
          ])
        );
      }
      if (url.includes("argentinadatos")) {
        return Promise.resolve(jsonResponse([]));
      }
      return Promise.resolve(
        jsonResponse({
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new NextRequest("http://localhost:3000/api/graph"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
      ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
    ]);
    expect(body.points).toEqual([
      {
        date: "2026-03-06",
        oficialSell: 1040,
        oficialBuy: 1000,
        blueSell: 1210,
        blueBuy: 1190,
        cryptoSell: null,
        cryptoBuy: null,
        mepSell: null,
        mepBuy: null,
        brechaSell: ((1210 - 1040) / 1040) * 100,
      },
      {
        date: "2026-03-09",
        oficialSell: 1050,
        oficialBuy: 1010,
        blueSell: 1220,
        blueBuy: 1200,
        cryptoSell: null,
        cryptoBuy: null,
        mepSell: 1255,
        mepBuy: 1240,
        brechaSell: ((1220 - 1050) / 1050) * 100,
      },
    ]);
  });

  it("anchors the 30-weekday window at end when only end query param is provided", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T15:00:00.000Z"));

    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("argentinadatos")) {
        return Promise.resolve(jsonResponse([]));
      }
      return Promise.resolve(
        jsonResponse([
          { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
          { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          { date: "2026-03-05", source: "Oficial", value_sell: 1030, value_buy: 990 },
          { date: "2026-03-05", source: "Blue", value_sell: 1200, value_buy: 1180 },
        ])
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new NextRequest("http://localhost:3000/api/graph?end=2026-03-06")
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes("latest"))
    ).toBe(false);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-05", 1030, 990, 1200, 1180, 0, 0],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
    ]);
  });

  it("returns 502 without public cache header when upstream fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("Network unavailable")))
    );

    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/graph?start=2026-03-01&end=2026-03-09"
      )
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(body.error).toBeTruthy();
  });
});
