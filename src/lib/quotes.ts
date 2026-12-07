import { cacheLife, cacheTag } from "next/cache";
import {
  ALLOWED_EXCHANGES,
  CRYPTO_EXCHANGES,
  type ArgentinaDatosEntry,
  type BluelyticsLatestResponse,
  type BluelyticsQuote,
  type CriptoYaAllResponse,
  type CriptoYaResponse,
  type CryptoExchangeId,
  type CryptoExchangeQuote,
  type DolarApiEntry,
  type DolarApiRates,
  type EvolutionEntry,
  type GraphDataRow,
  type GraphPoint,
  type GraphTableRow,
  type QuoteInsight,
  type QuoteInsights,
  type QuoteRate,
  type SourceTimestamps,
  type SparklinePoint,
  type TodayRates,
  UPSTREAM_TIMEOUT_MS,
  calculateBrechaPercent,
  calculateDailyVariation,
  createUnavailableCryptoExchanges,
  formatArtDate,
  formatUtcDate,
  isValidIsoDate,
  isWeekdayUtc,
  logApiError,
  normalizeEpochTimestamp,
  normalizeIsoTimestamp,
  parseUtcDate,
  pickLatestTimestamp,
  resolveExchange,
  serializeError,
} from "@/lib/currency";

export const TODAY_CACHE_CONTROL =
  "public, s-maxage=60, stale-while-revalidate=300";
export const GRAPH_CACHE_CONTROL =
  "public, s-maxage=300, stale-while-revalidate=600";

export const GRAPH_HEADER_ROW: string[] = [
  "Fecha",
  "Valor oficial",
  "Valor blue",
];

export const CACHE_TAGS = {
  bluelyticsLatest: "bluelytics-latest",
  bluelyticsEvolution: "bluelytics-evolution",
  criptoya: "criptoya",
  criptoyaAll: "criptoya-all",
  dolarApi: "dolarapi-dolares",
  argentinaDatosCripto: "argentinadatos-cripto",
  argentinaDatosBolsa: "argentinadatos-bolsa",
} as const;

export const QUOTES_CACHE_LIFE = {
  stale: 60,
  revalidate: 60,
  expire: 3600,
} as const;

export const HISTORICAL_CACHE_LIFE = {
  stale: 300,
  revalidate: 300,
  expire: 86400,
} as const;

function resolveEnvUrl(key: string, fallback: string): string {
  const value = process.env[key]?.trim();
  return value || fallback;
}

function getBluelyticsLatestUrl(): string {
  return resolveEnvUrl(
    "BLUELYTICS_LATEST_URL",
    "https://api.bluelytics.com.ar/v2/latest"
  );
}

function getBluelyticsEvolutionUrl(): string {
  return resolveEnvUrl(
    "BLUELYTICS_EVOLUTION_URL",
    "https://api.bluelytics.com.ar/v2/evolution.json"
  );
}

function getCriptoYaAllUrl(): string {
  return resolveEnvUrl(
    "CRIPTOYA_ALL_URL",
    "https://criptoya.com/api/usdt/ars/0.1"
  );
}

function getCriptoYaExchangeUrl(exchange: string): string {
  const baseUrl = resolveEnvUrl(
    "CRIPTOYA_EXCHANGE_BASE_URL",
    "https://criptoya.com/api"
  );
  return `${baseUrl.replace(/\/+$/, "")}/${exchange}/usdt/ars/0.1`;
}

function getDolarApiUrl(): string {
  return resolveEnvUrl("DOLAR_API_URL", "https://dolarapi.com/v1/dolares");
}

function getArgentinaDatosCriptoUrl(): string {
  return resolveEnvUrl(
    "ARGENTINADATOS_CRIPTO_URL",
    "https://api.argentinadatos.com/v1/cotizaciones/dolares/cripto"
  );
}

function getArgentinaDatosBolsaUrl(): string {
  return resolveEnvUrl(
    "ARGENTINADATOS_BOLSA_URL",
    "https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa"
  );
}

export interface NormalizedLatestQuote {
  oficial: BluelyticsQuote;
  blue: BluelyticsQuote;
  lastUpdate: string | null;
}

export interface DailyHistoricalQuote {
  oficial: BluelyticsQuote;
  blue: BluelyticsQuote;
}

export type HistoricalIndex = Record<string, DailyHistoricalQuote>;
export type DailyQuoteIndex = Record<string, QuoteRate>;

