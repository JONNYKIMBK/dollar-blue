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

export const QUOTE_COLORS = {
  oficial: "#4ade80",
  blue: "#6ea8fe",
  crypto: "#facc15",
  mep: "#c084fc",
  ccl: "#fb923c",
  tarjeta: "#f472b6",
} as const;

export type QuoteId = keyof typeof QUOTE_COLORS;

export const QUOTE_DEFINITIONS = [
  { id: "oficial", label: "Oficial", color: QUOTE_COLORS.oficial },
  { id: "blue", label: "Blue", color: QUOTE_COLORS.blue },
  { id: "crypto", label: "Cripto", color: QUOTE_COLORS.crypto },
  { id: "mep", label: "MEP", color: QUOTE_COLORS.mep },
  { id: "ccl", label: "CCL", color: QUOTE_COLORS.ccl },
  { id: "tarjeta", label: "Tarjeta", color: QUOTE_COLORS.tarjeta },
] as const;

export const GRAPH_QUOTE_OPTIONS = [
  { id: "oficial", label: "Oficial", color: QUOTE_COLORS.oficial },
  { id: "blue", label: "Blue", color: QUOTE_COLORS.blue },
  { id: "crypto", label: "Cripto", color: QUOTE_COLORS.crypto },
  { id: "mep", label: "MEP", color: QUOTE_COLORS.mep },
] as const;

export type GraphQuoteId = (typeof GRAPH_QUOTE_OPTIONS)[number]["id"];

export const DEFAULT_GRAPH_QUOTES: readonly GraphQuoteId[] = [
  "oficial",
  "blue",
];

const ALLOWED_GRAPH_QUOTES: ReadonlySet<string> = new Set(
  GRAPH_QUOTE_OPTIONS.map((item) => item.id)
);

export type ConversionDirection = "usd-to-ars" | "ars-to-usd";

export type VariationDirection = "up" | "down" | "flat";

export interface DailyVariation {
  previousClose: number;
  previousDate: string;
  deltaArs: number;
  deltaPercent: number;
  direction: VariationDirection;
}

export interface SparklinePoint {
  date: string;
  value: number;
}

export interface QuoteInsight {
  variation: DailyVariation | null;
  previousClose?: SparklinePoint | null;
  sparkline7d: SparklinePoint[];
}

export type QuoteInsights = Partial<Record<GraphQuoteId, QuoteInsight>>;

export interface BluelyticsQuote {
  value_sell: number;
  value_buy: number;
}

export interface QuoteRate {
  value_sell: number;
  value_buy: number | null;
  updatedAt?: string | null;
}

export interface SourceTimestamps {
  bluelytics: string | null;
  criptoya: string | null;
  dolarApi: string | null;
}

export interface ArgentinaDatosEntry {
  casa?: string;
  compra?: number | null;
  venta?: number | null;
  fecha?: string;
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
  time?: number;
}

export type CriptoYaAllResponse = Record<string, CriptoYaResponse>;

export interface CryptoExchangeQuote {
  exchange: CryptoExchangeId;
  label: string;
  value_sell: number;
  value_buy: number;
  available: boolean;
  updatedAt?: string | null;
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
  sourceTimestamps?: SourceTimestamps;
  insights?: QuoteInsights;
}

export type GraphDataRow = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
];

export type GraphTableRow = string[] | GraphDataRow;

export interface GraphPoint {
  date: string;
  oficialSell: number | null;
  oficialBuy: number | null;
  blueSell: number | null;
  blueBuy: number | null;
  cryptoSell: number | null;
  cryptoBuy: number | null;
  mepSell: number | null;
  mepBuy: number | null;
  brechaSell: number | null;
}

function parseNullableCell(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function parsePositiveNullableCell(value: unknown): number | null {
  const numeric = parseNullableCell(value);
  return numeric !== null && numeric > 0 ? numeric : null;
}

export function mapGraphTableToPoints(rows: GraphTableRow[]): GraphPoint[] {
  return rows.slice(1).map((row) => {
    const oficialSell = parseNullableCell(row[1]);
    const oficialBuy = parseNullableCell(row[2]);
    const blueSell = parseNullableCell(row[3]);
    const blueBuy = parseNullableCell(row[4]);
    const cryptoSell = parsePositiveNullableCell(row[5]);
    const cryptoBuy = parsePositiveNullableCell(row[6]);

    return {
      date: String(row[0]),
      oficialSell,
      oficialBuy,
      blueSell,
      blueBuy,
      cryptoSell,
      cryptoBuy,
      mepSell: null,
      mepBuy: null,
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

const artShortDateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: ARGENTINA_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const decimal2Formatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
});

const percent1Formatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatDecimalAr(value: number): string {
  return decimal2Formatter.format(value);
}

export function formatIntegerAr(value: number): string {
  return integerFormatter.format(value);
}

export function formatPercentAr(
  value: number,
  fractionDigits: 1 | 2 = 1
): string {
  const formatter =
    fractionDigits === 2 ? decimal2Formatter : percent1Formatter;
  return `${formatter.format(value)}%`;
}

export function formatShortIsoDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  if (!month || !day) {
    return isoDate;
  }
  return `${day}/${month}`;
}

export function formatFullIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) {
    return isoDate;
  }
  return `${day}/${month}/${year}`;
}

