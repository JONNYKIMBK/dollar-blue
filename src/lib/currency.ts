export const ARGENTINA_TIME_ZONE = "America/Argentina/Buenos_Aires";

export const UPSTREAM_TIMEOUT_MS = 5000;

export const CRYPTO_EXCHANGES = [
  { id: "binance", label: "Binance" },
  { id: "belo", label: "Belo" },
  { id: "bitsoalpha", label: "Bitso" },
  { id: "fiwind", label: "Fiwind" },
  { id: "lemoncash", label: "Lemon" },
] as const;

export type CryptoExchangeId = (typeof CRYPTO_EXCHANGES)[number]["id"];

export const ALLOWED_EXCHANGES: ReadonlySet<string> = new Set(
  CRYPTO_EXCHANGES.map((exchange) => exchange.id)
);

export const GRAPH_RANGE_PRESETS = [
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" },
  { id: "90d", label: "90D" },
  { id: "1y", label: "1A" },
  { id: "all", label: "Todo" },
] as const;

export type GraphRangePreset = (typeof GRAPH_RANGE_PRESETS)[number]["id"];

export type GraphSeries = "sell" | "buy" | "brecha";

export type ConversionDirection = "usd-to-ars" | "ars-to-usd";

export interface BluelyticsQuote {
  value_sell: number;
  value_buy: number;
}

export interface QuoteRate {
  value_sell: number;
  value_buy: number | null;
}

export interface BluelyticsLatestResponse {
  oficial?: BluelyticsQuote;
  blue?: BluelyticsQuote;
  last_update?: string;
}

export interface DolarApiEntry {
  casa?: string;
  nombre?: string;
  compra?: number | null;
  venta?: number | null;
  fechaActualizacion?: string;
}

export interface DolarApiRates {
  mep: QuoteRate | null;
  ccl: QuoteRate | null;
  tarjeta: QuoteRate | null;
}

export interface EvolutionEntry {
  date: string;
  source: string;
  value_sell: number;
  value_buy: number;
}

export interface CriptoYaResponse {
  ask?: number;
  bid?: number;
}

export type CriptoYaAllResponse = Record<string, CriptoYaResponse>;

export interface CryptoExchangeQuote {
  exchange: CryptoExchangeId;
  label: string;
  value_sell: number;
  value_buy: number;
  available: boolean;
}

export interface CryptoExchangeHighlights {
  bestSell: number | null;
  bestBuy: number | null;
  bestSellExchanges: CryptoExchangeId[];
  bestBuyExchanges: CryptoExchangeId[];
}

export interface TodayRates {
  oficial: BluelyticsQuote;
  blue: BluelyticsQuote;
  crypto: BluelyticsQuote;
  mep: QuoteRate | null;
  ccl: QuoteRate | null;
  tarjeta: QuoteRate | null;
  cryptoExchanges: CryptoExchangeQuote[];
  exchange: CryptoExchangeId;
  cryptoAvailable: boolean;
  lastUpdate: string | null;
}

export type GraphDataRow = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
];

export type GraphTableRow = string[] | GraphDataRow;

export interface GraphPoint {
  date: string;
  oficialSell: number;
  oficialBuy: number;
  blueSell: number;
  blueBuy: number;
  brechaSell: number | null;
}

export function mapGraphTableToPoints(rows: GraphTableRow[]): GraphPoint[] {
  return rows.slice(1).map((row) => {
    const oficialSell = Number(row[1]);
    const oficialBuy = Number(row[2]);
    const blueSell = Number(row[3]);
    const blueBuy = Number(row[4]);

    return {
      date: String(row[0]),
      oficialSell,
      oficialBuy,
      blueSell,
      blueBuy,
      brechaSell: calculateBrechaPercent(oficialSell, blueSell),
    };
  });
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const USD_AMOUNT_INPUT_RE = /^\d*[.,]?\d*$/;

const EARLIEST_HISTORICAL_DATE = "2011-01-01";

const artDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ARGENTINA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const artDateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: ARGENTINA_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function resolveExchange(
  raw: string | null | undefined
): CryptoExchangeId {
  if (raw && ALLOWED_EXCHANGES.has(raw)) {
    return raw as CryptoExchangeId;
  }
  return "binance";
}

export function getExchangeLabel(exchange: string): string {
  const match = CRYPTO_EXCHANGES.find((item) => item.id === exchange);
  return match ? match.label : exchange;
}

export function resolveConversionDirection(
  raw: string | null | undefined
): ConversionDirection {
  return raw === "ars-to-usd" ? "ars-to-usd" : "usd-to-ars";
}

export function resolveGraphSeries(
  raw: string | null | undefined
): GraphSeries {
  if (raw === "buy" || raw === "brecha") {
    return raw;
  }
  return "sell";
}

export function resolveGraphRangePreset(
  raw: string | null | undefined
): GraphRangePreset | null {
  if (
    raw === "7d" ||
    raw === "30d" ||
    raw === "90d" ||
    raw === "1y" ||
    raw === "all"
  ) {
    return raw;
  }
  return null;
}

export function computePresetDateRange(
  preset: GraphRangePreset,
  todayArt: string
): { startDate: string; endDate: string } {
  if (preset === "all") {
    return { startDate: EARLIEST_HISTORICAL_DATE, endDate: todayArt };
  }

  const start = parseUtcDate(todayArt);
  if (preset === "7d") {
    start.setUTCDate(start.getUTCDate() - 7);
  } else if (preset === "30d") {
    start.setUTCDate(start.getUTCDate() - 30);
  } else if (preset === "90d") {
    start.setUTCDate(start.getUTCDate() - 90);
  } else if (preset === "1y") {
    start.setUTCFullYear(start.getUTCFullYear() - 1);
  }

  return {
    startDate: formatUtcDate(start),
    endDate: todayArt,
  };
}

export function convertAmount(
  amount: number,
  unitPriceArs: number,
  direction: ConversionDirection
): number | null {
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isFinite(unitPriceArs) ||
    unitPriceArs <= 0
  ) {
    return null;
  }

  if (direction === "ars-to-usd") {
    return amount / unitPriceArs;
  }
  return amount * unitPriceArs;
}