export interface HistoricalSeriesPayload {
  data: GraphTableRow[];
  points: GraphPoint[];
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface HistoricalRatesParams {
  startDate?: string;
  endDate?: string;
  exchange?: string;
  todayArt?: string;
  logRoute?: string;
}

export interface InitialDashboardParams {
  todayArt: string;
  exchange?: string | null;
  startDate?: string;
  endDate?: string;
}

export interface InitialDashboardData {
  todayRates: TodayRates | null;
  graphPoints: GraphPoint[] | null;
}

export type GraphRangeValidation =
  | { ok: true; startDate?: string; endDate: string; todayArt: string }
  | { ok: false; error: string };

export function resolveGraphRange(
  rawStart?: string | null,
  rawEnd?: string | null,
  todayArt = formatArtDate(new Date()),
  allowLegacyPlaceholder = false
): GraphRangeValidation {
  const normalizedStart =
    rawStart && (!allowLegacyPlaceholder || rawStart !== "n")
      ? rawStart
      : undefined;
  const normalizedEnd =
    rawEnd && (!allowLegacyPlaceholder || rawEnd !== "n") ? rawEnd : undefined;

  if (normalizedStart && !isValidIsoDate(normalizedStart)) {
    return { ok: false, error: "Formato de fecha inicial inválido." };
  }

  if (normalizedEnd && !isValidIsoDate(normalizedEnd)) {
    return { ok: false, error: "Formato de fecha final inválido." };
  }

  const endDate = normalizedEnd ?? todayArt;

  if (normalizedStart && normalizedStart > endDate) {
    return {
      ok: false,
      error: "La fecha inicial debe ser anterior o igual a la fecha final.",
    };
  }

  return {
    ok: true,
    startDate: normalizedStart,
    endDate,
    todayArt,
  };
}

function parseFiniteQuoteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeLatestQuote(
  payload: BluelyticsLatestResponse
): NormalizedLatestQuote | null {
  const oficialSell = parseFiniteQuoteNumber(payload.oficial?.value_sell);
  const oficialBuy = parseFiniteQuoteNumber(payload.oficial?.value_buy);
  const blueSell = parseFiniteQuoteNumber(payload.blue?.value_sell);
  const blueBuy = parseFiniteQuoteNumber(payload.blue?.value_buy);

  if (
    oficialSell === null ||
    oficialBuy === null ||
    blueSell === null ||
    blueBuy === null
  ) {
    return null;
  }

  return {
    oficial: {
      value_sell: oficialSell,
      value_buy: oficialBuy,
    },
    blue: {
      value_sell: blueSell,
      value_buy: blueBuy,
    },
    lastUpdate: normalizeIsoTimestamp(payload.last_update),
  };
}

export function normalizeCriptoYaQuote(
  payload: CriptoYaResponse
): BluelyticsQuote | null {
  const ask = parseFiniteQuoteNumber(payload.ask);
  const bid = parseFiniteQuoteNumber(payload.bid);

  if (ask === null || bid === null || ask <= 0 || bid <= 0) {
    return null;
  }

  return {
    value_sell: ask,
    value_buy: bid,
  };
}

export function normalizeCriptoYaAllQuotes(
  payload: CriptoYaAllResponse
): CryptoExchangeQuote[] {
  return CRYPTO_EXCHANGES.map(({ id, label }) => {
    const raw = payload[id];
    const normalized = raw ? normalizeCriptoYaQuote(raw) : null;
    if (!normalized) {
      return {
        exchange: id,
        label,
        value_sell: 0,
        value_buy: 0,
        available: false,
        updatedAt: null,
      };
    }

    return {
      exchange: id,
      label,
      value_sell: normalized.value_sell,
      value_buy: normalized.value_buy,
      available: true,
      updatedAt: normalizeEpochTimestamp(raw?.time),
    };
  });
}

export function normalizeDolarApiQuote(
  entry: DolarApiEntry | undefined
): QuoteRate | null {
  if (!entry) {
    return null;
  }

  const venta = parseFiniteQuoteNumber(entry.venta);
  if (venta === null || venta <= 0) {
    return null;
  }

  const compra = parseFiniteQuoteNumber(entry.compra);
  return {
    value_sell: venta,
    value_buy: compra !== null && compra > 0 ? compra : null,
    updatedAt: normalizeIsoTimestamp(entry.fechaActualizacion),
  };
}

export function normalizeDolarApiDolares(
  entries: DolarApiEntry[]
): DolarApiRates {
  let mep: QuoteRate | null = null;
  let ccl: QuoteRate | null = null;
  let tarjeta: QuoteRate | null = null;

  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    if (entry.casa === "bolsa") {
      mep = normalizeDolarApiQuote(entry);
    } else if (entry.casa === "contadoconliqui") {
      ccl = normalizeDolarApiQuote(entry);
    } else if (entry.casa === "tarjeta") {
      tarjeta = normalizeDolarApiQuote(entry);
    }
  }

  return { mep, ccl, tarjeta };
}

export function buildHistoricalIndex(
  entries: EvolutionEntry[]
): HistoricalIndex {
  const grouped = new Map<
    string,
    { oficial?: BluelyticsQuote; blue?: BluelyticsQuote }
  >();

  for (const entry of entries) {
    if (
      !isValidIsoDate(entry.date) ||
      !isWeekdayUtc(parseUtcDate(entry.date))
    ) {
      continue;
    }

    const valueSell = parseFiniteQuoteNumber(entry.value_sell);
    const valueBuy = parseFiniteQuoteNumber(entry.value_buy);
    if (valueSell === null || valueBuy === null) {
      continue;
    }

    let bucket = grouped.get(entry.date);
    if (!bucket) {
      bucket = {};
      grouped.set(entry.date, bucket);
    }

    if (entry.source === "Oficial") {
      bucket.oficial = { value_sell: valueSell, value_buy: valueBuy };
    } else if (entry.source === "Blue") {
      bucket.blue = { value_sell: valueSell, value_buy: valueBuy };
    }
  }

  const index: HistoricalIndex = {};
  for (const [date, quotes] of grouped.entries()) {
    if (quotes.oficial && quotes.blue) {
      index[date] = {
        oficial: quotes.oficial,
        blue: quotes.blue,
      };
    }
  }

  return index;
}