export function compareIsoDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function parseAllowedExchange(
  raw: string | null | undefined
): CryptoExchangeId | null {
  if (raw && ALLOWED_EXCHANGES.has(raw)) {
    return raw as CryptoExchangeId;
  }
  return null;
}

export function resolveExchange(
  raw: string | null | undefined
): CryptoExchangeId {
  return parseAllowedExchange(raw) ?? "binance";
}

export function selectCryptoQuote(
  cryptoExchanges: readonly CryptoExchangeQuote[],
  exchange: CryptoExchangeId
): {
  crypto: BluelyticsQuote;
  cryptoAvailable: boolean;
  cryptoUpdatedAt: string | null;
} {
  const selected = cryptoExchanges.find((item) => item.exchange === exchange);
  if (selected && selected.available) {
    return {
      crypto: {
        value_sell: selected.value_sell,
        value_buy: selected.value_buy,
      },
      cryptoAvailable: true,
      cryptoUpdatedAt: selected.updatedAt ?? null,
    };
  }

  const fallbackUpdatedAt = pickLatestTimestamp(
    cryptoExchanges
      .filter((item) => item.available)
      .map((item) => item.updatedAt)
  );

  return {
    crypto: { value_sell: 0, value_buy: 0 },
    cryptoAvailable: false,
    cryptoUpdatedAt: fallbackUpdatedAt,
  };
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

export function resolveGraphQuotes(
  raw: string | null | undefined
): GraphQuoteId[] {
  if (!raw) {
    return [...DEFAULT_GRAPH_QUOTES];
  }

  const selected = new Set<GraphQuoteId>();
  for (const part of raw.split(",")) {
    const normalized = part.trim().toLowerCase();
    if (ALLOWED_GRAPH_QUOTES.has(normalized)) {
      selected.add(normalized as GraphQuoteId);
    }
  }

  if (selected.size === 0) {
    return [...DEFAULT_GRAPH_QUOTES];
  }

  return GRAPH_QUOTE_OPTIONS.map((option) => option.id).filter((id) =>
    selected.has(id)
  );
}

export function isDefaultGraphQuotes(quotes: readonly GraphQuoteId[]): boolean {
  return (
    quotes.length === DEFAULT_GRAPH_QUOTES.length &&
    quotes.every((id, index) => id === DEFAULT_GRAPH_QUOTES[index])
  );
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
    updatedAt: null,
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

export function parseValidIsoDate(dateStr: string): Date | null {
  if (!ISO_DATE_RE.test(dateStr)) {
    return null;
  }
  const parsed = parseUtcDate(dateStr);
  return !Number.isNaN(parsed.getTime()) && formatUtcDate(parsed) === dateStr
    ? parsed
    : null;
}

export function isValidIsoDate(dateStr: string): boolean {
  return parseValidIsoDate(dateStr) !== null;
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
  oficialSell: number | null,
  blueSell: number | null
): number | null {
  if (
    oficialSell === null ||
    blueSell === null ||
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

export function calculateDailyVariation(
  currentValue: number | null | undefined,
  previousClose: number | null | undefined,
  previousDate: string | null | undefined
): DailyVariation | null {
  if (
    currentValue === null ||
    currentValue === undefined ||
    previousClose === null ||
    previousClose === undefined ||
    !previousDate ||
    !isValidIsoDate(previousDate) ||
    !Number.isFinite(currentValue) ||
    !Number.isFinite(previousClose) ||
    currentValue <= 0 ||
    previousClose <= 0
  ) {
    return null;
  }

  const rawDeltaArs = currentValue - previousClose;
  const roundedDeltaArs = Math.round(rawDeltaArs * 100) / 100;

  if (Math.abs(roundedDeltaArs) < 0.005) {
    return {
      previousClose,
      previousDate,
      deltaArs: 0,
      deltaPercent: 0,
      direction: "flat",
    };
  }

  const rawDeltaPercent = (rawDeltaArs / previousClose) * 100;
  const deltaArs = Object.is(roundedDeltaArs, -0) ? 0 : roundedDeltaArs;
  const deltaPercent = Object.is(rawDeltaPercent, -0) ? 0 : rawDeltaPercent;

  return {
    previousClose,
    previousDate,
    deltaArs,
    deltaPercent,
    direction: deltaArs > 0 ? "up" : "down",
  };
}

export function normalizeIsoTimestamp(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return trimmed;
}

export function normalizeEpochTimestamp(value: unknown): string | null {
  let numeric: number;
  if (typeof value === "number") {
    numeric = value;
  } else if (typeof value === "string" && value.trim() !== "") {
    numeric = Number(value);
  } else {
    return null;
  }

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }

  const ms = numeric >= 1e12 ? numeric : numeric * 1000;
  const parsed = new Date(ms);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

export function pickLatestTimestamp(
  timestamps: readonly (string | null | undefined)[]
): string | null {
  let latest: string | null = null;
  let latestMs = Number.NEGATIVE_INFINITY;

  for (const candidate of timestamps) {
    if (!candidate) {
      continue;
    }
    const ms = Date.parse(candidate);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latest = candidate;
    }
  }

  return latest;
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

export function formatShortUpdateArt(
  isoTimestamp: string | null | undefined
): string | null {
  if (!isoTimestamp) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const parts = artShortDateTimeFormatter.formatToParts(parsed);
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  if (!day || !month || !hour || !minute) {
    return null;
  }
  return `${day.padStart(2, "0")}/${month.padStart(2, "0")} ${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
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
