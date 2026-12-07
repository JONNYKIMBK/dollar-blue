import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import {
  ALLOWED_EXCHANGES,
  type BluelyticsQuote,
  type CryptoExchangeId,
  type CryptoExchangeQuote,
  type DolarApiRates,
  type QuoteRate,
  calculateBrechaPercent,
  createUnavailableCryptoExchanges,
  findBestCryptoExchanges,
  formatLastUpdateArt,
  logApiError,
  pickLatestTimestamp,
  serializeError,
  sortCryptoExchangesBySpread,
} from "@/lib/currency";
import { SURFACE_COLORS } from "@/lib/layout";
import { AUTHOR_ATTRIBUTION, SITE_BRAND } from "@/lib/site";
import {
  type NormalizedLatestQuote,
  type ServiceResult,
  getBluelyticsLatest,
  getCriptoYaAllQuotes,
  getDolarApiDolares,
} from "@/lib/quotes";

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;
export const SHARE_CARD_ALT =
  "Cotizaciones del dólar en Argentina: Oficial, Blue, Cripto, MEP, CCL y Tarjeta";
export const SHARE_CARD_BRAND = SITE_BRAND;
export const SHARE_CARD_AUTHOR = AUTHOR_ATTRIBUTION;

const QUOTE_COLORS = {
  oficial: "#4ade80",
  blue: "#6ea8fe",
  crypto: "#facc15",
  mep: "#c084fc",
  ccl: "#fb923c",
  tarjeta: "#f472b6",
} as const;

const amountFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export interface ShareCardQuoteItem {
  id: "oficial" | "blue" | "crypto" | "mep" | "ccl" | "tarjeta";
  label: string;
  color: string;
  subtitle: string | null;
  sell: string;
  buy: string | null;
  available: boolean;
  featured?: boolean;
}

export interface ShareCardData {
  quotes: ShareCardQuoteItem[];
  brechaLabel: string | null;
  updatedAtLabel: string | null;
}

function formatArsValue(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return `$ ${amountFormatter.format(value)}`;
}

function resolveOptionalExchange(
  rawExchange?: string | null
): CryptoExchangeId | null {
  if (rawExchange && ALLOWED_EXCHANGES.has(rawExchange)) {
    return rawExchange as CryptoExchangeId;
  }
  return null;
}

function selectBestCryptoExchange(
  exchanges: CryptoExchangeQuote[]
): CryptoExchangeQuote | null {
  const sorted = sortCryptoExchangesBySpread(exchanges);
  const highlights = findBestCryptoExchanges(sorted);
  const bestSellId = highlights.bestSellExchanges[0];

  if (bestSellId) {
    const match = sorted.find(
      (item) => item.exchange === bestSellId && item.available
    );
    if (match) {
      return match;
    }
  }

  return (
    sorted.find(
      (item) =>
        item.available &&
        Number.isFinite(item.value_sell) &&
        item.value_sell > 0
    ) ?? null
  );
}

function selectCryptoExchangeForCard(
  exchanges: CryptoExchangeQuote[],
  preferredExchange?: CryptoExchangeId | null
): CryptoExchangeQuote | null {
  if (preferredExchange) {
    const preferred = exchanges.find(
      (item) =>
        item.exchange === preferredExchange &&
        item.available &&
        Number.isFinite(item.value_sell) &&
        item.value_sell > 0
    );
    if (preferred) {
      return preferred;
    }
  }

  return selectBestCryptoExchange(exchanges);
}

function buildRateCard(params: {
  id: ShareCardQuoteItem["id"];
  label: string;
  color: string;
  subtitle: string | null;
  rate: BluelyticsQuote | QuoteRate | null;
  featured?: boolean;
}): ShareCardQuoteItem {
  const sell = formatArsValue(params.rate?.value_sell);
  if (!sell) {
    return {
      id: params.id,
      label: params.label,
      color: params.color,
      subtitle: params.subtitle,
      sell: "N/D",
      buy: null,
      available: false,
      featured: params.featured,
    };
  }

  const buy = formatArsValue(params.rate?.value_buy);
  return {
    id: params.id,
    label: params.label,
    color: params.color,
    subtitle: params.subtitle,
    sell,
    buy,
    available: true,
    featured: params.featured,
  };
}