export function buildArgentinaDatosIndex(
  entries: ArgentinaDatosEntry[],
  options: { weekdaysOnly: boolean }
): DailyQuoteIndex {
  const index: DailyQuoteIndex = {};

  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || !entry.fecha) {
      continue;
    }
    if (!isValidIsoDate(entry.fecha)) {
      continue;
    }
    if (options.weekdaysOnly && !isWeekdayUtc(parseUtcDate(entry.fecha))) {
      continue;
    }

    const venta = parseFiniteQuoteNumber(entry.venta);
    if (venta === null || venta <= 0) {
      continue;
    }
    const compra = parseFiniteQuoteNumber(entry.compra);
    index[entry.fecha] = {
      value_sell: venta,
      value_buy: compra !== null && compra > 0 ? compra : null,
    };
  }

  return index;
}

function resolveDefaultWindowStartDate(
  endDate: string,
  todayArt: string
): string {
  const isEndToday = endDate === todayArt;
  const cursor = parseUtcDate(endDate);
  let weekdaysFound = !isEndToday && isWeekdayUtc(cursor) ? 1 : 0;
  let iterations = 0;

  while (weekdaysFound < 30 && iterations < 90) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    iterations++;
    if (isWeekdayUtc(cursor)) {
      weekdaysFound++;
    }
  }

  return formatUtcDate(cursor);
}

export function buildHistoricalPoints(params: {
  index: HistoricalIndex;
  cryptoIndex?: DailyQuoteIndex;
  mepIndex?: DailyQuoteIndex;
  startDate?: string;
  endDate: string;
  todayArt: string;
  todayLatest: NormalizedLatestQuote | null;
  todayCrypto: BluelyticsQuote | null;
  todayMep?: QuoteRate | null;
}): GraphPoint[] {
  const {
    index,
    cryptoIndex = {},
    mepIndex = {},
    startDate,
    endDate,
    todayArt,
    todayLatest,
    todayCrypto,
    todayMep = null,
  } = params;

  const effectiveStart =
    startDate ?? resolveDefaultWindowStartDate(endDate, todayArt);
  const dates = new Set<string>();

  for (const day of Object.keys(index)) {
    if (day >= effectiveStart && day <= endDate) {
      dates.add(day);
    }
  }
  for (const day of Object.keys(cryptoIndex)) {
    if (day >= effectiveStart && day <= endDate) {
      dates.add(day);
    }
  }
  for (const day of Object.keys(mepIndex)) {
    if (day >= effectiveStart && day <= endDate) {
      dates.add(day);
    }
  }

  const todayInRange = effectiveStart <= todayArt && endDate >= todayArt;
  const isTodayWeekday = isWeekdayUtc(parseUtcDate(todayArt));
  const hasLiveCrypto =
    todayCrypto !== null &&
    Number.isFinite(todayCrypto.value_sell) &&
    todayCrypto.value_sell > 0;

  if (todayInRange) {
    if (
      (isTodayWeekday && (todayLatest || todayMep)) ||
      hasLiveCrypto
    ) {
      dates.add(todayArt);
    }
  }

  const sortedDates = [...dates].sort();

  return sortedDates.map((day) => {
    const isToday = day === todayArt;
    const baseQuotes =
      index[day] ??
      (isToday && isTodayWeekday && todayLatest
        ? { oficial: todayLatest.oficial, blue: todayLatest.blue }
        : null);

    const cryptoQuote =
      cryptoIndex[day] ??
      (isToday && hasLiveCrypto && todayCrypto
        ? {
            value_sell: todayCrypto.value_sell,
            value_buy:
              Number.isFinite(todayCrypto.value_buy) &&
              todayCrypto.value_buy > 0
                ? todayCrypto.value_buy
                : null,
          }
        : null);

    const mepQuote =
      mepIndex[day] ??
      (isToday && isTodayWeekday && todayMep ? todayMep : null);

    const oficialSell = baseQuotes?.oficial.value_sell ?? null;
    const oficialBuy = baseQuotes?.oficial.value_buy ?? null;
    const blueSell = baseQuotes?.blue.value_sell ?? null;
    const blueBuy = baseQuotes?.blue.value_buy ?? null;

    return {
      date: day,
      oficialSell,
      oficialBuy,
      blueSell,
      blueBuy,
      cryptoSell: cryptoQuote?.value_sell ?? null,
      cryptoBuy: cryptoQuote?.value_buy ?? null,
      mepSell: mepQuote?.value_sell ?? null,
      mepBuy: mepQuote?.value_buy ?? null,
      brechaSell: calculateBrechaPercent(oficialSell, blueSell),
    };
  });
}

function pointsToTableRows(points: GraphPoint[]): GraphDataRow[] {
  return points.map((point) => [
    point.date,
    point.oficialSell,
    point.oficialBuy,
    point.blueSell,
    point.blueBuy,
    point.cryptoSell ?? 0,
    point.cryptoBuy ?? 0,
  ]);
}

