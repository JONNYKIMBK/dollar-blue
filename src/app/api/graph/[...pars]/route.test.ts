import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeContext(pars: string[]) {
  return { params: Promise.resolve({ pars }) };
}

describe("GET /api/graph/[...pars]", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns 400 when startDate or endDate is invalid or inverted", async () => {
    const req = new NextRequest("http://localhost:3000/api/graph/bad/n");
    const badStart = await GET(req, makeContext(["bad", "n"]));
    expect(badStart.status).toBe(400);

    const badEnd = await GET(req, makeContext(["2026-03-01", "2026-02-30"]));
    expect(badEnd.status).toBe(400);

    const inverted = await GET(req, makeContext(["2026-03-10", "2026-03-01"]));
    expect(inverted.status).toBe(400);
  });

  it("returns ascending weekday rows and cache headers for an explicit date range", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse([
          { date: "2026-03-09", source: "Oficial", value_sell: 1050, value_buy: 1010 },
          { date: "2026-03-09", source: "Blue", value_sell: 1220, value_buy: 1200 },
          { date: "2026-03-07", source: "Oficial", value_sell: 1045, value_buy: 1005 },
          { date: "2026-03-07", source: "Blue", value_sell: 1215, value_buy: 1195 },
          { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
          { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
        ])
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://localhost:3000/api/graph/2026-03-06/2026-03-09"
    );
    const response = await GET(req, makeContext(["2026-03-06", "2026-03-09"]));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, s-maxage=300, stale-while-revalidate=600"
    );
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
      ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.bluelytics.com.ar/v2/evolution.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("returns default 30-weekday range in ascending order using ART today date", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T01:30:00.000Z"));

    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("evolution.json")) {
        return Promise.resolve(
          jsonResponse([
            { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
            { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
            { date: "2026-03-05", source: "Oficial", value_sell: 1030, value_buy: 990 },
            { date: "2026-03-05", source: "Blue", value_sell: 1200, value_buy: 1180 },
          ])
        );
      }
      return Promise.resolve(
        jsonResponse({
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/graph/n/n");
    const response = await GET(req, makeContext(["n", "n"]));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-05", 1030, 990, 1200, 1180, 0, 0],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
      ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
    ]);
  });

  it("anchors the 30-weekday window at endDate when only endDate is provided", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T15:00:00.000Z"));

    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse([
          { date: "2026-03-09", source: "Oficial", value_sell: 1050, value_buy: 1010 },
          { date: "2026-03-09", source: "Blue", value_sell: 1220, value_buy: 1200 },
          { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
          { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          { date: "2026-03-05", source: "Oficial", value_sell: 1030, value_buy: 990 },
          { date: "2026-03-05", source: "Blue", value_sell: 1200, value_buy: 1180 },
        ])
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/graph/n/2026-03-06");
    const response = await GET(req, makeContext(["n", "2026-03-06"]));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-05", 1030, 990, 1200, 1180, 0, 0],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
    ]);
  });

  it("returns only the header row when a custom range has no matching entries", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse([])));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://localhost:3000/api/graph/2020-01-01/2020-01-05"
    );
    const response = await GET(req, makeContext(["2020-01-01", "2020-01-05"]));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([["Fecha", "Valor oficial", "Valor blue"]]);
  });

  it("still returns 200 and logs when optional CriptoYa fetch fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-09T15:00:00.000Z"));

    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("evolution.json")) {
        return Promise.resolve(jsonResponse([]));
      }
      if (url.includes("latest")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
          })
        );
      }
      return Promise.reject(new DOMException("Timed out", "TimeoutError"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/graph/n/n/binance");
    const response = await GET(req, makeContext(["n", "n", "binance"]));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
    ]);
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 502 without public cache header and logs when upstream fails", async () => {
    const fetchMock = vi.fn(() =>
      Promise.reject(new Error("Network unavailable"))
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://localhost:3000/api/graph/2026-03-01/2026-03-09"
    );
    const response = await GET(req, makeContext(["2026-03-01", "2026-03-09"]));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(body.error).toBeTruthy();
    expect(console.error).toHaveBeenCalled();
  });
});
