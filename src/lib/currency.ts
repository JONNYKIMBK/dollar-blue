export const ARGENTINA_TIME_ZONE = "America/Argentina/Buenos_Aires";

export const UPSTREAM_TIMEOUT_MS = 5000;

export const ALLOWED_EXCHANGES = new Set([
  "binance",
  "lemoncash",
  "bitsoalpha",
  "belo",
  "buenbit",
]);

export interface BluelyticsQuote {
  value_sell: number;
  value_buy: number;
}

export interface BluelyticsLatestResponse {
  oficial?: BluelyticsQuote;
  blue?: BluelyticsQuote;
  last_update?: string;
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

export interface TodayRates {
  oficial: BluelyticsQuote;
  blue: BluelyticsQuote;
  crypto: BluelyticsQuote;
  exchange: string;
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
  blueSell: number;
}

export function mapGraphTableToPoints(rows: GraphTableRow[]): GraphPoint[] {
  return rows.slice(1).map((row) => ({
    date: String(row[0]),
    oficialSell: Number(row[1]),
    blueSell: Number(row[3]),
  }));
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const USD_AMOUNT_INPUT_RE = /^\d*[.,]?\d*$/;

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

export function resolveExchange(raw: string | null | undefined): string {
  if (raw && ALLOWED_EXCHANGES.has(raw)) {
    return raw;
  }
  return "binance";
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