export function buildHistoricalRows(params: {
  index: HistoricalIndex;
  startDate?: string;
  endDate: string;
  todayArt: string;
  todayLatest: NormalizedLatestQuote | null;
  todayCrypto: BluelyticsQuote | null;
}): GraphDataRow[] {
  const { index, startDate, endDate, todayArt, todayLatest, todayCrypto } =
    params;
  const rows: GraphDataRow[] = [];

  if (startDate) {
    const matchingDates = Object.keys(index)
      .filter((date) => date >= startDate && date <= endDate)
      .sort();

    for (const day of matchingDates) {
      const dayQuotes = index[day];
      if (dayQuotes) {
        rows.push([
          day,
          dayQuotes.oficial.value_sell,
          dayQuotes.oficial.value_buy,
          dayQuotes.blue.value_sell,
          dayQuotes.blue.value_buy,
          0,
          0,
        ]);
      }
    }

    if (
      startDate <= todayArt &&
      endDate >= todayArt &&
      !index[todayArt] &&
      todayLatest
    ) {
      rows.push([
        todayArt,
        todayLatest.oficial.value_sell,
        todayLatest.oficial.value_buy,
        todayLatest.blue.value_sell,
        todayLatest.blue.value_buy,
        todayCrypto?.value_sell ?? 0,
        todayCrypto?.value_buy ?? 0,
      ]);
    }

    return rows;
  }

  const isEndToday = endDate === todayArt;
  const cursor = parseUtcDate(endDate);
  let weekdaysFound = 0;
  let iterations = 0;

  if (isEndToday) {
    if (todayLatest) {
      rows.push([
        todayArt,
        todayLatest.oficial.value_sell,
        todayLatest.oficial.value_buy,
        todayLatest.blue.value_sell,
        todayLatest.blue.value_buy,
        todayCrypto?.value_sell ?? 0,
        todayCrypto?.value_buy ?? 0,
      ]);
    }
  } else if (isWeekdayUtc(cursor)) {
    weekdaysFound++;
    const dayQuotes = index[endDate];
    if (dayQuotes) {
      rows.push([
        endDate,
        dayQuotes.oficial.value_sell,
        dayQuotes.oficial.value_buy,
        dayQuotes.blue.value_sell,
        dayQuotes.blue.value_buy,
        0,
        0,
      ]);
    }
  }

  while (weekdaysFound < 30 && iterations < 90) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    iterations++;

    if (!isWeekdayUtc(cursor)) {
      continue;
    }

    weekdaysFound++;
    const day = formatUtcDate(cursor);
    const dayQuotes = index[day];
    if (dayQuotes) {
      rows.push([
        day,
        dayQuotes.oficial.value_sell,
        dayQuotes.oficial.value_buy,
        dayQuotes.blue.value_sell,
        dayQuotes.blue.value_buy,
        0,
        0,
      ]);
    }
  }

  rows.reverse();
  return rows;
}

export async function getBluelyticsLatest(): Promise<NormalizedLatestQuote> {
  "use cache";
  cacheLife(QUOTES_CACHE_LIFE);
  cacheTag(CACHE_TAGS.bluelyticsLatest);

  const response = await fetch(getBluelyticsLatestUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Bluelytics latest HTTP ${response.status}`);
  }

  const payload = (await response.json()) as BluelyticsLatestResponse;
  const normalized = normalizeLatestQuote(payload);

  if (!normalized) {
    throw new Error("Invalid numeric payload from Bluelytics");
  }

  return normalized;
}

export async function getCriptoYaQuote(
  exchange: string
): Promise<BluelyticsQuote> {
  "use cache";
  if (!ALLOWED_EXCHANGES.has(exchange)) {
    throw new Error(`Unsupported exchange: ${exchange}`);
  }

  cacheLife(QUOTES_CACHE_LIFE);
  cacheTag(CACHE_TAGS.criptoya, `${CACHE_TAGS.criptoya}-${exchange}`);

  const response = await fetch(getCriptoYaExchangeUrl(exchange), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`CriptoYa ${exchange} HTTP ${response.status}`);
  }

  const payload = (await response.json()) as CriptoYaResponse;
  const normalized = normalizeCriptoYaQuote(payload);

  if (!normalized) {
    throw new Error(`Invalid numeric payload from CriptoYa (${exchange})`);
  }

  return normalized;
}

export async function getCriptoYaAllQuotes(): Promise<CryptoExchangeQuote[]> {
  "use cache";
  cacheLife(QUOTES_CACHE_LIFE);
  cacheTag(CACHE_TAGS.criptoya, CACHE_TAGS.criptoyaAll);

  const response = await fetch(getCriptoYaAllUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`CriptoYa all HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Invalid payload from CriptoYa");
  }

  return normalizeCriptoYaAllQuotes(payload as CriptoYaAllResponse);
}

export async function getDolarApiDolares(): Promise<DolarApiRates> {
  "use cache";
  cacheLife(QUOTES_CACHE_LIFE);
  cacheTag(CACHE_TAGS.dolarApi);

  const response = await fetch(getDolarApiUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DolarApi HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error("Invalid payload from DolarApi");
  }

  return normalizeDolarApiDolares(payload as DolarApiEntry[]);
}

export async function getHistoricalIndex(): Promise<HistoricalIndex> {
  "use cache";
  cacheLife(HISTORICAL_CACHE_LIFE);
  cacheTag(CACHE_TAGS.bluelyticsEvolution);

  const response = await fetch(getBluelyticsEvolutionUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Bluelytics evolution HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error("Invalid evolution payload from Bluelytics");
  }

  return buildHistoricalIndex(payload as EvolutionEntry[]);
}

