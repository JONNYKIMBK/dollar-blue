import { cacheLife, cacheTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_TAGS,
  HISTORICAL_CACHE_LIFE,
  QUOTES_CACHE_LIFE,
  buildHistoricalIndex,
  getBluelyticsLatest,
  getCriptoYaQuote,
  getHistoricalIndex,
  getHistoricalRates,
  getInitialDashboardData,
  getTodayRates,
  normalizeCriptoYaQuote,
  normalizeLatestQuote,
  resolveGraphRange,
} from "@/lib/quotes";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("quotes data layer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("pure normalization helpers", () => {
    it("normalizes valid Bluelytics and CriptoYa payloads and rejects non-numeric fields", () => {
      expect(
        normalizeLatestQuote({
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
          last_update: "2026-03-10T15:00:00-03:00",
        })
      ).toEqual({
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      });

      expect(
        normalizeLatestQuote({
          oficial: { value_sell: Number.NaN, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
        })
      ).toBeNull();

      expect(normalizeCriptoYaQuote({ ask: 1235, bid: 1215 })).toEqual({
        value_sell: 1235,
        value_buy: 1215,
      });
      expect(normalizeCriptoYaQuote({ ask: 1235 })).toBeNull();
      expect(
        normalizeLatestQuote({
          oficial: { value_sell: null as unknown as number, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
        })
      ).toBeNull();
      expect(
        normalizeCriptoYaQuote({
          ask: "" as unknown as number,
          bid: 1215,
        })
      ).toBeNull();
    });

    it("indexes only valid weekday entries that contain both Oficial and Blue quotes", () => {
      const index = buildHistoricalIndex([
        { date: "2026-03-09", source: "Oficial", value_sell: 1050, value_buy: 1010 },
        { date: "2026-03-09", source: "Blue", value_sell: 1220, value_buy: 1200 },
        { date: "2026-03-07", source: "Oficial", value_sell: 1045, value_buy: 1005 },
        { date: "2026-03-07", source: "Blue", value_sell: 1215, value_buy: 1195 },
        { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
        { date: "2026-02-30", source: "Oficial", value_sell: 1030, value_buy: 990 },
        { date: "2026-02-30", source: "Blue", value_sell: 1200, value_buy: 1180 },
      ]);

      expect(index).toEqual({
        "2026-03-09": {
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
        },
      });
    });

    it("validates graph date ranges and handles legacy placeholders only when allowed", () => {
      expect(resolveGraphRange("n", "n", "2026-03-10", false)).toEqual({
        ok: false,
        error: "Formato de fecha inicial inválido.",
      });
      expect(resolveGraphRange("n", "n", "2026-03-10", true)).toEqual({
        ok: true,
        startDate: undefined,
        endDate: "2026-03-10",
        todayArt: "2026-03-10",
      });
      expect(
        resolveGraphRange("2026-03-10", "2026-03-01", "2026-03-10")
      ).toEqual({
        ok: false,
        error: "La fecha inicial debe ser anterior o igual a la fecha final.",
      });
    });
  });

  describe("cached upstream readers", () => {
    it("registers cacheLife and cacheTag for Bluelytics latest and evolution readers", async () => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
              last_update: "2026-03-10T15:00:00-03:00",
            })
          );
        }
        return Promise.resolve(
          jsonResponse([
            { date: "2026-03-09", source: "Oficial", value_sell: 1050, value_buy: 1010 },
            { date: "2026-03-09", source: "Blue", value_sell: 1220, value_buy: 1200 },
          ])
        );
      });
      vi.stubGlobal("fetch", fetchMock);

      const latest = await getBluelyticsLatest();
      const index = await getHistoricalIndex();

      expect(latest.blue.value_sell).toBe(1220);
      expect(index["2026-03-09"]?.oficial.value_sell).toBe(1050);
      expect(cacheLife).toHaveBeenCalledWith(QUOTES_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.bluelyticsLatest);
      expect(cacheLife).toHaveBeenCalledWith(HISTORICAL_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.bluelyticsEvolution);
    });

    it("registers cacheLife and cacheTag for CriptoYa and rejects unsupported exchanges or non-OK responses", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(jsonResponse({ ask: 1235, bid: 1215 })))
      );

      const quote = await getCriptoYaQuote("lemoncash");

      expect(quote).toEqual({ value_sell: 1235, value_buy: 1215 });
      expect(cacheLife).toHaveBeenCalledWith(QUOTES_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(
        CACHE_TAGS.criptoya,
        `${CACHE_TAGS.criptoya}-lemoncash`
      );

      await expect(getCriptoYaQuote("../evil")).rejects.toThrow(
        "Unsupported exchange"
      );

      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(new Response(null, { status: 502 })))
      );
      await expect(getCriptoYaQuote("binance")).rejects.toThrow("HTTP 502");
    });

    it("throws on non-OK upstream responses so errors are not cached", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(new Response(null, { status: 503 })))
      );

      await expect(getBluelyticsLatest()).rejects.toThrow("HTTP 503");
      await expect(getHistoricalIndex()).rejects.toThrow("HTTP 503");
    });
  });

  describe("shared orchestrators", () => {
    it("loads initial dashboard data in parallel with a single Bluelytics latest request", async () => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
              last_update: "2026-03-09T15:00:00-03:00",
            })
          );
        }
        if (url.includes("evolution.json")) {
          return Promise.resolve(
            jsonResponse([
              { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
              { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
            ])
          );
        }
        return Promise.resolve(jsonResponse({ ask: 1235, bid: 1215 }));
      });
      vi.stubGlobal("fetch", fetchMock);

      const initial = await getInitialDashboardData("2026-03-09");

      expect(initial.todayRates).toEqual({
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        crypto: { value_sell: 1235, value_buy: 1215 },
        exchange: "binance",
        cryptoAvailable: true,
        lastUpdate: "2026-03-09T15:00:00-03:00",
      });
      expect(initial.graphPoints).toEqual([
        { date: "2026-03-06", oficialSell: 1040, blueSell: 1210 },
        { date: "2026-03-09", oficialSell: 1050, blueSell: 1220 },
      ]);

      const latestCalls = fetchMock.mock.calls.filter((call) =>
        String(call[0]).includes("bluelytics.com.ar/v2/latest")
      );
      expect(latestCalls).toHaveLength(1);
    });

    it("degrades gracefully in initial dashboard data when upstreams fail", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.reject(new Error("Upstream unavailable")))
      );

      const initial = await getInitialDashboardData("2026-03-09");

      expect(initial).toEqual({
        todayRates: null,
        graphPoints: null,
      });
      expect(console.error).toHaveBeenCalled();
    });

    it("preserves todayRates with cryptoAvailable false when CriptoYa and evolution fail", async () => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
              last_update: "2026-03-09T15:00:00-03:00",
            })
          );
        }
        return Promise.reject(new Error("Upstream unavailable"));
      });
      vi.stubGlobal("fetch", fetchMock);

      const initial = await getInitialDashboardData("2026-03-09");

      expect(initial.todayRates).toEqual({
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        crypto: { value_sell: 0, value_buy: 0 },
        exchange: "binance",
        cryptoAvailable: false,
        lastUpdate: "2026-03-09T15:00:00-03:00",
      });
      expect(initial.graphPoints).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });

    it("returns structured failure when getTodayRates or getHistoricalRates fail upstream", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(new Response(null, { status: 500 })))
      );

      const today = await getTodayRates("binance");
      const historical = await getHistoricalRates({
        startDate: "2026-03-01",
        endDate: "2026-03-09",
      });

      expect(today.ok).toBe(false);
      expect(historical.ok).toBe(false);
    });
  });
});