export function buildShareCardData(params: {
  latest: NormalizedLatestQuote;
  cryptoExchanges: CryptoExchangeQuote[];
  dolarApiRates: DolarApiRates;
  exchange?: CryptoExchangeId | null;
}): ShareCardData {
  const { latest, cryptoExchanges, dolarApiRates, exchange } = params;
  const selectedCrypto = selectCryptoExchangeForCard(cryptoExchanges, exchange);

  const brecha = calculateBrechaPercent(
    latest.oficial.value_sell,
    latest.blue.value_sell
  );
  const brechaLabel =
    brecha !== null ? `${percentFormatter.format(brecha)}%` : null;

  const latestTimestamp = pickLatestTimestamp([
    latest.lastUpdate,
    selectedCrypto?.updatedAt,
    dolarApiRates.mep?.updatedAt,
    dolarApiRates.ccl?.updatedAt,
    dolarApiRates.tarjeta?.updatedAt,
  ]);
  const formattedUpdate = formatLastUpdateArt(latestTimestamp);
  const updatedAtLabel = formattedUpdate
    ? `${formattedUpdate.replace(",", "")} ART`
    : null;

  const quotes: ShareCardQuoteItem[] = [
    buildRateCard({
      id: "oficial",
      label: "Oficial",
      color: QUOTE_COLORS.oficial,
      subtitle: null,
      rate: latest.oficial,
    }),
    buildRateCard({
      id: "blue",
      label: "Blue",
      color: QUOTE_COLORS.blue,
      subtitle: null,
      rate: latest.blue,
      featured: true,
    }),
    buildRateCard({
      id: "crypto",
      label: "Cripto",
      color: QUOTE_COLORS.crypto,
      subtitle: selectedCrypto ? selectedCrypto.label : null,
      rate: selectedCrypto
        ? {
            value_sell: selectedCrypto.value_sell,
            value_buy: selectedCrypto.value_buy,
          }
        : null,
    }),
    buildRateCard({
      id: "mep",
      label: "MEP",
      color: QUOTE_COLORS.mep,
      subtitle: null,
      rate: dolarApiRates.mep,
    }),
    buildRateCard({
      id: "ccl",
      label: "CCL",
      color: QUOTE_COLORS.ccl,
      subtitle: null,
      rate: dolarApiRates.ccl,
    }),
    buildRateCard({
      id: "tarjeta",
      label: "Tarjeta",
      color: QUOTE_COLORS.tarjeta,
      subtitle: null,
      rate: dolarApiRates.tarjeta,
    }),
  ];

  return {
    quotes,
    brechaLabel,
    updatedAtLabel,
  };
}

export async function getShareCardData(
  logRoute = "/api/share-card",
  rawExchange?: string | null
): Promise<ServiceResult<ShareCardData>> {
  const preferredExchange = resolveOptionalExchange(rawExchange);
  const [bluelyticsResult, criptoAllResult, dolarApiResult] =
    await Promise.allSettled([
      getBluelyticsLatest(),
      getCriptoYaAllQuotes(),
      getDolarApiDolares(),
    ]);

  if (bluelyticsResult.status !== "fulfilled") {
    logApiError(logRoute, "Failed to fetch Bluelytics quotes for share card", {
      error: serializeError(bluelyticsResult.reason),
    });
    return {
      ok: false,
      error: "No se pudieron obtener las cotizaciones para generar la tarjeta.",
    };
  }

  let cryptoExchanges: CryptoExchangeQuote[] =
    createUnavailableCryptoExchanges();
  if (criptoAllResult.status === "fulfilled") {
    cryptoExchanges = criptoAllResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch CriptoYa quotes for share card", {
      error: serializeError(criptoAllResult.reason),
    });
  }

  let dolarApiRates: DolarApiRates = { mep: null, ccl: null, tarjeta: null };
  if (dolarApiResult.status === "fulfilled") {
    dolarApiRates = dolarApiResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch DolarApi quotes for share card", {
      error: serializeError(dolarApiResult.reason),
    });
  }

  return {
    ok: true,
    data: buildShareCardData({
      latest: bluelyticsResult.value,
      cryptoExchanges,
      dolarApiRates,
      exchange: preferredExchange,
    }),
  };
}

function QuoteCardTile({ item }: { item: ShareCardQuoteItem }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        flex: 1,
        backgroundColor: SURFACE_COLORS.cardBg,
        border: item.featured
          ? "1px solid rgba(110, 168, 254, 0.42)"
          : "1px solid rgba(255, 255, 255, 0.1)",
        borderRadius: 18,
        padding: "20px 24px",
        minHeight: 172,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 9999,
              backgroundColor: item.color,
            }}
          />
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: "#ffffff",
              letterSpacing: "-0.01em",
            }}
          >
            {item.label}
          </span>
        </div>

        {item.subtitle ? (
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "#fde68a",
              backgroundColor: "rgba(250, 204, 21, 0.14)",
              border: "1px solid rgba(250, 204, 21, 0.3)",
              borderRadius: 9999,
              padding: "4px 10px",
            }}
          >
            {item.subtitle}
          </span>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          marginTop: 10,
        }}
      >
        <span
          style={{
            fontSize: 13,
            color: "#9aa4b2",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          Venta
        </span>
        <span
          style={{
            fontSize: 36,
            fontWeight: 700,
            color: item.available ? "#ffffff" : "#7c8594",
            letterSpacing: "-0.02em",
            lineHeight: 1.1,
          }}
        >
          {item.sell}
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid rgba(255, 255, 255, 0.08)",
          paddingTop: 10,
          marginTop: 12,
          fontSize: 15,
          color: "#c8ced8",
        }}
      >
        <span style={{ color: "#9aa4b2" }}>Compra</span>
        <span style={{ fontWeight: 600, color: item.buy ? "#e5e7eb" : "#7c8594" }}>
          {item.buy ?? "—"}
        </span>
      </div>
    </div>
  );
}

