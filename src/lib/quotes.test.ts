import { cacheLife, cacheTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_TAGS,
  HISTORICAL_CACHE_LIFE,
  QUOTES_CACHE_LIFE,
  buildArgentinaDatosIndex,
  buildHistoricalIndex,
  buildHistoricalPoints,
  buildQuoteInsights,
  extractSparklinePoints,
  getArgentinaDatosCriptoHistory,
  getArgentinaDatosMepHistory,
  getBluelyticsLatest,
  getCriptoYaAllQuotes,
  getCriptoYaQuote,
  getDolarApiDolares,
  getHistoricalIndex,
  getHistoricalRates,
  getHistoricalSeries,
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
  binance: { ask: 1769, bid: 1768.3, time: 1773072000 },
  belo: { ask: 1780, bid: 1760, time: 1773072060 },
  bitsoalpha: { ask: 1768.19, bid: 1760.74, time: 1773072120 },
  fiwind: { ask: 1775, bid: 1750, time: 1773072180 },
  lemoncash: { ask: 1788.96, bid: 1714.01, time: 1773072240 },
};

const SAMPLE_DOLARAPI = [
  {
    casa: "oficial",
    compra: 1010,
    venta: 1050,
    fechaActualizacion: "2026-03-09T18:00:00.000Z",
  },
  {
    casa: "blue",
    compra: 1200,
    venta: 1220,
    fechaActualizacion: "2026-03-09T18:00:00.000Z",
  },
  {
    casa: "bolsa",
    compra: 1240,
    venta: 1255,
    fechaActualizacion: "2026-03-09T21:00:00.000Z",
  },
  {
    casa: "contadoconliqui",
    compra: 1265,
    venta: 1280,
    fechaActualizacion: "2026-03-09T21:00:00.000Z",
  },
  {
    casa: "tarjeta",
    compra: 0,
    venta: 1365,
    fechaActualizacion: "2026-03-09T18:00:00.000Z",
  },
];

const SAMPLE_ARGENTINADATOS_CRIPTO = [
  { casa: "cripto", compra: 1200, venta: 1215, fecha: "2026-03-06" },
  { casa: "cripto", compra: 1210, venta: 1225, fecha: "2026-03-07" },
  { casa: "cripto", compra: 1212, venta: 1228, fecha: "2026-03-08" },
  { casa: "cripto", compra: 1220, venta: 1235, fecha: "2026-03-09" },
];

