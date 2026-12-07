import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUnavailableCryptoExchanges } from "@/lib/currency";
import {
  SHARE_CARD_AUTHOR,
  SHARE_CARD_BRAND,
  buildShareCardData,
  buildShareCardElement,
  buildShareCardFallbackElement,
  getShareCardData,
  renderShareCardFallbackImage,
  renderShareCardImage,
} from "@/lib/share-card";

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

  it("uses the requested exchange when available and falls back to best available when unavailable", () => {
    const baseExchanges = [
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
        value_sell: 1230,
        value_buy: 1205,
        available: true,
        updatedAt: "2026-03-10T18:02:00.000Z",
      },
      {
        exchange: "lemoncash" as const,
        label: "Lemon",
        value_sell: 0,
        value_buy: 0,
        available: false,
        updatedAt: null,
      },
    ];

    const selectedBelo = buildShareCardData({
      latest: {
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      },
      cryptoExchanges: baseExchanges,
      dolarApiRates: { mep: null, ccl: null, tarjeta: null },
      exchange: "belo",
    });

    const beloCrypto = selectedBelo.quotes.find((item) => item.id === "crypto");
    expect(beloCrypto).toMatchObject({
      subtitle: "Belo",
      sell: "$ 1.230,00",
      buy: "$ 1.205,00",
      available: true,
    });

    const unavailableLemon = buildShareCardData({
      latest: {
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      },
      cryptoExchanges: baseExchanges,
      dolarApiRates: { mep: null, ccl: null, tarjeta: null },
      exchange: "lemoncash",
    });

    const fallbackCrypto = unavailableLemon.quotes.find(
      (item) => item.id === "crypto"
    );
    expect(fallbackCrypto).toMatchObject({
      subtitle: "Binance",
      sell: "$ 1.210,00",
      available: true,
    });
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

  it("propagates requested exchange through getShareCardData and defaults to best exchange when omitted", async () => {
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
      if (url.includes("dolarapi")) {
        return Promise.resolve(jsonResponse([]));
      }
      return Promise.resolve(
        jsonResponse({
          binance: { ask: 1210, bid: 1190, time: 1773165600 },
          belo: { ask: 1230, bid: 1205, time: 1773165660 },
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const selected = await getShareCardData("/api/share-card", "belo");
    expect(selected.ok).toBe(true);
    if (selected.ok) {
      const crypto = selected.data.quotes.find((item) => item.id === "crypto");
      expect(crypto).toMatchObject({
        subtitle: "Belo",
        sell: "$ 1.230,00",
        buy: "$ 1.205,00",
      });
    }

    const fallback = await getShareCardData("/api/share-card");
    expect(fallback.ok).toBe(true);
    if (fallback.ok) {
      const crypto = fallback.data.quotes.find((item) => item.id === "crypto");
      expect(crypto).toMatchObject({
        subtitle: "Binance",
        sell: "$ 1.210,00",
      });
    }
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

describe("share card template and PNG rendering", () => {
  it("includes brand and author signature in both primary and fallback share card templates", () => {
    const data = buildShareCardData({
      latest: {
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      },
      cryptoExchanges: createUnavailableCryptoExchanges(),
      dolarApiRates: { mep: null, ccl: null, tarjeta: null },
    });

    const primaryHtml = renderToStaticMarkup(buildShareCardElement(data));
    expect(primaryHtml).toContain(SHARE_CARD_BRAND);
    expect(primaryHtml).toContain(SHARE_CARD_AUTHOR);
    expect(primaryHtml).toContain("dollar-blue.vercel.app");
    expect(primaryHtml).toContain("por Jonathan Kim");

    const fallbackHtml = renderToStaticMarkup(buildShareCardFallbackElement());
    expect(fallbackHtml).toContain(SHARE_CARD_BRAND);
    expect(fallbackHtml).toContain(SHARE_CARD_AUTHOR);
  });

  it("renders valid PNG responses for primary and fallback cards", async () => {
    const data = buildShareCardData({
      latest: {
        oficial: { value_sell: 1050, value_buy: 1010 },
        blue: { value_sell: 1220, value_buy: 1200 },
        lastUpdate: "2026-03-10T15:00:00-03:00",
      },
      cryptoExchanges: createUnavailableCryptoExchanges(),
      dolarApiRates: { mep: null, ccl: null, tarjeta: null },
    });

    const pngSignature = [0x89, 0x50, 0x4e, 0x47];

    const primaryResponse = renderShareCardImage(data);
    const primaryBytes = new Uint8Array(await primaryResponse.arrayBuffer());
    expect(primaryResponse.headers.get("Content-Type")).toContain("image/png");
    expect(Array.from(primaryBytes.slice(0, 4))).toEqual(pngSignature);

    const fallbackResponse = renderShareCardFallbackImage();
    const fallbackBytes = new Uint8Array(await fallbackResponse.arrayBuffer());
    expect(fallbackResponse.headers.get("Content-Type")).toContain("image/png");
    expect(Array.from(fallbackBytes.slice(0, 4))).toEqual(pngSignature);
  });
});