export async function getArgentinaDatosCriptoHistory(): Promise<DailyQuoteIndex> {
  "use cache";
  cacheLife(HISTORICAL_CACHE_LIFE);
  cacheTag(CACHE_TAGS.argentinaDatosCripto);

  const response = await fetch(getArgentinaDatosCriptoUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`ArgentinaDatos cripto HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error("Invalid cripto payload from ArgentinaDatos");
  }

  return buildArgentinaDatosIndex(payload as ArgentinaDatosEntry[], {
    weekdaysOnly: false,
  });
}

export async function getArgentinaDatosMepHistory(): Promise<DailyQuoteIndex> {
  "use cache";
  cacheLife(HISTORICAL_CACHE_LIFE);
  cacheTag(CACHE_TAGS.argentinaDatosBolsa);

  const response = await fetch(getArgentinaDatosBolsaUrl(), {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`ArgentinaDatos bolsa HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error("Invalid bolsa payload from ArgentinaDatos");
  }

  return buildArgentinaDatosIndex(payload as ArgentinaDatosEntry[], {
    weekdaysOnly: true,
  });
}

function selectCryptoQuote(
  cryptoExchanges: CryptoExchangeQuote[],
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

const SPARKLINE_DAYS = 7;

interface SeriesEntry {
  date: string;
  value: number;
}

function resolveIsoDateFromTimestamp(
  timestamp: string | null | undefined
): string | null {
  if (!timestamp) {
    return null;
  }
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const formatted = formatArtDate(parsed);
  return isValidIsoDate(formatted) ? formatted : null;
}

export function extractSparklinePoints(
  entries: readonly SeriesEntry[],
  limit = SPARKLINE_DAYS
): SparklinePoint[] {
  if (limit <= 0) {
    return [];
  }

  const deduped = new Map<string, number>();
  for (const entry of entries) {
    if (
      !isValidIsoDate(entry.date) ||
      !Number.isFinite(entry.value) ||
      entry.value <= 0
    ) {
      continue;
    }
    deduped.set(entry.date, entry.value);
  }

  return [...deduped.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .slice(-limit)
    .map(([date, value]) => ({ date, value }));
}

function buildSingleQuoteInsight(params: {
  historicalEntries: readonly SeriesEntry[];
  liveValue: number | null | undefined;
  liveUpdatedAt: string | null | undefined;
  todayArt: string;
  weekdaysOnly: boolean;
}): QuoteInsight {
  const {
    historicalEntries,
    liveValue,
    liveUpdatedAt,
    todayArt,
    weekdaysOnly,
  } = params;

  const deduped = new Map<string, number>();
  for (const entry of historicalEntries) {
    if (
      !isValidIsoDate(entry.date) ||
      entry.date > todayArt ||
      !Number.isFinite(entry.value) ||
      entry.value <= 0
    ) {
      continue;
    }
    if (weekdaysOnly && !isWeekdayUtc(parseUtcDate(entry.date))) {
      continue;
    }
    deduped.set(entry.date, entry.value);
  }

  const sortedHistorical: SeriesEntry[] = [...deduped.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, value]) => ({ date, value }));

  const latestHistorical = sortedHistorical.at(-1) ?? null;
  const quoteDate = resolveIsoDateFromTimestamp(liveUpdatedAt);
  const isTodayWeekday = isWeekdayUtc(parseUtcDate(todayArt));

  const referenceDate =
    quoteDate &&
    quoteDate <= todayArt &&
    (!latestHistorical || latestHistorical.date <= quoteDate)
      ? quoteDate
      : weekdaysOnly && !isTodayWeekday
        ? (latestHistorical?.date ?? todayArt)
        : todayArt;

  let previousEntry: SeriesEntry | null = null;
  for (let i = sortedHistorical.length - 1; i >= 0; i--) {
    const candidate = sortedHistorical[i];
    if (candidate && candidate.date < referenceDate) {
      previousEntry = candidate;
      break;
    }
  }

  const hasLiveValue =
    liveValue !== null &&
    liveValue !== undefined &&
    Number.isFinite(liveValue) &&
    liveValue > 0;

  const variation =
    hasLiveValue && previousEntry
      ? calculateDailyVariation(
          liveValue,
          previousEntry.value,
          previousEntry.date
        )
      : null;

  const sparklineSource: SeriesEntry[] = [...sortedHistorical];
  if (
    hasLiveValue &&
    (!weekdaysOnly || isWeekdayUtc(parseUtcDate(referenceDate)))
  ) {
    sparklineSource.push({ date: referenceDate, value: liveValue });
  }

  return {
    variation,
    previousClose: previousEntry
      ? { date: previousEntry.date, value: previousEntry.value }
      : null,
    sparkline7d: extractSparklinePoints(sparklineSource, SPARKLINE_DAYS),
  };
}

export function buildQuoteInsights(params: {
  index: HistoricalIndex;
  cryptoIndex?: DailyQuoteIndex;
  mepIndex?: DailyQuoteIndex;
  todayArt: string;
  todayLatest: NormalizedLatestQuote | null;
  todayCrypto: BluelyticsQuote | null;
  cryptoUpdatedAt?: string | null;
  todayMep: QuoteRate | null;
}): QuoteInsights {
  const {
    index,
    cryptoIndex = {},
    mepIndex = {},
    todayArt,
    todayLatest,
    todayCrypto,
    cryptoUpdatedAt = null,
    todayMep,
  } = params;

  const oficialEntries: SeriesEntry[] = [];
  const blueEntries: SeriesEntry[] = [];
  for (const [date, quote] of Object.entries(index)) {
    oficialEntries.push({ date, value: quote.oficial.value_sell });
    blueEntries.push({ date, value: quote.blue.value_sell });
  }

  const cryptoEntries: SeriesEntry[] = Object.entries(cryptoIndex).map(
    ([date, quote]) => ({ date, value: quote.value_sell })
  );
  const mepEntries: SeriesEntry[] = Object.entries(mepIndex).map(
    ([date, quote]) => ({ date, value: quote.value_sell })
  );

  return {
    oficial: buildSingleQuoteInsight({
      historicalEntries: oficialEntries,
      liveValue: todayLatest?.oficial.value_sell ?? null,
      liveUpdatedAt: todayLatest?.lastUpdate ?? null,
      todayArt,
      weekdaysOnly: true,
    }),
    blue: buildSingleQuoteInsight({
      historicalEntries: blueEntries,
      liveValue: todayLatest?.blue.value_sell ?? null,
      liveUpdatedAt: todayLatest?.lastUpdate ?? null,
      todayArt,
      weekdaysOnly: true,
    }),
    crypto: buildSingleQuoteInsight({
      historicalEntries: cryptoEntries,
      liveValue: todayCrypto?.value_sell ?? null,
      liveUpdatedAt: cryptoUpdatedAt,
      todayArt,
      weekdaysOnly: false,
    }),
    mep: buildSingleQuoteInsight({
      historicalEntries: mepEntries,
      liveValue: todayMep?.value_sell ?? null,
      liveUpdatedAt: todayMep?.updatedAt ?? null,
      todayArt,
      weekdaysOnly: true,
    }),
  };
}

