import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calculateBrechaPercent,
  formatArtDate,
  formatLastUpdateArt,
  formatUtcDate,
  isValidIsoDate,
  isValidUsdAmountInput,
  isWeekdayUtc,
  logApiError,
  parseUsdAmountInput,
  parseUtcDate,
  resolveExchange,
  serializeError,
} from "@/lib/currency";

describe("currency helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("resolveExchange", () => {
    it("returns the requested exchange when allowed", () => {
      expect(resolveExchange("lemoncash")).toBe("lemoncash");
      expect(resolveExchange("belo")).toBe("belo");
    });

    it("falls back to binance when exchange is missing or unsupported", () => {
      expect(resolveExchange(null)).toBe("binance");
      expect(resolveExchange(undefined)).toBe("binance");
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

  describe("calculateBrechaPercent", () => {
    it("computes the percentage spread between blue and oficial sell prices", () => {
      expect(calculateBrechaPercent(1000, 1250)).toBeCloseTo(25);
      expect(calculateBrechaPercent(1000, 1000)).toBe(0);
    });

    it("returns null when oficial sell price is non-positive or non-finite", () => {
      expect(calculateBrechaPercent(0, 1200)).toBeNull();
      expect(calculateBrechaPercent(-100, 1200)).toBeNull();
      expect(calculateBrechaPercent(Number.NaN, 1200)).toBeNull();
    });
  });

  describe("formatLastUpdateArt", () => {
    it("formats a valid ISO timestamp in ART locale", () => {
      const formatted = formatLastUpdateArt("2026-03-10T01:30:00.000Z");
      expect(formatted).toContain("09/03/2026");
      expect(formatted).toContain("22:30");
    });

    it("returns null for null or invalid timestamps", () => {
      expect(formatLastUpdateArt(null)).toBeNull();
      expect(formatLastUpdateArt("not-a-date")).toBeNull();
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
});
