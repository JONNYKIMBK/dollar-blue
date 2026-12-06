import { cacheLife, cacheTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_TAGS,
  HISTORICAL_CACHE_LIFE,
  QUOTES_CACHE_LIFE,
  buildHistoricalIndex,
  getBluelyticsLatest,
  getCriptoYaAllQuotes,
  getCriptoYaQuote,
  getDolarApiDolares,
  getHistoricalIndex,
  getHistoricalRates,
  getInitialDashboardData,
  getTodayRates,
  normalizeCriptoYaAllQuotes,
  normalizeCriptoYaQuote,
  normalizeDolarApiDolares,
  normalizeLatestQuote,
  resolveGraphRange,
} from "@/lib/quotes";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_CRIPTOYA_ALL = {
  binance: { ask: 1769, bid: 1768.3 },
  belo: { ask: 1780, bid: 1760 },
  bitsoalpha: { ask: 1768.19, bid: 1760.74 },
  fiwind: { ask: 1775, bid: 1750 },
  lemoncash: { ask: 1788.96, bid: 1714.01 },
};

const SAMPLE_DOLARAPI = [
  { casa: "oficial", compra: 1010, venta: 1050 },
  { casa: "blue", compra: 1200, venta: 1220 },
  { casa: "bolsa", compra: 1240, venta: 1255 },
  { casa: "contadoconliqui", compra: 1265, venta: 1280 },
  { casa: "tarjeta", compra: 0, venta: 1365 },
];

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
      expect(normalizeCriptoYaQuote({ ask: 0, bid: 1215 })).toBeNull();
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

    it("normalizes DolarApi MEP, CCL, and Tarjeta quotes and treats zero buy as null", () => {
      expect(normalizeDolarApiDolares(SAMPLE_DOLARAPI)).toEqual({
        mep: { value_sell: 1255, value_buy: 1240 },
        ccl: { value_sell: 1280, value_buy: 1265 },
        tarjeta: { value_sell: 1365, value_buy: null },
      });

      expect(
        normalizeDolarApiDolares([
          null as unknown as { casa: string },
          { casa: "bolsa", compra: 1000, venta: 0 },
          { casa: "contadoconliqui", compra: null, venta: null },
        ])
      ).toEqual({
        mep: null,
        ccl: null,
        tarjeta: null,
      });
    });

    it("normalizes all 5 allowed CriptoYa exchanges and marks missing entries unavailable", () => {
      const result = normalizeCriptoYaAllQuotes({
        binance: { ask: 1769, bid: 1768.3 },
        belo: { ask: 1780, bid: 1760 },
        fiwind: { ask: 0, bid: 1750 },
      });

      expect(result).toEqual([
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1769,
          value_buy: 1768.3,
          available: true,
        },
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 1780,
          value_buy: 1760,
          available: true,
        },
        {
          exchange: "bitsoalpha",
          label: "Bitso",
          value_sell: 0,
          value_buy: 0,
          available: false,
        },
        {
          exchange: "fiwind",
          label: "Fiwind",
          value_sell: 0,
          value_buy: 0,
          available: false,
        },
        {
          exchange: "lemoncash",
          label: "Lemon",
          value_sell: 0,
          value_buy: 0,
          available: false,
        },
      ]);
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
    it("registers cacheLife and cacheTag for Bluelytics, DolarApi, and CriptoYa readers", async () => {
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
        if (url.includes("dolarapi")) {
          return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
        }
        if (url.includes("criptoya.com/api/usdt/ars")) {
          return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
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
      const dolarApi = await getDolarApiDolares();
      const allCrypto = await getCriptoYaAllQuotes();

      expect(latest.blue.value_sell).toBe(1220);
      expect(index["2026-03-09"]?.oficial.value_sell).toBe(1050);
      expect(dolarApi.mep?.value_sell).toBe(1255);
      expect(allCrypto).toHaveLength(5);
      expect(cacheLife).toHaveBeenCalledWith(QUOTES_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.bluelyticsLatest);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.dolarApi);
      expect(cacheTag).toHaveBeenCalledWith(
        CACHE_TAGS.criptoya,
        CACHE_TAGS.criptoyaAll
      );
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
      await expect(getCriptoYaQuote("buenbit")).rejects.toThrow(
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
      await expect(getDolarApiDolares()).rejects.toThrow("HTTP 503");
      await expect(getCriptoYaAllQuotes()).rejects.toThrow("HTTP 503");
    });
  });

  describe("shared orchestrators", () => {
    it("loads initial dashboard data in parallel with MEP/CCL/Tarjeta and 5 crypto exchanges", async () => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1000, value_buy: 960 },
              blue: { value_sell: 1250, value_buy: 1220 },
              last_update: "2026-03-09T15:00:00-03:00",
            })
          );
        }
        if (url.includes("evolution.json")) {
          return Promise.resolve(
            jsonResponse([
              { date: "2026-03-06", source: "Oficial", value_sell: 1000, value_buy: 950 },
              { date: "2026-03-06", source: "Blue", value_sell: 1200, value_buy: 1180 },
            ])
          );
        }
        if (url.includes("dolarapi")) {
          return Promise.resolve(jsonResponse(SAMPLE_DOLARAPI));
        }
        return Promise.resolve(jsonResponse(SAMPLE_CRIPTOYA_ALL));
      });
      vi.stubGlobal("fetch", fetchMock);

      const initial = await getInitialDashboardData({
        todayArt: "2026-03-09",
        exchange: "belo",
      });

      expect(initial.todayRates).toEqual({
        oficial: { value_sell: 1000, value_buy: 960 },
        blue: { value_sell: 1250, value_buy: 1220 },
        crypto: { value_sell: 1780, value_buy: 1760 },
        mep: { value_sell: 1255, value_buy: 1240 },
        ccl: { value_sell: 1280, value_buy: 1265 },
        tarjeta: { value_sell: 1365, value_buy: null },
        cryptoExchanges: normalizeCriptoYaAllQuotes(SAMPLE_CRIPTOYA_ALL),
        exchange: "belo",
        cryptoAvailable: true,
        lastUpdate: "2026-03-09T15:00:00-03:00",
      });
      expect(initial.graphPoints).toEqual([
        {
          date: "2026-03-06",
          oficialSell: 1000,
          oficialBuy: 950,
          blueSell: 1200,
          blueBuy: 1180,
          brechaSell: 20,
        },
        {
          date: "2026-03-09",
          oficialSell: 1000,
          oficialBuy: 960,
          blueSell: 1250,
          blueBuy: 1220,
          brechaSell: 25,
        },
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

    it("preserves todayRates when DolarApi, CriptoYa, and evolution fail", async () => {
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

      expect(initial.todayRates?.oficial).toEqual({
        value_sell: 1050,
        value_buy: 1010,
      });
      expect(initial.todayRates?.mep).toBeNull();
      expect(initial.todayRates?.ccl).toBeNull();
      expect(initial.todayRates?.tarjeta).toBeNull();
      expect(initial.todayRates?.cryptoAvailable).toBe(false);
      expect(initial.todayRates?.cryptoExchanges.every((e) => !e.available)).toBe(
        true
      );
      expect(initial.graphPoints).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });

    it("appends todayLatest when a startDate preset range includes todayArt and evolution lacks today", async () => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("latest")) {
          return Promise.resolve(
            jsonResponse({
              oficial: { value_sell: 1050, value_buy: 1010 },
              blue: { value_sell: 1220, value_buy: 1200 },
            })
          );
        }
        return Promise.resolve(
          jsonResponse([
            { date: "2026-03-06", source: "Oficial", value_sell: 1040, value_buy: 1000 },
            { date: "2026-03-06", source: "Blue", value_sell: 1210, value_buy: 1190 },
          ])
        );
      });
      vi.stubGlobal("fetch", fetchMock);

      const historical = await getHistoricalRates({
        startDate: "2026-03-02",
        endDate: "2026-03-09",
        todayArt: "2026-03-09",
      });

      expect(historical.ok).toBe(true);
      if (historical.ok) {
        expect(historical.data).toEqual([
          ["Fecha", "Valor oficial", "Valor blue"],
          ["2026-03-06", 1040, 1000, 1210, 1190, 0, 0],
          ["2026-03-09", 1050, 1010, 1220, 1200, 0, 0],
        ]);
      }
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