function buildSourceTimestamps(
  bluelyticsLastUpdate: string | null,
  cryptoUpdatedAt: string | null,
  dolarApiRates: DolarApiRates
): SourceTimestamps {
  return {
    bluelytics: bluelyticsLastUpdate,
    criptoya: cryptoUpdatedAt,
    dolarApi: pickLatestTimestamp([
      dolarApiRates.mep?.updatedAt,
      dolarApiRates.ccl?.updatedAt,
      dolarApiRates.tarjeta?.updatedAt,
    ]),
  };
}

export async function getTodayRates(
  rawExchange?: string | null,
  logRoute = "/api/today",
  todayArt = formatArtDate(new Date())
): Promise<ServiceResult<TodayRates>> {
  const exchange = resolveExchange(rawExchange);

  const [
    bluelyticsResult,
    criptoAllResult,
    dolarApiResult,
    indexResult,
    criptoHistoryResult,
    mepHistoryResult,
  ] = await Promise.allSettled([
    getBluelyticsLatest(),
    getCriptoYaAllQuotes(),
    getDolarApiDolares(),
    getHistoricalIndex(),
    getArgentinaDatosCriptoHistory(),
    getArgentinaDatosMepHistory(),
  ]);

  if (bluelyticsResult.status !== "fulfilled") {
    logApiError(logRoute, "Failed to fetch Bluelytics latest quotes", {
      exchange,
      error: serializeError(bluelyticsResult.reason),
    });
    return {
      ok: false,
      error: "No se pudo obtener la cotización oficial y blue.",
    };
  }

  let cryptoExchanges: CryptoExchangeQuote[] =
    createUnavailableCryptoExchanges();

  if (criptoAllResult.status === "fulfilled") {
    cryptoExchanges = criptoAllResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch CriptoYa quotes", {
      exchange,
      error: serializeError(criptoAllResult.reason),
    });
  }

  let dolarApiRates: DolarApiRates = { mep: null, ccl: null, tarjeta: null };
  if (dolarApiResult.status === "fulfilled") {
    dolarApiRates = dolarApiResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch DolarApi quotes", {
      exchange,
      error: serializeError(dolarApiResult.reason),
    });
  }

  let historicalIndex: HistoricalIndex = {};
  if (indexResult.status === "fulfilled") {
    historicalIndex = indexResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch Bluelytics historical data", {
      exchange,
      error: serializeError(indexResult.reason),
    });
  }

  let cryptoIndex: DailyQuoteIndex = {};
  if (criptoHistoryResult.status === "fulfilled") {
    cryptoIndex = criptoHistoryResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch ArgentinaDatos cripto history", {
      exchange,
      error: serializeError(criptoHistoryResult.reason),
    });
  }

  let mepIndex: DailyQuoteIndex = {};
  if (mepHistoryResult.status === "fulfilled") {
    mepIndex = mepHistoryResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch ArgentinaDatos bolsa history", {
      exchange,
      error: serializeError(mepHistoryResult.reason),
    });
  }

  const { crypto, cryptoAvailable, cryptoUpdatedAt } = selectCryptoQuote(
    cryptoExchanges,
    exchange
  );
  const sourceTimestamps = buildSourceTimestamps(
    bluelyticsResult.value.lastUpdate,
    cryptoUpdatedAt,
    dolarApiRates
  );
  const insights = buildQuoteInsights({
    index: historicalIndex,
    cryptoIndex,
    mepIndex,
    todayArt,
    todayLatest: bluelyticsResult.value,
    todayCrypto: cryptoAvailable ? crypto : null,
    cryptoUpdatedAt,
    todayMep: dolarApiRates.mep,
  });

  return {
    ok: true,
    data: {
      oficial: bluelyticsResult.value.oficial,
      blue: bluelyticsResult.value.blue,
      crypto,
      mep: dolarApiRates.mep,
      ccl: dolarApiRates.ccl,
      tarjeta: dolarApiRates.tarjeta,
      cryptoExchanges,
      exchange,
      cryptoAvailable,
      lastUpdate: bluelyticsResult.value.lastUpdate,
      sourceTimestamps,
      insights,
    },
  };
}

