import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GRAPH_QUOTE_OPTIONS,
  QUOTE_COLORS,
  QUOTE_DEFINITIONS,
  calculateBrechaPercent,
  calculateCryptoSpreadPercent,
  calculateDailyVariation,
  compareIsoDates,
  computePresetDateRange,
  convertAmount,
  findBestCryptoExchanges,
  formatArtDate,
  formatDecimalAr,
  formatFullIsoDate,
  formatIntegerAr,
  formatLastUpdateArt,
  formatPercentAr,
  formatShortIsoDate,
  formatShortUpdateArt,
  formatUtcDate,
  isDefaultGraphQuotes,
  isPositiveFiniteNumber,
  isValidIsoDate,
  isValidUsdAmountInput,
  isWeekdayUtc,
  logApiError,
  mapGraphTableToPoints,
  normalizeEpochTimestamp,
  normalizeIsoTimestamp,
  parseAllowedExchange,
  parseUsdAmountInput,
  parseUtcDate,
  parseValidIsoDate,
  pickLatestTimestamp,
  resolveConversionDirection,
  resolveExchange,
  resolveGraphQuotes,
  resolveGraphRangePreset,
  resolveGraphSeries,
  selectCryptoQuote,
  serializeError,
  sortCryptoExchangesBySpread,
} from "@/lib/currency";

