import {
  DEFAULT_GRAPH_QUOTES,
  type ConversionDirection,
  type CryptoExchangeId,
  type GraphQuoteId,
  type GraphRangePreset,
  type GraphSeries,
  isDefaultGraphQuotes,
  resolveConversionDirection,
  resolveExchange,
  resolveGraphQuotes,
  resolveGraphRangePreset,
  resolveGraphSeries,
} from "@/lib/currency";

export const PREFERENCES_COOKIE_NAME = "dollar_blue_prefs";
export const PREFERENCES_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const MAX_PREFERENCES_COOKIE_LENGTH = 1024;

export interface UserPreferences {
  exchange: CryptoExchangeId;
  dir: ConversionDirection;
  range: GraphRangePreset | null;
  series: GraphSeries;
  quotes: GraphQuoteId[];
}

interface SerializedUserPreferences {
  exchange?: CryptoExchangeId;
  dir?: ConversionDirection;
  range?: GraphRangePreset;
  series?: GraphSeries;
  quotes?: GraphQuoteId[];
}

export function getDefaultUserPreferences(): UserPreferences {
  return {
    exchange: "binance",
    dir: "usd-to-ars",
    range: null,
    series: "sell",
    quotes: [...DEFAULT_GRAPH_QUOTES],
  };
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function sanitizeQuotes(raw: unknown): GraphQuoteId[] {
  if (typeof raw === "string") {
    return resolveGraphQuotes(raw);
  }
  if (!Array.isArray(raw)) {
    return [...DEFAULT_GRAPH_QUOTES];
  }
  const stringItems = raw.filter(
    (item): item is string => typeof item === "string" && !item.includes(",")
  );
  if (stringItems.length === 0) {
    return [...DEFAULT_GRAPH_QUOTES];
  }
  return resolveGraphQuotes(stringItems.join(","));
}

export function sanitizeUserPreferences(raw: unknown): UserPreferences {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return getDefaultUserPreferences();
  }

  const record = raw as Record<string, unknown>;
  const rawExchange =
    hasOwn(record, "exchange") && typeof record.exchange === "string"
      ? record.exchange
      : undefined;
  const rawDir =
    hasOwn(record, "dir") && typeof record.dir === "string"
      ? record.dir
      : undefined;
  const rawRange =
    hasOwn(record, "range") && typeof record.range === "string"
      ? record.range
      : undefined;
  const rawSeries =
    hasOwn(record, "series") && typeof record.series === "string"
      ? record.series
      : undefined;
  const rawQuotes = hasOwn(record, "quotes") ? record.quotes : undefined;

  return {
    exchange: resolveExchange(rawExchange),
    dir: resolveConversionDirection(rawDir),
    range: resolveGraphRangePreset(rawRange),
    series: resolveGraphSeries(rawSeries),
    quotes: sanitizeQuotes(rawQuotes),
  };
}

export function parsePreferencesCookie(
  rawCookieValue: string | null | undefined
): UserPreferences {
  if (!rawCookieValue || typeof rawCookieValue !== "string") {
    return getDefaultUserPreferences();
  }

  const trimmed = rawCookieValue.trim();
  if (trimmed === "" || trimmed.length > MAX_PREFERENCES_COOKIE_LENGTH) {
    return getDefaultUserPreferences();
  }

  try {
    const decoded = trimmed.startsWith("{")
      ? trimmed
      : decodeURIComponent(trimmed);
    if (decoded.length > MAX_PREFERENCES_COOKIE_LENGTH) {
      return getDefaultUserPreferences();
    }
    const parsed: unknown = JSON.parse(decoded);
    return sanitizeUserPreferences(parsed);
  } catch {
    return getDefaultUserPreferences();
  }
}

export function serializePreferencesCookie(
  preferences: Partial<UserPreferences>
): string | null {
  const sanitized = sanitizeUserPreferences(preferences);
  const payload: SerializedUserPreferences = {};

  if (sanitized.exchange !== "binance") {
    payload.exchange = sanitized.exchange;
  }
  if (sanitized.dir !== "usd-to-ars") {
    payload.dir = sanitized.dir;
  }
  if (sanitized.range !== null) {
    payload.range = sanitized.range;
  }
  if (sanitized.series !== "sell") {
    payload.series = sanitized.series;
  }
  if (!isDefaultGraphQuotes(sanitized.quotes)) {
    payload.quotes = sanitized.quotes;
  }

  if (Object.keys(payload).length === 0) {
    return null;
  }

  return encodeURIComponent(JSON.stringify(payload));
}

export function readCookieFromHeader(
  cookieHeader: string,
  cookieName: string = PREFERENCES_COOKIE_NAME
): string | null {
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const name = pair.slice(0, eqIndex).trim();
    if (name === cookieName) {
      return pair.slice(eqIndex + 1).trim();
    }
  }

  return null;
}

export function buildPreferencesCookieString(
  preferences: Partial<UserPreferences>,
  options?: { secure?: boolean }
): string {
  const serialized = serializePreferencesCookie(preferences);
  const secureAttr = options?.secure ? "; Secure" : "";

  if (serialized === null) {
    return `${PREFERENCES_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
  }

  return `${PREFERENCES_COOKIE_NAME}=${serialized}; Path=/; Max-Age=${PREFERENCES_COOKIE_MAX_AGE}; SameSite=Lax${secureAttr}`;
}

export function updatePreferencesCookie(
  patch: Partial<UserPreferences>
): UserPreferences {
  if (typeof document === "undefined") {
    return sanitizeUserPreferences(patch);
  }

  try {
    const rawCurrent = readCookieFromHeader(
      document.cookie,
      PREFERENCES_COOKIE_NAME
    );
    const current = parsePreferencesCookie(rawCurrent);
    const next = sanitizeUserPreferences({
      ...current,
      ...patch,
    });

    const secure =
      typeof window !== "undefined" && window.location.protocol === "https:";
    document.cookie = buildPreferencesCookieString(next, { secure });

    return next;
  } catch {
    return sanitizeUserPreferences(patch);
  }
}