export async function getHistoricalRates(
  params: HistoricalRatesParams = {}
): Promise<ServiceResult<GraphTableRow[]>> {
  const logRoute = params.logRoute ?? "/api/graph";
  const todayArt = params.todayArt ?? formatArtDate(new Date());
  const startDate = params.startDate;
  const endDate = params.endDate ?? todayArt;
  const exchange =
    params.exchange && ALLOWED_EXCHANGES.has(params.exchange)
      ? params.exchange
      : undefined;
  const isEndToday = endDate === todayArt;
  const needsToday = !startDate && isEndToday;
  const includesToday =
    needsToday ||
    (Boolean(startDate) && startDate! <= todayArt && endDate >= todayArt);

  const [indexResult, todayResult, criptoResult] = await Promise.allSettled([
    getHistoricalIndex(),
    includesToday ? getBluelyticsLatest() : Promise.resolve(null),
    includesToday && exchange
      ? getCriptoYaQuote(exchange)
      : Promise.resolve(null),
  ]);

  if (
    indexResult.status !== "fulfilled" ||
    (needsToday && todayResult.status !== "fulfilled")
  ) {
    logApiError(logRoute, "Failed to fetch Bluelytics historical data", {
      startDate: startDate ?? null,
      endDate,
      historicError:
        indexResult.status === "rejected"
          ? serializeError(indexResult.reason)
          : undefined,
      todayError:
        todayResult.status === "rejected"
          ? serializeError(todayResult.reason)
          : undefined,
    });
    return {
      ok: false,
      error: "No se pudo obtener el histórico de cotizaciones.",
    };
  }

  let todayCrypto: BluelyticsQuote | null = null;
  if (criptoResult.status === "fulfilled") {
    todayCrypto = criptoResult.value;
  } else if (includesToday && exchange) {
    logApiError(logRoute, "Failed to fetch CriptoYa quotes", {
      exchange,
      error: serializeError(criptoResult.reason),
    });
  }

  const rows = buildHistoricalRows({
    index: indexResult.value,
    startDate,
    endDate,
    todayArt,
    todayLatest: todayResult.status === "fulfilled" ? todayResult.value : null,
    todayCrypto,
  });

  return {
    ok: true,
    data: [GRAPH_HEADER_ROW, ...rows],
  };
}

export async function getHistoricalSeries(
  params: HistoricalRatesParams = {}
): Promise<ServiceResult<HistoricalSeriesPayload>> {
  const logRoute = params.logRoute ?? "/api/graph";
  const todayArt = params.todayArt ?? formatArtDate(new Date());
  const startDate = params.startDate;
  const endDate = params.endDate ?? todayArt;
  const exchange =
    params.exchange && ALLOWED_EXCHANGES.has(params.exchange)
      ? params.exchange
      : undefined;
  const isEndToday = endDate === todayArt;
  const isTodayWeekday = isWeekdayUtc(parseUtcDate(todayArt));
  const needsToday = !startDate && isEndToday && isTodayWeekday;
  const includesToday =
    (!startDate && isEndToday) ||
    (Boolean(startDate) && startDate! <= todayArt && endDate >= todayArt);

  const [
    indexResult,
    todayResult,
    criptoTodayResult,
    dolarApiResult,
    criptoHistoryResult,
    mepHistoryResult,
  ] = await Promise.allSettled([
    getHistoricalIndex(),
    includesToday && isTodayWeekday ? getBluelyticsLatest() : Promise.resolve(null),
    includesToday && exchange
      ? getCriptoYaQuote(exchange)
      : Promise.resolve(null),
    includesToday && isTodayWeekday ? getDolarApiDolares() : Promise.resolve(null),
    getArgentinaDatosCriptoHistory(),
    getArgentinaDatosMepHistory(),
  ]);

  if (
    indexResult.status !== "fulfilled" ||
    (needsToday && todayResult.status !== "fulfilled")
  ) {
    logApiError(logRoute, "Failed to fetch Bluelytics historical data", {
      startDate: startDate ?? null,
      endDate,
      historicError:
        indexResult.status === "rejected"
          ? serializeError(indexResult.reason)
          : undefined,
      todayError:
        todayResult.status === "rejected"
          ? serializeError(todayResult.reason)
          : undefined,
    });
    return {
      ok: false,
      error: "No se pudo obtener el histórico de cotizaciones.",
    };
  }

  let todayCrypto: BluelyticsQuote | null = null;
  if (criptoTodayResult.status === "fulfilled") {
    todayCrypto = criptoTodayResult.value;
  } else if (includesToday && exchange) {
    logApiError(logRoute, "Failed to fetch CriptoYa quotes", {
      exchange,
      error: serializeError(criptoTodayResult.reason),
    });
  }

  let todayMep: QuoteRate | null = null;
  if (dolarApiResult.status === "fulfilled") {
    todayMep = dolarApiResult.value?.mep ?? null;
  } else if (includesToday && isTodayWeekday) {
    logApiError(logRoute, "Failed to fetch DolarApi quotes for historical series", {
      startDate: startDate ?? null,
      endDate,
      error: serializeError(dolarApiResult.reason),
    });
  }

  let cryptoIndex: DailyQuoteIndex = {};
  if (criptoHistoryResult.status === "fulfilled") {
    cryptoIndex = criptoHistoryResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch ArgentinaDatos cripto history", {
      startDate: startDate ?? null,
      endDate,
      error: serializeError(criptoHistoryResult.reason),
    });
  }

  let mepIndex: DailyQuoteIndex = {};
  if (mepHistoryResult.status === "fulfilled") {
    mepIndex = mepHistoryResult.value;
  } else {
    logApiError(logRoute, "Failed to fetch ArgentinaDatos bolsa history", {
      startDate: startDate ?? null,
      endDate,
      error: serializeError(mepHistoryResult.reason),
    });
  }

  const points = buildHistoricalPoints({
    index: indexResult.value,
    cryptoIndex,
    mepIndex,
    startDate,
    endDate,
    todayArt,
    todayLatest: todayResult.status === "fulfilled" ? todayResult.value : null,
    todayCrypto,
    todayMep,
  });

  return {
    ok: true,
    data: {
      data: [GRAPH_HEADER_ROW, ...pointsToTableRows(points)],
      points,
    },
  };
}