export function buildShareCardElement(data: ShareCardData): ReactElement {
  const topRow = data.quotes.slice(0, 3);
  const bottomRow = data.quotes.slice(3, 6);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        background:
          "linear-gradient(135deg, #14161a 0%, #1b1e25 55%, #14161a 100%)",
        color: "#ffffff",
        padding: "40px 48px",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span
            style={{
              fontSize: 36,
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: "#ffffff",
            }}
          >
            Cotización del dólar
          </span>
          <span
            style={{
              fontSize: 17,
              color: "#9aa4b2",
            }}
          >
            Argentina · Referencia en pesos (ARS)
          </span>
        </div>

        {data.brechaLabel ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              backgroundColor: "rgba(110, 168, 254, 0.14)",
              border: "1px solid rgba(110, 168, 254, 0.35)",
              borderRadius: 12,
              padding: "10px 18px",
            }}
          >
            <span style={{ fontSize: 16, color: "#c8ced8" }}>
              Brecha Blue/Oficial
            </span>
            <span
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              {data.brechaLabel}
            </span>
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 18,
          marginTop: 22,
          marginBottom: 22,
        }}
      >
        <div style={{ display: "flex", flexDirection: "row", gap: 18 }}>
          {topRow.map((item) => (
            <QuoteCardTile key={item.id} item={item} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "row", gap: 18 }}>
          {bottomRow.map((item) => (
            <QuoteCardTile key={item.id} item={item} />
          ))}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid rgba(255, 255, 255, 0.1)",
          paddingTop: 16,
        }}
      >
        <span style={{ fontSize: 16, color: "#9aa4b2" }}>
          {data.updatedAtLabel
            ? `Actualizado: ${data.updatedAtLabel}`
            : "Cotizaciones actualizadas · ART"}
        </span>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: "#6ea8fe",
              letterSpacing: "-0.01em",
            }}
          >
            {SHARE_CARD_BRAND}
          </span>
          <span style={{ fontSize: 16, color: "#64748b" }}>·</span>
          <span
            style={{
              fontSize: 16,
              fontWeight: 500,
              color: "#9aa4b2",
            }}
          >
            {SHARE_CARD_AUTHOR}
          </span>
        </div>
      </div>
    </div>
  );
}

export function renderShareCardImage(
  data: ShareCardData,
  headers?: HeadersInit
): ImageResponse {
  return new ImageResponse(buildShareCardElement(data), {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    headers,
  });
}

export function buildShareCardFallbackElement(): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        background:
          "linear-gradient(135deg, #14161a 0%, #1b1e25 55%, #14161a 100%)",
        color: "#ffffff",
        padding: "56px 64px",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 9999,
            backgroundColor: QUOTE_COLORS.blue,
          }}
        />
        <span
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#6ea8fe",
          }}
        >
          {SHARE_CARD_BRAND}
        </span>
        <span style={{ fontSize: 18, color: "#64748b" }}>·</span>
        <span
          style={{
            fontSize: 18,
            fontWeight: 500,
            color: "#9aa4b2",
          }}
        >
          {SHARE_CARD_AUTHOR}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <span
          style={{
            fontSize: 56,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#ffffff",
          }}
        >
          Cotización del dólar
        </span>
        <span
          style={{
            fontSize: 26,
            color: "#c8ced8",
            lineHeight: 1.4,
          }}
        >
          Oficial, Blue, Cripto, MEP, CCL y Tarjeta en Argentina con histórico y
          comparador de exchanges.
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        {(
          [
            ["Oficial", QUOTE_COLORS.oficial],
            ["Blue", QUOTE_COLORS.blue],
            ["Cripto", QUOTE_COLORS.crypto],
            ["MEP", QUOTE_COLORS.mep],
            ["CCL", QUOTE_COLORS.ccl],
            ["Tarjeta", QUOTE_COLORS.tarjeta],
          ] as const
        ).map(([label, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              backgroundColor: SURFACE_COLORS.cardBg,
              border: "1px solid rgba(255, 255, 255, 0.1)",
              borderRadius: 9999,
              padding: "8px 16px",
              fontSize: 16,
              color: "#e5e7eb",
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 9999,
                backgroundColor: color,
              }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function renderShareCardFallbackImage(
  headers?: HeadersInit
): ImageResponse {
  return new ImageResponse(buildShareCardFallbackElement(), {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    headers,
  });
}
