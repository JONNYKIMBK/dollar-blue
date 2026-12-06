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

  it("returns ascending weekday rows and cache headers for start and end query params", async () => {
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
    expect(body.data).toEqual([
      ["Fecha", "Valor oficial", "Valor blue"],
      ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
      ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
    ]);
  });

  it("returns default 30-weekday ART range when no query params are provided", async () => {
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
  });

  it("anchors the 30-weekday window at end when only end query param is provided", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T15:00:00.000Z"));

    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse([
          { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
          { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          { date: "2026-03-05", source: "Oficial", value_sell: 1030, value_buy: 990 },
          { date: "2026-03-05", source: "Blue", value_sell: 1200, value_buy: 1180 },
        ])
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new NextRequest("http://localhost:3000/api/graph?end=2026-03-06")
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