export async function getInitialDashboardData(
  input: string | InitialDashboardParams
): Promise<InitialDashboardData> {
  const params: InitialDashboardParams =
    typeof input === "string" ? { todayArt: input } : input;
  const todayArt = params.todayArt;
  const exchange = resolveExchange(params.exchange);
  const startDate = params.startDate;
  const endDate = params.endDate ?? todayArt;

  const [
    latestResult,
    criptoAllResult,
    dolarApiResult,
    indexResult,
    criptoHistoryResult,
    mepHistoryResult,
  ] = await Promise.allSettled([
    getBluelyticsLatest(),
    getCriptoYaAllQuotes(),
    getDolarApiDolares(),
    getHistoricalIndex(),
    getArgentinaDatosCriptoHistory(),
    getArgentinaDatosMepHistory(),
  ]);

  let cryptoExchanges: CryptoExchangeQuote[] =
    createUnavailableCryptoExchanges();

  if (criptoAllResult.status === "fulfilled") {
    cryptoExchanges = criptoAllResult.value;
  } else {
    logApiError("/", "Failed to fetch initial CriptoYa quotes", {
      exchange,
      error: serializeError(criptoAllResult.reason),
    });
  }

  let dolarApiRates: DolarApiRates = { mep: null, ccl: null, tarjeta: null };
  if (dolarApiResult.status === "fulfilled") {
    dolarApiRates = dolarApiResult.value;
  } else {
    logApiError("/", "Failed to fetch initial DolarApi quotes", {
      exchange,
      error: serializeError(dolarApiResult.reason),
    });
  }

  let cryptoIndex: DailyQuoteIndex = {};
  if (criptoHistoryResult.status === "fulfilled") {
    cryptoIndex = criptoHistoryResult.value;
  } else {
    logApiError("/", "Failed to fetch initial ArgentinaDatos cripto history", {
      todayArt,
      error: serializeError(criptoHistoryResult.reason),
    });
  }

  let mepIndex: DailyQuoteIndex = {};
  if (mepHistoryResult.status === "fulfilled") {
    mepIndex = mepHistoryResult.value;
  } else {
    logApiError("/", "Failed to fetch initial ArgentinaDatos bolsa history", {
      todayArt,
      error: serializeError(mepHistoryResult.reason),
    });
  }

  const { crypto, cryptoAvailable, cryptoUpdatedAt } = selectCryptoQuote(
    cryptoExchanges,
    exchange
  );
  const todayLatest =
    latestResult.status === "fulfilled" ? latestResult.value : null;

  let todayRates: TodayRates | null = null;
  if (todayLatest) {
    const historicalIndex =
      indexResult.status === "fulfilled" ? indexResult.value : {};
    todayRates = {
      oficial: todayLatest.oficial,
      blue: todayLatest.blue,
      crypto,
      mep: dolarApiRates.mep,
      ccl: dolarApiRates.ccl,
      tarjeta: dolarApiRates.tarjeta,
      cryptoExchanges,
      exchange,
      cryptoAvailable,
      lastUpdate: todayLatest.lastUpdate,
      sourceTimestamps: buildSourceTimestamps(
        todayLatest.lastUpdate,
        cryptoUpdatedAt,
        dolarApiRates
      ),
      insights: buildQuoteInsights({
        index: historicalIndex,
        cryptoIndex,
        mepIndex,
        todayArt,
        todayLatest,
        todayCrypto: cryptoAvailable ? crypto : null,
        cryptoUpdatedAt,
        todayMep: dolarApiRates.mep,
      }),
    };
  } else if (latestResult.status === "rejected") {
    logApiError("/", "Failed to fetch initial Bluelytics latest quotes", {
      exchange,
      error: serializeError(latestResult.reason),
    });
  }

  let graphPoints: GraphPoint[] | null = null;
  const needsTodayForGraph =
    !startDate && endDate === todayArt && isWeekdayUtc(parseUtcDate(todayArt));
  if (
    indexResult.status === "fulfilled" &&
    (!needsTodayForGraph || todayLatest)
  ) {
    graphPoints = buildHistoricalPoints({
      index: indexResult.value,
      cryptoIndex,
      mepIndex,
      startDate,
      endDate,
      todayArt,
      todayLatest,
      todayCrypto: cryptoAvailable ? crypto : null,
      todayMep: dolarApiRates.mep,
    });
  } else {
    logApiError("/", "Failed to fetch initial historical quotes", {
      todayArt,
      historicError:
        indexResult.status === "rejected"
          ? serializeError(indexResult.reason)
          : undefined,
      todayError:
        latestResult.status === "rejected"
          ? serializeError(latestResult.reason)
          : undefined,
    });
  }

  return {
    todayRates,
    graphPoints,
  };
}