export function findBestCryptoExchanges(
  exchanges: CryptoExchangeQuote[]
): CryptoExchangeHighlights {
  let bestSell: number | null = null;
  let bestBuy: number | null = null;
  let bestSellExchanges: CryptoExchangeId[] = [];
  let bestBuyExchanges: CryptoExchangeId[] = [];

  for (const item of exchanges) {
    if (!item.available) {
      continue;
    }

    if (Number.isFinite(item.value_sell) && item.value_sell > 0) {
      if (bestSell === null || item.value_sell < bestSell) {
        bestSell = item.value_sell;
        bestSellExchanges = [item.exchange];
      } else if (item.value_sell === bestSell) {
        bestSellExchanges.push(item.exchange);
      }
    }

    if (Number.isFinite(item.value_buy) && item.value_buy > 0) {
      if (bestBuy === null || item.value_buy > bestBuy) {
        bestBuy = item.value_buy;
        bestBuyExchanges = [item.exchange];
      } else if (item.value_buy === bestBuy) {
        bestBuyExchanges.push(item.exchange);
      }
    }
  }

  return {
    bestSell,
    bestBuy,
    bestSellExchanges,
    bestBuyExchanges,
  };
}

export function sortCryptoExchangesBySpread(
  exchanges: CryptoExchangeQuote[]
): CryptoExchangeQuote[] {
  return [...exchanges].sort((a, b) => {
    const aValid =
      a.available &&
      Number.isFinite(a.value_sell) &&
      Number.isFinite(a.value_buy) &&
      a.value_sell > 0 &&
      a.value_buy > 0;
    const bValid =
      b.available &&
      Number.isFinite(b.value_sell) &&
      Number.isFinite(b.value_buy) &&
      b.value_sell > 0 &&
      b.value_buy > 0;

    if (aValid !== bValid) {
      return aValid ? -1 : 1;
    }
    if (!aValid && !bValid) {
      return 0;
    }

    const spreadA = calculateCryptoSpreadPercent(a.value_sell, a.value_buy);
    const spreadB = calculateCryptoSpreadPercent(b.value_sell, b.value_buy);
    if (spreadA !== null && spreadB !== null && spreadA !== spreadB) {
      return spreadA - spreadB;
    }

    return a.value_sell - b.value_sell;
  });
}

export function createUnavailableCryptoExchanges(): CryptoExchangeQuote[] {
  return CRYPTO_EXCHANGES.map((item) => ({
    exchange: item.id,
    label: item.label,
    value_sell: 0,
    value_buy: 0,
    available: false,
  }));
}

export function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatArtDate(date: Date = new Date()): string {
  const parts = artDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}

export function parseUtcDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) {
    return false;
  }
  const parsed = parseUtcDate(dateStr);
  return !Number.isNaN(parsed.getTime()) && formatUtcDate(parsed) === dateStr;
}

export function isWeekdayUtc(date: Date): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

export function isValidUsdAmountInput(raw: string): boolean {
  return raw === "" || USD_AMOUNT_INPUT_RE.test(raw);
}

export function parseUsdAmountInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "." || trimmed === ",") {
    return null;
  }
  if (!USD_AMOUNT_INPUT_RE.test(trimmed)) {
    return null;
  }
  const normalized = trimmed.replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

export function calculateBrechaPercent(
  oficialSell: number,
  blueSell: number
): number | null {
  if (
    !Number.isFinite(oficialSell) ||
    !Number.isFinite(blueSell) ||
    oficialSell <= 0
  ) {
    return null;
  }
  return ((blueSell - oficialSell) / oficialSell) * 100;
}

export function calculateCryptoSpreadPercent(
  valueSell: number,
  valueBuy: number
): number | null {
  if (
    !Number.isFinite(valueSell) ||
    !Number.isFinite(valueBuy) ||
    valueSell <= 0 ||
    valueBuy <= 0
  ) {
    return null;
  }
  return ((valueSell - valueBuy) / valueBuy) * 100;
}

export function formatLastUpdateArt(isoTimestamp: string | null): string | null {
  if (!isoTimestamp) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return artDateTimeFormatter.format(parsed);
}

export function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
    };
  }
  return { value: String(error) };
}

export function logApiError(
  route: string,
  message: string,
  context: Record<string, unknown> = {}
): void {
  console.error(
    JSON.stringify({
      level: "error",
      route,
      message,
      timestamp: new Date().toISOString(),
      ...context,
    })
  );
}
