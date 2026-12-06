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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