const SAMPLE_ARGENTINADATOS_BOLSA = [
  { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-06" },
  { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-07" },
  { casa: "bolsa", compra: 1230, venta: 1245, fecha: "2026-03-08" },
  { casa: "bolsa", compra: 1240, venta: 1255, fecha: "2026-03-09" },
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

    it("normalizes DolarApi MEP, CCL, and Tarjeta quotes with timestamps and treats zero buy as null", () => {
      expect(normalizeDolarApiDolares(SAMPLE_DOLARAPI)).toEqual({
        mep: {
          value_sell: 1255,
          value_buy: 1240,
          updatedAt: "2026-03-09T21:00:00.000Z",
        },
        ccl: {
          value_sell: 1280,
          value_buy: 1265,
          updatedAt: "2026-03-09T21:00:00.000Z",
        },
        tarjeta: {
          value_sell: 1365,
          value_buy: null,
          updatedAt: "2026-03-09T18:00:00.000Z",
        },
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

    it("normalizes all 5 allowed CriptoYa exchanges with epoch timestamps and marks missing entries unavailable", () => {
      const result = normalizeCriptoYaAllQuotes({
        binance: { ask: 1769, bid: 1768.3, time: 1773072000 },
        belo: { ask: 1780, bid: 1760, time: 1773072060 },
        fiwind: { ask: 0, bid: 1750, time: 1773072180 },
      });

      expect(result).toEqual([
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1769,
          value_buy: 1768.3,
          available: true,
          updatedAt: "2026-03-09T16:00:00.000Z",
        },
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 1780,
          value_buy: 1760,
          available: true,
          updatedAt: "2026-03-09T16:01:00.000Z",
        },
        {
          exchange: "bitsoalpha",
          label: "Bitso",
          value_sell: 0,
          value_buy: 0,
          available: false,
          updatedAt: null,
        },
        {
          exchange: "fiwind",
          label: "Fiwind",
          value_sell: 0,
          value_buy: 0,
          available: false,
          updatedAt: null,
        },
        {
          exchange: "lemoncash",
          label: "Lemon",
          value_sell: 0,
          value_buy: 0,
          available: false,
          updatedAt: null,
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

    it("keeps weekend dates for ArgentinaDatos cripto and filters weekends for MEP bolsa", () => {
      const cryptoIndex = buildArgentinaDatosIndex(
        [
          ...SAMPLE_ARGENTINADATOS_CRIPTO,
          { casa: "cripto", compra: 1200, venta: 0, fecha: "2026-03-10" },
          { casa: "cripto", compra: 1200, venta: 1250, fecha: "2026-02-30" },
        ],
        { weekdaysOnly: false }
      );
      const mepIndex = buildArgentinaDatosIndex(SAMPLE_ARGENTINADATOS_BOLSA, {
        weekdaysOnly: true,
      });

      expect(Object.keys(cryptoIndex)).toEqual([
        "2026-03-06",
        "2026-03-07",
        "2026-03-08",
        "2026-03-09",
      ]);
      expect(Object.keys(mepIndex)).toEqual(["2026-03-06", "2026-03-09"]);
    });

    it("merges Bluelytics, Cripto, and MEP series with null on non-trading weekend days", () => {
      const points = buildHistoricalPoints({
        index: {
          "2026-03-06": {
            oficial: { value_sell: 1040, value_buy: 1000 },
            blue: { value_sell: 1210, value_buy: 1190 },
          },
        },
        cryptoIndex: buildArgentinaDatosIndex(SAMPLE_ARGENTINADATOS_CRIPTO, {
          weekdaysOnly: false,
        }),
        mepIndex: buildArgentinaDatosIndex(SAMPLE_ARGENTINADATOS_BOLSA, {
          weekdaysOnly: true,
        }),
        startDate: "2026-03-06",
        endDate: "2026-03-08",
        todayArt: "2026-03-08",
        todayLatest: {
          oficial: { value_sell: 1040, value_buy: 1000 },
          blue: { value_sell: 1210, value_buy: 1190 },
          lastUpdate: "2026-03-06T18:00:00-03:00",
        },
        todayCrypto: { value_sell: 1232, value_buy: 1218 },
        todayMep: { value_sell: 1245, value_buy: 1230 },
      });

      expect(points).toEqual([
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
          date: "2026-03-08",
          oficialSell: null,
          oficialBuy: null,
          blueSell: null,
          blueBuy: null,
          cryptoSell: 1228,
          cryptoBuy: 1212,
          mepSell: null,
          mepBuy: null,
          brechaSell: null,
        },
      ]);
    });

    it("handles default 30-weekday window on a weekend todayArt and uses todayMep fallback on weekdays", () => {
      const weekendDefaultPoints = buildHistoricalPoints({
        index: {
          "2026-03-06": {
            oficial: { value_sell: 1040, value_buy: 1000 },
            blue: { value_sell: 1210, value_buy: 1190 },
          },
        },
        cryptoIndex: {
          "2026-03-07": { value_sell: 1225, value_buy: 1210 },
        },
        endDate: "2026-03-08",
        todayArt: "2026-03-08",
        todayLatest: null,
        todayCrypto: { value_sell: 1232, value_buy: 1218 },
      });

      expect(weekendDefaultPoints.map((p) => p.date)).toEqual([
        "2026-03-06",
        "2026-03-07",
        "2026-03-08",
      ]);
      expect(weekendDefaultPoints[2]).toEqual({
        date: "2026-03-08",
        oficialSell: null,
        oficialBuy: null,
        blueSell: null,
        blueBuy: null,
        cryptoSell: 1232,
        cryptoBuy: 1218,
        mepSell: null,
        mepBuy: null,
        brechaSell: null,
      });

      const weekdayMepFallback = buildHistoricalPoints({
        index: {},
        mepIndex: {},
        startDate: "2026-03-09",
        endDate: "2026-03-09",
        todayArt: "2026-03-09",
        todayLatest: {
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
          lastUpdate: "2026-03-09T15:00:00-03:00",
        },
        todayCrypto: null,
        todayMep: { value_sell: 1255, value_buy: 1240 },
      });

      expect(weekdayMepFallback).toEqual([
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

    it("extracts up to 7 sorted, deduplicated positive sparkline points", () => {
      const points = extractSparklinePoints([
        { date: "2026-03-09", value: 1220 },
        { date: "2026-03-01", value: 1100 },
        { date: "2026-03-02", value: 1110 },
        { date: "2026-03-03", value: 1120 },
        { date: "2026-03-04", value: 1130 },
        { date: "2026-03-05", value: 1140 },
        { date: "2026-03-06", value: 1150 },
        { date: "2026-03-07", value: 1160 },
        { date: "2026-03-08", value: 1170 },
        { date: "2026-03-09", value: 1230 },
        { date: "2026-03-10", value: 0 },
        { date: "invalid", value: 1200 },
      ]);

      expect(points).toEqual([
        { date: "2026-03-03", value: 1120 },
        { date: "2026-03-04", value: 1130 },
        { date: "2026-03-05", value: 1140 },
        { date: "2026-03-06", value: 1150 },
        { date: "2026-03-07", value: 1160 },
        { date: "2026-03-08", value: 1170 },
        { date: "2026-03-09", value: 1230 },
      ]);
      expect(extractSparklinePoints([], 7)).toEqual([]);
      expect(extractSparklinePoints([{ date: "2026-03-09", value: 1200 }], 0)).toEqual([]);
    });

    it("computes weekday and weekend daily variations and degrades cleanly when history is missing", () => {
      const weekendInsights = buildQuoteInsights({
        index: {
          "2026-03-05": {
            oficial: { value_sell: 1030, value_buy: 990 },
            blue: { value_sell: 1230, value_buy: 1210 },
          },
          "2026-03-06": {
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
          },
        },
        cryptoIndex: {
          "2026-03-06": { value_sell: 1215, value_buy: 1200 },
          "2026-03-07": { value_sell: 1225, value_buy: 1210 },
        },
        mepIndex: {
          "2026-03-05": { value_sell: 1255, value_buy: 1240 },
          "2026-03-06": { value_sell: 1255, value_buy: 1240 },
        },
        todayArt: "2026-03-08",
        todayLatest: {
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
          lastUpdate: "2026-03-06T18:00:00-03:00",
        },
        todayCrypto: { value_sell: 1210, value_buy: 1190 },
        cryptoUpdatedAt: "2026-03-08T17:00:00-03:00",
        todayMep: {
          value_sell: 1255,
          value_buy: 1240,
          updatedAt: "2026-03-06T20:30:00.000Z",
        },
      });

      expect(weekendInsights.oficial?.variation).toEqual({
        previousClose: 1030,
        previousDate: "2026-03-05",
        deltaArs: 20,
        deltaPercent: (20 / 1030) * 100,
        direction: "up",
      });
      expect(weekendInsights.blue?.variation).toEqual({
        previousClose: 1230,
        previousDate: "2026-03-05",
        deltaArs: -10,
        deltaPercent: (-10 / 1230) * 100,
        direction: "down",
      });
      expect(weekendInsights.crypto?.variation).toEqual({
        previousClose: 1225,
        previousDate: "2026-03-07",
        deltaArs: -15,
        deltaPercent: (-15 / 1225) * 100,
        direction: "down",
      });
      expect(weekendInsights.mep?.variation).toEqual({
        previousClose: 1255,
        previousDate: "2026-03-05",
        deltaArs: 0,
        deltaPercent: 0,
        direction: "flat",
      });
      expect(weekendInsights.oficial?.sparkline7d).toEqual([
        { date: "2026-03-05", value: 1030 },
        { date: "2026-03-06", value: 1050 },
      ]);
      expect(weekendInsights.crypto?.sparkline7d).toEqual([
        { date: "2026-03-06", value: 1215 },
        { date: "2026-03-07", value: 1225 },
        { date: "2026-03-08", value: 1210 },
      ]);

      const degradedInsights = buildQuoteInsights({
        index: {},
        cryptoIndex: {},
        mepIndex: {},
        todayArt: "2026-03-09",
        todayLatest: {
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
          lastUpdate: "2026-03-09T15:00:00-03:00",
        },
        todayCrypto: null,
        todayMep: null,
      });

      expect(degradedInsights.oficial?.variation).toBeNull();
      expect(degradedInsights.blue?.variation).toBeNull();
      expect(degradedInsights.crypto?.variation).toBeNull();
      expect(degradedInsights.mep?.variation).toBeNull();
      expect(degradedInsights.crypto?.sparkline7d).toEqual([]);
      expect(degradedInsights.mep?.sparkline7d).toEqual([]);

      const weekdayHolidayInsights = buildQuoteInsights({
        index: {
          "2026-03-05": {
            oficial: { value_sell: 1030, value_buy: 990 },
            blue: { value_sell: 1210, value_buy: 1190 },
          },
          "2026-03-06": {
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
          },
        },
        cryptoIndex: {
          "2026-03-08": { value_sell: 1228, value_buy: 1212 },
        },
        todayArt: "2026-03-09",
        todayLatest: {
          oficial: { value_sell: 1050, value_buy: 1010 },
          blue: { value_sell: 1220, value_buy: 1200 },
          lastUpdate: "2026-03-06T18:00:00-03:00",
        },
        todayCrypto: null,
        todayMep: null,
      });

      expect(weekdayHolidayInsights.oficial?.sparkline7d).toEqual([
        { date: "2026-03-05", value: 1030 },
        { date: "2026-03-06", value: 1050 },
      ]);
      expect(weekdayHolidayInsights.crypto?.variation).toBeNull();
      expect(weekdayHolidayInsights.crypto?.previousClose).toEqual({
        date: "2026-03-08",
        value: 1228,
      });
    });
  });

  describe("cached upstream readers", () => {
    it("registers cacheLife and cacheTag for Bluelytics, DolarApi, CriptoYa, and ArgentinaDatos readers", async () => {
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
        if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/cripto")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_CRIPTO));
        }
        if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/bolsa")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_BOLSA));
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
      const cryptoHistory = await getArgentinaDatosCriptoHistory();
      const mepHistory = await getArgentinaDatosMepHistory();

      expect(latest.blue.value_sell).toBe(1220);
      expect(index["2026-03-09"]?.oficial.value_sell).toBe(1050);
      expect(dolarApi.mep?.value_sell).toBe(1255);
      expect(allCrypto).toHaveLength(5);
      expect(cryptoHistory["2026-03-07"]?.value_sell).toBe(1225);
      expect(mepHistory["2026-03-07"]).toBeUndefined();
      expect(mepHistory["2026-03-09"]?.value_sell).toBe(1255);
      expect(cacheLife).toHaveBeenCalledWith(QUOTES_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.bluelyticsLatest);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.dolarApi);
      expect(cacheTag).toHaveBeenCalledWith(
        CACHE_TAGS.criptoya,
        CACHE_TAGS.criptoyaAll
      );
      expect(cacheLife).toHaveBeenCalledWith(HISTORICAL_CACHE_LIFE);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.bluelyticsEvolution);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.argentinaDatosCripto);
      expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.argentinaDatosBolsa);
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
      await expect(getArgentinaDatosCriptoHistory()).rejects.toThrow("HTTP 503");
      await expect(getArgentinaDatosMepHistory()).rejects.toThrow("HTTP 503");
    });
  });

  describe("shared orchestrators", () => {
    it("loads initial dashboard data in parallel with MEP/CCL/Tarjeta, source timestamps, and crypto/MEP history", async () => {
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
        if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/cripto")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_CRIPTO));
        }
        if (url.includes("argentinadatos.com/v1/cotizaciones/dolares/bolsa")) {
          return Promise.resolve(jsonResponse(SAMPLE_ARGENTINADATOS_BOLSA));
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
        mep: {
          value_sell: 1255,
          value_buy: 1240,
          updatedAt: "2026-03-09T21:00:00.000Z",
        },
        ccl: {
          value_sell: 1280,
          value_buy: 1265,
          updatedAt: "2026-03-09T21:00:00.000Z",
        },
        tarjeta: {
          value_sell: 1365,
          value_buy: null,
          updatedAt: "2026-03-09T18:00:00.000Z",
        },
        cryptoExchanges: normalizeCriptoYaAllQuotes(SAMPLE_CRIPTOYA_ALL),
        exchange: "belo",
        cryptoAvailable: true,
        lastUpdate: "2026-03-09T15:00:00-03:00",
        sourceTimestamps: {
          bluelytics: "2026-03-09T15:00:00-03:00",
          criptoya: "2026-03-09T16:01:00.000Z",
          dolarApi: "2026-03-09T21:00:00.000Z",
        },
        insights: {
          oficial: {
            variation: {
              previousClose: 1000,
              previousDate: "2026-03-06",
              deltaArs: 0,
              deltaPercent: 0,
              direction: "flat",
            },
            previousClose: { date: "2026-03-06", value: 1000 },
            sparkline7d: [
              { date: "2026-03-06", value: 1000 },
              { date: "2026-03-09", value: 1000 },
            ],
          },
          blue: {
            variation: {
              previousClose: 1200,
              previousDate: "2026-03-06",
              deltaArs: 50,
              deltaPercent: (50 / 1200) * 100,
              direction: "up",
            },
            previousClose: { date: "2026-03-06", value: 1200 },
            sparkline7d: [
              { date: "2026-03-06", value: 1200 },
              { date: "2026-03-09", value: 1250 },
            ],
          },
          crypto: {
            variation: {
              previousClose: 1228,
              previousDate: "2026-03-08",
              deltaArs: 552,
              deltaPercent: (552 / 1228) * 100,
              direction: "up",
            },
            previousClose: { date: "2026-03-08", value: 1228 },
            sparkline7d: [
              { date: "2026-03-06", value: 1215 },
              { date: "2026-03-07", value: 1225 },
              { date: "2026-03-08", value: 1228 },
              { date: "2026-03-09", value: 1780 },
            ],
          },
          mep: {
            variation: {
              previousClose: 1245,
              previousDate: "2026-03-06",
              deltaArs: 10,
              deltaPercent: (10 / 1245) * 100,
              direction: "up",
            },
            previousClose: { date: "2026-03-06", value: 1245 },
            sparkline7d: [
              { date: "2026-03-06", value: 1245 },
              { date: "2026-03-09", value: 1255 },
            ],
          },
        },
      });
      expect(initial.graphPoints).toEqual([
        {
          date: "2026-03-06",
          oficialSell: 1000,
          oficialBuy: 950,
          blueSell: 1200,
          blueBuy: 1180,
          cryptoSell: 1215,
          cryptoBuy: 1200,
          mepSell: 1245,
          mepBuy: 1230,
          brechaSell: 20,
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
          date: "2026-03-08",
          oficialSell: null,
          oficialBuy: null,
          blueSell: null,
          blueBuy: null,
          cryptoSell: 1228,
          cryptoBuy: 1212,
          mepSell: null,
          mepBuy: null,
          brechaSell: null,
        },
        {
          date: "2026-03-09",
          oficialSell: 1000,
          oficialBuy: 960,
          blueSell: 1250,
          blueBuy: 1220,
          cryptoSell: 1235,
          cryptoBuy: 1220,
          mepSell: 1255,
          mepBuy: 1240,
          brechaSell: 25,
        },
      ]);

      const latestCalls = fetchMock.mock.calls.filter((call) =>
        String(call[0]).includes("bluelytics.com.ar/v2/latest")
      );
      expect(latestCalls).toHaveLength(1);
    });

    it("degrades gracefully in getHistoricalSeries when ArgentinaDatos fails", async () => {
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

      const result = await getHistoricalSeries({
        startDate: "2026-03-06",
        endDate: "2026-03-06",
        todayArt: "2026-03-09",
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.points).toEqual([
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
      }
      expect(console.error).toHaveBeenCalled();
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