describe("currency helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("resolveExchange", () => {
    it("returns the requested exchange when allowed", () => {
      expect(resolveExchange("lemoncash")).toBe("lemoncash");
      expect(resolveExchange("belo")).toBe("belo");
      expect(resolveExchange("fiwind")).toBe("fiwind");
    });

    it("falls back to binance when exchange is missing, removed, or unsupported", () => {
      expect(resolveExchange(null)).toBe("binance");
      expect(resolveExchange(undefined)).toBe("binance");
      expect(resolveExchange("buenbit")).toBe("binance");
      expect(resolveExchange("unknown")).toBe("binance");
    });
  });

  describe("ART and UTC date helpers", () => {
    it("formats dates in Argentina timezone between 21:00 and 23:59 ART", () => {
      const lateNightArt = new Date("2026-03-10T01:30:00.000Z");
      expect(formatUtcDate(lateNightArt)).toBe("2026-03-10");
      expect(formatArtDate(lateNightArt)).toBe("2026-03-09");
    });

    it("matches UTC calendar day starting at 03:00Z", () => {
      const midnightArt = new Date("2026-03-10T03:00:00.000Z");
      expect(formatArtDate(midnightArt)).toBe("2026-03-10");
    });

    it("validates ISO dates including leap years and rejects invalid calendar dates", () => {
      expect(isValidIsoDate("2024-02-29")).toBe(true);
      expect(isValidIsoDate("2025-02-29")).toBe(false);
      expect(isValidIsoDate("2026-04-31")).toBe(false);
      expect(isValidIsoDate("2026-3-5")).toBe(false);
      expect(isValidIsoDate("invalid")).toBe(false);
    });

    it("distinguishes weekdays from weekends in UTC", () => {
      expect(isWeekdayUtc(parseUtcDate("2026-03-06"))).toBe(true);
      expect(isWeekdayUtc(parseUtcDate("2026-03-07"))).toBe(false);
      expect(isWeekdayUtc(parseUtcDate("2026-03-08"))).toBe(false);
      expect(isWeekdayUtc(parseUtcDate("2026-03-09"))).toBe(true);
    });
  });

  describe("USD amount parsing", () => {
    it("accepts integers, dots, and commas for decimal input", () => {
      expect(isValidUsdAmountInput("")).toBe(true);
      expect(isValidUsdAmountInput("100")).toBe(true);
      expect(isValidUsdAmountInput("12.5")).toBe(true);
      expect(isValidUsdAmountInput("12,5")).toBe(true);
      expect(isValidUsdAmountInput("12,5.3")).toBe(false);
      expect(isValidUsdAmountInput("-5")).toBe(false);
      expect(isValidUsdAmountInput("abc")).toBe(false);
    });

    it("parses valid dot and comma decimals and returns null when empty or incomplete", () => {
      expect(parseUsdAmountInput("1")).toBe(1);
      expect(parseUsdAmountInput("0")).toBe(0);
      expect(parseUsdAmountInput("10.25")).toBe(10.25);
      expect(parseUsdAmountInput("10,25")).toBe(10.25);
      expect(parseUsdAmountInput(",5")).toBe(0.5);
      expect(parseUsdAmountInput("")).toBeNull();
      expect(parseUsdAmountInput("   ")).toBeNull();
      expect(parseUsdAmountInput(".")).toBeNull();
      expect(parseUsdAmountInput(",")).toBeNull();
      expect(parseUsdAmountInput("1,2,3")).toBeNull();
    });
  });

  describe("bidirectional currency conversion", () => {
    it("converts USD to ARS and ARS to USD accurately", () => {
      expect(convertAmount(10, 1250, "usd-to-ars")).toBe(12500);
      expect(convertAmount(2500, 1250, "ars-to-usd")).toBe(2);
      expect(convertAmount(0, 1250, "usd-to-ars")).toBe(0);
      expect(convertAmount(0, 1250, "ars-to-usd")).toBe(0);
    });

    it("returns null for non-positive prices or negative/non-finite amounts", () => {
      expect(convertAmount(10, 0, "ars-to-usd")).toBeNull();
      expect(convertAmount(10, -100, "usd-to-ars")).toBeNull();
      expect(convertAmount(-5, 1200, "usd-to-ars")).toBeNull();
      expect(convertAmount(Number.NaN, 1200, "ars-to-usd")).toBeNull();
    });
  });

  describe("crypto exchange comparator highlights", () => {
    it("identifies lowest sell and highest buy across available exchanges including ties", () => {
      const highlights = findBestCryptoExchanges([
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1769,
          value_buy: 1768,
          available: true,
        },
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 1780,
          value_buy: 1768,
          available: true,
        },
        {
          exchange: "bitsoalpha",
          label: "Bitso",
          value_sell: 1768,
          value_buy: 1760,
          available: true,
        },
        {
          exchange: "fiwind",
          label: "Fiwind",
          value_sell: 1775,
          value_buy: 1750,
          available: false,
        },
        {
          exchange: "lemoncash",
          label: "Lemon",
          value_sell: 1768,
          value_buy: 1714,
          available: true,
        },
      ]);

      expect(highlights).toEqual({
        bestSell: 1768,
        bestBuy: 1768,
        bestSellExchanges: ["bitsoalpha", "lemoncash"],
        bestBuyExchanges: ["binance", "belo"],
      });
    });

    it("returns empty highlights when no exchanges are available", () => {
      expect(
        findBestCryptoExchanges([
          {
            exchange: "binance",
            label: "Binance",
            value_sell: 0,
            value_buy: 0,
            available: false,
          },
        ])
      ).toEqual({
        bestSell: null,
        bestBuy: null,
        bestSellExchanges: [],
        bestBuyExchanges: [],
      });
    });

    it("sorts exchanges by smallest percentage spread, breaks ties by lower sell, and places unavailable last", () => {
      const input = [
        {
          exchange: "lemoncash" as const,
          label: "Lemon",
          value_sell: 1788.96,
          value_buy: 1714.01,
          available: true,
        },
        {
          exchange: "fiwind" as const,
          label: "Fiwind",
          value_sell: 0,
          value_buy: 0,
          available: false,
        },
        {
          exchange: "belo" as const,
          label: "Belo",
          value_sell: 1780,
          value_buy: 1770,
          available: true,
        },
        {
          exchange: "bitsoalpha" as const,
          label: "Bitso",
          value_sell: 1775,
          value_buy: 1765,
          available: true,
        },
        {
          exchange: "binance" as const,
          label: "Binance",
          value_sell: 1769,
          value_buy: 1768.3,
          available: true,
        },
      ];

      const sorted = sortCryptoExchangesBySpread(input);

      expect(sorted.map((item) => item.exchange)).toEqual([
        "binance",
        "belo",
        "bitsoalpha",
        "lemoncash",
        "fiwind",
      ]);
      expect(input[0]?.exchange).toBe("lemoncash");
    });

    it("breaks equal percentage spread ties by lower sell price", () => {
      const sorted = sortCryptoExchangesBySpread([
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 2020,
          value_buy: 2000,
          available: true,
        },
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1010,
          value_buy: 1000,
          available: true,
        },
      ]);

      expect(sorted.map((item) => item.exchange)).toEqual(["binance", "belo"]);
    });
  });

  describe("calculateBrechaPercent and graph point mapping", () => {
    it("computes the percentage spread between blue and oficial sell prices", () => {
      expect(calculateBrechaPercent(1000, 1250)).toBeCloseTo(25);
      expect(calculateBrechaPercent(1000, 1000)).toBe(0);
    });

    it("returns null when oficial sell price is non-positive or non-finite", () => {
      expect(calculateBrechaPercent(0, 1200)).toBeNull();
      expect(calculateBrechaPercent(-100, 1200)).toBeNull();
      expect(calculateBrechaPercent(Number.NaN, 1200)).toBeNull();
    });

    it("computes crypto exchange percentage spread between sell and buy", () => {
      expect(calculateCryptoSpreadPercent(1210, 1190)).toBeCloseTo(
        ((1210 - 1190) / 1190) * 100
      );
      expect(calculateCryptoSpreadPercent(1200, 1200)).toBe(0);
    });

    it("returns null for crypto spread when sell or buy is non-positive or non-finite", () => {
      expect(calculateCryptoSpreadPercent(0, 1200)).toBeNull();
      expect(calculateCryptoSpreadPercent(1200, 0)).toBeNull();
      expect(calculateCryptoSpreadPercent(-10, 1200)).toBeNull();
      expect(calculateCryptoSpreadPercent(1200, Number.NaN)).toBeNull();
    });

    it("calculates positive, negative, flat, and invalid daily variations", () => {
      const up = calculateDailyVariation(1220, 1200, "2026-03-06");
      expect(up).toEqual({
        previousClose: 1200,
        previousDate: "2026-03-06",
        deltaArs: 20,
        deltaPercent: (20 / 1200) * 100,
        direction: "up",
      });

      const down = calculateDailyVariation(1185, 1200, "2026-03-06");
      expect(down).toEqual({
        previousClose: 1200,
        previousDate: "2026-03-06",
        deltaArs: -15,
        deltaPercent: (-15 / 1200) * 100,
        direction: "down",
      });

      const flat = calculateDailyVariation(1200, 1200, "2026-03-06");
      expect(flat).toEqual({
        previousClose: 1200,
        previousDate: "2026-03-06",
        deltaArs: 0,
        deltaPercent: 0,
        direction: "flat",
      });

      const nearZero = calculateDailyVariation(1199.999, 1200, "2026-03-06");
      expect(nearZero).toEqual({
        previousClose: 1200,
        previousDate: "2026-03-06",
        deltaArs: 0,
        deltaPercent: 0,
        direction: "flat",
      });
      expect(Object.is(nearZero?.deltaArs, -0)).toBe(false);
      expect(Object.is(nearZero?.deltaPercent, -0)).toBe(false);

      expect(calculateDailyVariation(1200, 0, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(0, 1200, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(-10, 1200, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(1200, -10, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(Number.NaN, 1200, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(null, 1200, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(1200, null, "2026-03-06")).toBeNull();
      expect(calculateDailyVariation(1200, 1180, "invalid-date")).toBeNull();
      expect(calculateDailyVariation(1200, 1180, null)).toBeNull();
    });

    it("maps historical table rows into sell, buy, and brecha points", () => {
      const points = mapGraphTableToPoints([
        ["Fecha", "Valor oficial", "Valor blue"],
        ["2026-03-06", 1000, 960, 1250, 1220, 0, 0],
        ["2026-03-09", 0, 0, 1260, 1230, 0, 0],
      ]);

      expect(points).toEqual([
        {
          date: "2026-03-06",
          oficialSell: 1000,
          oficialBuy: 960,
          blueSell: 1250,
          blueBuy: 1220,
          cryptoSell: null,
          cryptoBuy: null,
          mepSell: null,
          mepBuy: null,
          brechaSell: 25,
        },
        {
          date: "2026-03-09",
          oficialSell: 0,
          oficialBuy: 0,
          blueSell: 1260,
          blueBuy: 1230,
          cryptoSell: null,
          cryptoBuy: null,
          mepSell: null,
          mepBuy: null,
          brechaSell: null,
        },
      ]);
    });

    it("preserves null Oficial/Blue cells on weekend rows while keeping positive crypto values", () => {
      const points = mapGraphTableToPoints([
        ["Fecha", "Valor oficial", "Valor blue"],
        ["2026-03-07", null, null, null, null, 1230, 1210],
      ]);

      expect(points).toEqual([
        {
          date: "2026-03-07",
          oficialSell: null,
          oficialBuy: null,
          blueSell: null,
          blueBuy: null,
          cryptoSell: 1230,
          cryptoBuy: 1210,
          mepSell: null,
          mepBuy: null,
          brechaSell: null,
        },
      ]);
    });
  });

  describe("URL state resolvers and range presets", () => {
    it("resolves conversion direction, graph series, and range presets safely", () => {
      expect(resolveConversionDirection("ars-to-usd")).toBe("ars-to-usd");
      expect(resolveConversionDirection("invalid")).toBe("usd-to-ars");

      expect(resolveGraphSeries("buy")).toBe("buy");
      expect(resolveGraphSeries("brecha")).toBe("brecha");
      expect(resolveGraphSeries("other")).toBe("sell");

      expect(resolveGraphRangePreset("7d")).toBe("7d");
      expect(resolveGraphRangePreset("all")).toBe("all");
      expect(resolveGraphRangePreset("5y")).toBeNull();

      expect(resolveGraphQuotes(null)).toEqual(["oficial", "blue"]);
      expect(resolveGraphQuotes("crypto,oficial,invalid,crypto")).toEqual([
        "oficial",
        "crypto",
      ]);
      expect(resolveGraphQuotes("mep")).toEqual(["mep"]);
      expect(resolveGraphQuotes("invalid")).toEqual(["oficial", "blue"]);
      expect(isDefaultGraphQuotes(["oficial", "blue"])).toBe(true);
      expect(isDefaultGraphQuotes(["oficial", "blue", "crypto"])).toBe(false);
    });

    it("computes ISO date ranges for quick presets", () => {
      expect(computePresetDateRange("7d", "2026-03-10")).toEqual({
        startDate: "2026-03-03",
        endDate: "2026-03-10",
      });
      expect(computePresetDateRange("30d", "2026-03-10")).toEqual({
        startDate: "2026-02-08",
        endDate: "2026-03-10",
      });
      expect(computePresetDateRange("90d", "2026-03-10")).toEqual({
        startDate: "2025-12-10",
        endDate: "2026-03-10",
      });
      expect(computePresetDateRange("1y", "2026-03-10")).toEqual({
        startDate: "2025-03-10",
        endDate: "2026-03-10",
      });
      expect(computePresetDateRange("all", "2026-03-10")).toEqual({
        startDate: "2011-01-01",
        endDate: "2026-03-10",
      });
    });
  });

  describe("timestamp normalization and ART formatting", () => {
    it("formats a valid ISO timestamp in full and short ART formats", () => {
      const formatted = formatLastUpdateArt("2026-03-10T01:30:00.000Z");
      expect(formatted).toContain("09/03/2026");
      expect(formatted).toContain("22:30");

      expect(formatShortUpdateArt("2026-03-10T01:30:00.000Z")).toBe(
        "09/03 22:30"
      );
    });

    it("normalizes ISO and Unix epoch timestamps in seconds or milliseconds and picks the latest", () => {
      expect(normalizeIsoTimestamp(" 2026-03-10T15:00:00-03:00 ")).toBe(
        "2026-03-10T15:00:00-03:00"
      );
      expect(normalizeIsoTimestamp("not-a-date")).toBeNull();
      expect(normalizeIsoTimestamp("")).toBeNull();

      expect(normalizeEpochTimestamp(1773165600)).toBe(
        "2026-03-10T18:00:00.000Z"
      );
      expect(normalizeEpochTimestamp(1773165600000)).toBe(
        "2026-03-10T18:00:00.000Z"
      );
      expect(normalizeEpochTimestamp(0)).toBeNull();
      expect(normalizeEpochTimestamp(-10)).toBeNull();
      expect(normalizeEpochTimestamp("bad")).toBeNull();

      expect(
        pickLatestTimestamp([
          "2026-03-10T18:00:00.000Z",
          null,
          "2026-03-10T21:00:00.000Z",
          "invalid",
        ])
      ).toBe("2026-03-10T21:00:00.000Z");
      expect(pickLatestTimestamp([null, undefined, "invalid"])).toBeNull();
    });

    it("returns null for null or invalid timestamps", () => {
      expect(formatLastUpdateArt(null)).toBeNull();
      expect(formatLastUpdateArt("not-a-date")).toBeNull();
      expect(formatShortUpdateArt(null)).toBeNull();
      expect(formatShortUpdateArt("not-a-date")).toBeNull();
    });
  });

  describe("structured error logging", () => {
    it("serializes Error instances and primitive values", () => {
      expect(serializeError(new TypeError("boom"))).toEqual({
        name: "TypeError",
        message: "boom",
      });
      expect(serializeError("plain")).toEqual({ value: "plain" });
    });

    it("logs structured JSON payload to console.error", () => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});

      logApiError("/api/today", "Upstream failure", { exchange: "binance" });

      expect(spy).toHaveBeenCalledTimes(1);
      const parsed = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<
        string,
        unknown
      >;
      expect(parsed.level).toBe("error");
      expect(parsed.route).toBe("/api/today");
      expect(parsed.message).toBe("Upstream failure");
      expect(parsed.exchange).toBe("binance");
      expect(typeof parsed.timestamp).toBe("string");
    });
  });

  describe("shared formatters, validators, and quote selection helpers", () => {
    it("formats Argentine decimal, integer, and percentage values consistently", () => {
      expect(formatDecimalAr(1250.5)).toBe("1.250,50");
      expect(formatIntegerAr(1250.6)).toBe("1.251");
      expect(formatPercentAr(12.34)).toBe("12,3%");
      expect(formatPercentAr(1.234, 2)).toBe("1,23%");
    });

    it("formats and compares ISO dates safely", () => {
      expect(formatShortIsoDate("2026-03-09")).toBe("09/03");
      expect(formatShortIsoDate("invalid")).toBe("invalid");
      expect(formatFullIsoDate("2026-03-09")).toBe("09/03/2026");
      expect(formatFullIsoDate("invalid")).toBe("invalid");

      expect(compareIsoDates("2026-03-08", "2026-03-09")).toBe(-1);
      expect(compareIsoDates("2026-03-09", "2026-03-09")).toBe(0);
      expect(compareIsoDates("2026-03-10", "2026-03-09")).toBe(1);

      const parsed = parseValidIsoDate("2026-03-09");
      expect(parsed?.toISOString()).toBe("2026-03-09T00:00:00.000Z");
      expect(parseValidIsoDate("2026-02-30")).toBeNull();
      expect(parseValidIsoDate("bad")).toBeNull();
    });

    it("validates positive finite numbers and optional exchange identifiers", () => {
      expect(isPositiveFiniteNumber(1200.5)).toBe(true);
      expect(isPositiveFiniteNumber(0)).toBe(false);
      expect(isPositiveFiniteNumber(-5)).toBe(false);
      expect(isPositiveFiniteNumber(Number.NaN)).toBe(false);
      expect(isPositiveFiniteNumber("1200")).toBe(false);

      expect(parseAllowedExchange("belo")).toBe("belo");
      expect(parseAllowedExchange("unknown")).toBeNull();
      expect(parseAllowedExchange(null)).toBeNull();
    });

    it("selects available crypto exchange or falls back to latest available timestamp", () => {
      const exchanges = [
        {
          exchange: "binance" as const,
          label: "Binance",
          value_sell: 1210,
          value_buy: 1190,
          available: true,
          updatedAt: "2026-03-10T18:00:00.000Z",
        },
        {
          exchange: "belo" as const,
          label: "Belo",
          value_sell: 0,
          value_buy: 0,
          available: false,
          updatedAt: null,
        },
      ];

      expect(selectCryptoQuote(exchanges, "binance")).toEqual({
        crypto: { value_sell: 1210, value_buy: 1190 },
        cryptoAvailable: true,
        cryptoUpdatedAt: "2026-03-10T18:00:00.000Z",
      });

      expect(selectCryptoQuote(exchanges, "belo")).toEqual({
        crypto: { value_sell: 0, value_buy: 0 },
        cryptoAvailable: false,
        cryptoUpdatedAt: "2026-03-10T18:00:00.000Z",
      });
    });

    it("keeps shared quote color tokens synchronized across quote definitions and graph options", () => {
      for (const option of GRAPH_QUOTE_OPTIONS) {
        expect(option.color).toBe(QUOTE_COLORS[option.id]);
      }
      expect(QUOTE_DEFINITIONS).toHaveLength(6);
      for (const def of QUOTE_DEFINITIONS) {
        expect(def.color).toBe(QUOTE_COLORS[def.id]);
      }
    });
  });
});
