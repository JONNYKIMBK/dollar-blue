import { cacheLife, cacheTag } from "next/cache";
import {
  ALLOWED_EXCHANGES,
  type BluelyticsLatestResponse,
  type BluelyticsQuote,
  type CriptoYaResponse,
  type EvolutionEntry,
  type GraphDataRow,
  type GraphPoint,
  type GraphTableRow,
  type TodayRates,
  UPSTREAM_TIMEOUT_MS,
  formatArtDate,
  formatUtcDate,
  isValidIsoDate,
  isWeekdayUtc,
  logApiError,
  mapGraphTableToPoints,
  parseUtcDate,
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

const BLUELYTICS_LATEST_URL = "https://api.bluelytics.com.ar/v2/latest";
const BLUELYTICS_EVOLUTION_URL =
  "https://api.bluelytics.com.ar/v2/evolution.json";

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
    lastUpdate: payload.last_update ?? null,
  };
}

export function normalizeCriptoYaQuote(
  payload: CriptoYaResponse
): BluelyticsQuote | null {
  const ask = parseFiniteQuoteNumber(payload.ask);
  const bid = parseFiniteQuoteNumber(payload.bid);

  if (ask === null || bid === null) {
    return null;
  }

  return {
    value_sell: ask,
    value_buy: bid,
  };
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

  const response = await fetch(BLUELYTICS_LATEST_URL, {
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

  const response = await fetch(
    `https://criptoya.com/api/${exchange}/usdt/ars/0.1`,
    {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    }
  );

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

export async function getHistoricalIndex(): Promise<HistoricalIndex> {
  "use cache";
  cacheLife(HISTORICAL_CACHE_LIFE);
  cacheTag(CACHE_TAGS.bluelyticsEvolution);

  const response = await fetch(BLUELYTICS_EVOLUTION_URL, {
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

export async function getTodayRates(
  rawExchange?: string | null,
  logRoute = "/api/today"
): Promise<ServiceResult<TodayRates>> {
  const exchange = resolveExchange(rawExchange);

  const [bluelyticsResult, criptoResult] = await Promise.allSettled([
    getBluelyticsLatest(),
    getCriptoYaQuote(exchange),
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

  let crypto: BluelyticsQuote = { value_sell: 0, value_buy: 0 };
  let cryptoAvailable = false;

  if (criptoResult.status === "fulfilled") {
    crypto = criptoResult.value;
    cryptoAvailable = true;
  } else {
    logApiError(logRoute, "Failed to fetch CriptoYa quotes", {
      exchange,
      error: serializeError(criptoResult.reason),
    });
  }

  return {
    ok: true,
    data: {
      oficial: bluelyticsResult.value.oficial,
      blue: bluelyticsResult.value.blue,
      crypto,
      exchange,
      cryptoAvailable,
      lastUpdate: bluelyticsResult.value.lastUpdate,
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

  const [indexResult, todayResult, criptoResult] = await Promise.allSettled([
    getHistoricalIndex(),
    needsToday ? getBluelyticsLatest() : Promise.resolve(null),
    needsToday && exchange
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
  } else if (needsToday && exchange) {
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

export async function getInitialDashboardData(
  todayArt: string
): Promise<InitialDashboardData> {
  const exchange = "binance";
  const [latestResult, criptoResult, indexResult] = await Promise.allSettled([
    getBluelyticsLatest(),
    getCriptoYaQuote(exchange),
    getHistoricalIndex(),
  ]);

  let todayRates: TodayRates | null = null;
  let todayCrypto: BluelyticsQuote | null = null;

  if (criptoResult.status === "fulfilled") {
    todayCrypto = criptoResult.value;
  } else {
    logApiError("/", "Failed to fetch initial CriptoYa quotes", {
      exchange,
      error: serializeError(criptoResult.reason),
    });
  }

  const todayLatest =
    latestResult.status === "fulfilled" ? latestResult.value : null;

  if (todayLatest) {
    todayRates = {
      oficial: todayLatest.oficial,
      blue: todayLatest.blue,
      crypto: todayCrypto ?? { value_sell: 0, value_buy: 0 },
      exchange,
      cryptoAvailable: todayCrypto !== null,
      lastUpdate: todayLatest.lastUpdate,
    };
  } else if (latestResult.status === "rejected") {
    logApiError("/", "Failed to fetch initial Bluelytics latest quotes", {
      exchange,
      error: serializeError(latestResult.reason),
    });
  }

  let graphPoints: GraphPoint[] | null = null;
  if (indexResult.status === "fulfilled" && todayLatest) {
    const rows = buildHistoricalRows({
      index: indexResult.value,
      endDate: todayArt,
      todayArt,
      todayLatest,
      todayCrypto,
    });
    graphPoints = mapGraphTableToPoints([GRAPH_HEADER_ROW, ...rows]);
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
