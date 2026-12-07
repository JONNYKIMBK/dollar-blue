import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PREFERENCES_COOKIE_MAX_AGE,
  PREFERENCES_COOKIE_NAME,
  buildPreferencesCookieString,
  getDefaultUserPreferences,
  parsePreferencesCookie,
  readCookieFromHeader,
  sanitizeUserPreferences,
  serializePreferencesCookie,
  updatePreferencesCookie,
} from "@/lib/preferences";

describe("preferences cookie helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("parsePreferencesCookie", () => {
    it("returns default preferences when cookie is missing or empty", () => {
      const defaults = getDefaultUserPreferences();
      expect(parsePreferencesCookie(undefined)).toEqual(defaults);
      expect(parsePreferencesCookie(null)).toEqual(defaults);
      expect(parsePreferencesCookie("")).toEqual(defaults);
      expect(parsePreferencesCookie("   ")).toEqual(defaults);
    });

    it("parses valid full preferences from an encoded cookie value", () => {
      const encoded = encodeURIComponent(
        JSON.stringify({
          exchange: "lemoncash",
          dir: "ars-to-usd",
          range: "30d",
          series: "buy",
          quotes: ["oficial", "blue", "crypto", "mep"],
        })
      );

      expect(parsePreferencesCookie(encoded)).toEqual({
        exchange: "lemoncash",
        dir: "ars-to-usd",
        range: "30d",
        series: "buy",
        quotes: ["oficial", "blue", "crypto", "mep"],
      });
    });

    it("merges partial preferences with defaults", () => {
      const encoded = encodeURIComponent(
        JSON.stringify({
          exchange: "belo",
          range: "7d",
        })
      );

      expect(parsePreferencesCookie(encoded)).toEqual({
        exchange: "belo",
        dir: "usd-to-ars",
        range: "7d",
        series: "sell",
        quotes: ["oficial", "blue"],
      });
    });

    it("falls back to defaults for malformed, corrupt, non-object, or oversized values", () => {
      const defaults = getDefaultUserPreferences();
      expect(parsePreferencesCookie("%E0%A4%A")).toEqual(defaults);
      expect(parsePreferencesCookie("{not-valid-json")).toEqual(defaults);
      expect(parsePreferencesCookie(encodeURIComponent("null"))).toEqual(
        defaults
      );
      expect(parsePreferencesCookie(encodeURIComponent('["blue"]'))).toEqual(
        defaults
      );
      expect(parsePreferencesCookie(encodeURIComponent('"binance"'))).toEqual(
        defaults
      );
      expect(parsePreferencesCookie(encodeURIComponent("123"))).toEqual(
        defaults
      );
      expect(parsePreferencesCookie("a".repeat(2000))).toEqual(defaults);
    });

    it("sanitizes invalid fields while keeping valid sibling fields", () => {
      const encoded = encodeURIComponent(
        JSON.stringify({
          exchange: "removed-exchange",
          dir: "ars-to-usd",
          range: "999d",
          series: "brecha",
          quotes: ["mep", "unknown", "crypto", "mep", 42, "oficial,blue"],
        })
      );

      expect(parsePreferencesCookie(encoded)).toEqual({
        exchange: "binance",
        dir: "ars-to-usd",
        range: null,
        series: "brecha",
        quotes: ["crypto", "mep"],
      });
    });

    it("excludes fixed start/end dates and unknown keys from parsed preferences", () => {
      const encoded = encodeURIComponent(
        JSON.stringify({
          exchange: "fiwind",
          range: "90d",
          start: "2026-01-01",
          end: "2026-02-01",
          trackingId: "abc",
        })
      );

      const parsed = parsePreferencesCookie(encoded);
      expect(parsed).toEqual({
        exchange: "fiwind",
        dir: "usd-to-ars",
        range: "90d",
        series: "sell",
        quotes: ["oficial", "blue"],
      });
      expect("start" in parsed).toBe(false);
      expect("end" in parsed).toBe(false);
      expect("trackingId" in parsed).toBe(false);
    });

    it("ignores prototype pollution payloads", () => {
      const payload =
        '{"__proto__":{"polluted":true},"exchange":"bitsoalpha","dir":"ars-to-usd"}';
      const parsed = parsePreferencesCookie(encodeURIComponent(payload));

      expect(parsed.exchange).toBe("bitsoalpha");
      expect(parsed.dir).toBe("ars-to-usd");
      expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    });

    it("parses already-decoded JSON cookie values containing literal percent signs", () => {
      const preDecoded = '{"exchange":"lemoncash","note":"100%","range":"7d"}';
      expect(parsePreferencesCookie(preDecoded)).toEqual({
        exchange: "lemoncash",
        dir: "usd-to-ars",
        range: "7d",
        series: "sell",
        quotes: ["oficial", "blue"],
      });
    });
  });

  describe("serializePreferencesCookie", () => {
    it("returns null when all preferences match defaults", () => {
      expect(serializePreferencesCookie(getDefaultUserPreferences())).toBeNull();
      expect(serializePreferencesCookie({})).toBeNull();
    });

    it("serializes only non-default values and excludes fixed dates", () => {
      const withExtra = {
        exchange: "lemoncash",
        dir: "usd-to-ars",
        range: "1y",
        series: "sell",
        quotes: ["oficial", "blue", "mep"],
        start: "2025-01-01",
        end: "2026-01-01",
      } as unknown as Parameters<typeof serializePreferencesCookie>[0];

      const serialized = serializePreferencesCookie(withExtra);
      expect(serialized).not.toBeNull();

      const decoded = JSON.parse(decodeURIComponent(serialized!)) as Record<
        string,
        unknown
      >;
      expect(decoded).toEqual({
        exchange: "lemoncash",
        range: "1y",
        quotes: ["oficial", "blue", "mep"],
      });
      expect("start" in decoded).toBe(false);
      expect("end" in decoded).toBe(false);
      expect(parsePreferencesCookie(serialized)).toEqual({
        exchange: "lemoncash",
        dir: "usd-to-ars",
        range: "1y",
        series: "sell",
        quotes: ["oficial", "blue", "mep"],
      });
    });
  });

  describe("buildPreferencesCookieString", () => {
    it("builds a functional SameSite=Lax cookie with 1-year Max-Age", () => {
      const cookieStr = buildPreferencesCookieString({ exchange: "belo" });
      expect(cookieStr).toContain(`${PREFERENCES_COOKIE_NAME}=`);
      expect(cookieStr).toContain("Path=/");
      expect(cookieStr).toContain(`Max-Age=${PREFERENCES_COOKIE_MAX_AGE}`);
      expect(cookieStr).toContain("SameSite=Lax");
      expect(cookieStr).not.toContain("Secure");

      const secureCookieStr = buildPreferencesCookieString(
        { exchange: "belo" },
        { secure: true }
      );
      expect(secureCookieStr).toContain("; Secure");
    });

    it("expires the cookie when all preferences are back to defaults", () => {
      const cookieStr = buildPreferencesCookieString(
        getDefaultUserPreferences()
      );
      expect(cookieStr).toBe(
        `${PREFERENCES_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`
      );
    });
  });

  describe("readCookieFromHeader", () => {
    it("extracts the exact preferences cookie value from a Cookie header", () => {
      const value = serializePreferencesCookie({ exchange: "fiwind" })!;
      const header = `other_dollar_blue_prefs=nope; ${PREFERENCES_COOKIE_NAME}=${value}; foo=bar`;

      expect(readCookieFromHeader(header)).toBe(value);
      expect(readCookieFromHeader("foo=bar; baz=qux")).toBeNull();
      expect(readCookieFromHeader("")).toBeNull();
    });
  });

  describe("updatePreferencesCookie", () => {
    it("returns sanitized preferences safely when document is unavailable", () => {
      expect(
        updatePreferencesCookie({ exchange: "lemoncash", range: "30d" })
      ).toEqual({
        exchange: "lemoncash",
        dir: "usd-to-ars",
        range: "30d",
        series: "sell",
        quotes: ["oficial", "blue"],
      });
    });

    it("merges partial updates into document.cookie without clobbering sibling preferences", () => {
      let storedCookie = "";
      vi.stubGlobal("document", {
        get cookie() {
          return storedCookie;
        },
        set cookie(nextValue: string) {
          const [pair] = nextValue.split(";");
          if (nextValue.includes("Max-Age=0")) {
            storedCookie = "";
          } else {
            storedCookie = pair ?? "";
          }
        },
      });
      vi.stubGlobal("window", { location: { protocol: "https:" } });

      updatePreferencesCookie({ exchange: "lemoncash" });
      updatePreferencesCookie({ range: "30d", quotes: ["oficial", "mep"] });

      expect(
        parsePreferencesCookie(readCookieFromHeader(storedCookie))
      ).toEqual({
        exchange: "lemoncash",
        dir: "usd-to-ars",
        range: "30d",
        series: "sell",
        quotes: ["oficial", "mep"],
      });

      updatePreferencesCookie({
        exchange: "binance",
        range: null,
        quotes: ["oficial", "blue"],
      });
      expect(storedCookie).toBe("");
    });

    it("degrades gracefully when document.cookie throws SecurityError", () => {
      vi.stubGlobal("document", {
        get cookie() {
          throw new DOMException("Blocked", "SecurityError");
        },
        set cookie(_value: string) {
          throw new DOMException("Blocked", "SecurityError");
        },
      });

      expect(() =>
        updatePreferencesCookie({ exchange: "belo", dir: "ars-to-usd" })
      ).not.toThrow();
      expect(
        updatePreferencesCookie({ exchange: "belo", dir: "ars-to-usd" })
      ).toEqual({
        exchange: "belo",
        dir: "ars-to-usd",
        range: null,
        series: "sell",
        quotes: ["oficial", "blue"],
      });
    });
  });

  describe("sanitizeUserPreferences", () => {
    it("normalizes comma-separated quotes string if present", () => {
      expect(
        sanitizeUserPreferences({ quotes: "mep,oficial" }).quotes
      ).toEqual(["oficial", "mep"]);
    });
  });
});
