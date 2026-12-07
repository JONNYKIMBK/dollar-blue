import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUnavailableCryptoExchanges } from "@/lib/currency";
import { buildShareCardData, getShareCardData } from "@/lib/share-card";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("buildShareCardData", () => {
  it("formats all 6 quotes, picks best available crypto exchange by lowest sell and spread, and computes brecha and ART timestamp", () => {
    const data = buildShareCardData({
      latest: {
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      },
      cryptoExchanges: [
        {
          exchange: "lemoncash",
          label: "Lemon",
          value_sell: 1235,
          value_buy: 1215,
          available: true,
          updatedAt: "2026-03-10T18:04:00.000Z",
        },
        {
          exchange: "binance",
          label: "Binance",
          value_sell: 1210,
          value_buy: 1180,
          available: true,
          updatedAt: "2026-03-10T18:01:00.000Z",
        },
        {
          exchange: "belo",
          label: "Belo",
          value_sell: 1210,
          value_buy: 1200,
          available: true,
          updatedAt: "2026-03-10T18:05:00.000Z",
        },
      ],
      dolarApiRates: {
        mep: {
          value_sell: 1255,
          value_buy: 1240,
          updatedAt: "2026-03-10T17:30:00.000Z",
        },
        ccl: {
          value_sell: 1280,
          value_buy: 1265,
          updatedAt: "2026-03-10T17:30:00.000Z",
        },
        tarjeta: {
          value_sell: 1365,
          value_buy: null,
          updatedAt: "2026-03-10T17:00:00.000Z",
        },
      },
    });

    expect(data.brechaLabel).toBe("16,2%");
    expect(data.updatedAtLabel).toContain("10/03/2026");
    expect(data.updatedAtLabel).toContain("15:05");
    expect(data.updatedAtLabel).toContain("ART");

    const byId = Object.fromEntries(data.quotes.map((item) => [item.id, item]));
    expect(byId.oficial).toMatchObject({
      sell: "$ 1.050,00",
      buy: "$ 1.010,00",
      available: true,
    });
    expect(byId.blue).toMatchObject({
      sell: "$ 1.220,00",
      buy: "$ 1.200,00",
      available: true,
      featured: true,
    });
    expect(byId.crypto).toMatchObject({
      subtitle: "Belo",
      sell: "$ 1.210,00",
      buy: "$ 1.200,00",
      available: true,
    });
    expect(byId.mep).toMatchObject({
      sell: "$ 1.255,00",
      buy: "$ 1.240,00",
      available: true,
    });
    expect(byId.ccl).toMatchObject({
      sell: "$ 1.280,00",
      buy: "$ 1.265,00",
      available: true,
    });
    expect(byId.tarjeta).toMatchObject({
      sell: "$ 1.365,00",
      buy: null,
      available: true,
    });
  });

  it("degrades gracefully when crypto exchanges and DolarApi rates are unavailable", () => {
    const data = buildShareCardData({
      latest: {
        oficial: { value_sell: 1000, value_buy: 980 },
        blue: { value_sell: 1200, value_buy: 1180 },
        lastUpdate: null,
      },
      cryptoExchanges: createUnavailableCryptoExchanges(),
      dolarApiRates: { mep: null, ccl: null, tarjeta: null },
    });

    expect(data.brechaLabel).toBe("20,0%");
    expect(data.updatedAtLabel).toBeNull();

    const byId = Object.fromEntries(data.quotes.map((item) => [item.id, item]));
    expect(byId.crypto).toMatchObject({
      subtitle: null,
      sell: "N/D",
      buy: null,
      available: false,
    });
    expect(byId.mep.available).toBe(false);
    expect(byId.ccl.available).toBe(false);
    expect(byId.tarjeta.available).toBe(false);
  });
});

describe("getShareCardData", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns degraded share card data when secondary upstreams fail", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("bluelytics")) {
        return Promise.resolve(
          jsonResponse({
            oficial: { value_sell: 1050, value_buy: 1010 },
            blue: { value_sell: 1220, value_buy: 1200 },
            last_update: "2026-03-10T15:00:00-03:00",
          })
        );
      }
      return Promise.reject(new DOMException("Timed out", "TimeoutError"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getShareCardData("/api/share-card");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.quotes[0].available).toBe(true);
      expect(result.data.quotes[1].available).toBe(true);
      expect(result.data.quotes[2].available).toBe(false);
      expect(result.data.quotes[3].available).toBe(false);
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("returns error result when Bluelytics fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 503 })))
    );

    const result = await getShareCardData("/api/share-card");

    expect(result.ok).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });
});
