"use client";

import {
  Box,
  Button,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { track } from "@vercel/analytics";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  QUOTE_COLORS,
  type ConversionDirection,
  type CryptoExchangeId,
  type DailyVariation,
  type SparklinePoint,
  type TodayRates,
  calculateBrechaPercent,
  calculateDailyVariation,
  convertAmount,
  createUnavailableCryptoExchanges,
  findBestCryptoExchanges,
  formatDecimalAr,
  formatIntegerAr,
  formatLastUpdateArt,
  formatPercentAr,
  formatShortIsoDate,
  formatShortUpdateArt,
  getExchangeLabel,
  isValidUsdAmountInput,
  parseUsdAmountInput,
  pickLatestTimestamp,
  resolveExchange,
  selectCryptoQuote,
  sortCryptoExchangesBySpread,
} from "@/lib/currency";
import { DASHBOARD_MAX_WIDTH, SURFACE_COLORS } from "@/lib/layout";
import { updatePreferencesCookie } from "@/lib/preferences";
import Links from "../links/links";
import ShareButton from "../share-button/share-button";
import CryptoComparator from "./crypto-comparator";
import QuotesView, {
  type QuoteVariationDisplay,
  type QuoteViewItem,
} from "./quotes-view";

const INITIAL_RATES: TodayRates = {
  oficial: { value_sell: 0, value_buy: 0 },
  blue: { value_sell: 0, value_buy: 0 },
  crypto: { value_sell: 0, value_buy: 0 },
  mep: null,
  ccl: null,
  tarjeta: null,
  cryptoExchanges: createUnavailableCryptoExchanges(),
  exchange: "binance",
  cryptoAvailable: true,
  lastUpdate: null,
  sourceTimestamps: {
    bluelytics: null,
    criptoya: null,
    dolarApi: null,
  },
};

const EMPTY_SPARKLINE: readonly SparklinePoint[] = [];

function formatTooltipUpdate(
  sourceLabel: string,
  timestamp: string | null | undefined
): string | null {
  const full = formatLastUpdateArt(timestamp ?? null);
  return full ? `${sourceLabel}: ${full} (ART)` : null;
}

function formatVariationDisplay(
  variation: DailyVariation | null | undefined
): QuoteVariationDisplay | null {
  if (!variation) {
    return null;
  }

  const sign =
    variation.direction === "up"
      ? "+"
      : variation.direction === "down"
        ? "-"
        : "";
  const isRoundedPercentZero =
    Math.round(Math.abs(variation.deltaPercent) * 10) === 0;
  const percentText = `${isRoundedPercentZero ? "" : sign}${formatPercentAr(Math.abs(variation.deltaPercent))}`;
  const absArs = Math.abs(variation.deltaArs);
  const arsText =
    absArs === 0
      ? "$0"
      : Number.isInteger(absArs)
        ? `${sign}$${formatIntegerAr(absArs)}`
        : `${sign}$${formatDecimalAr(absArs)}`;

  return {
    compactLabel: percentText,
    fullLabel: `${percentText} (${arsText})`,
    title: `Variación diaria vs. cierre anterior ($\u00A0${formatDecimalAr(variation.previousClose)} el ${formatShortIsoDate(variation.previousDate)})`,
    direction: variation.direction,
  };
}

function formatConvertedCell(
  unitPrice: number | null | undefined,
  amount: number | null,
  direction: ConversionDirection,
  isLoading: boolean,
  isAvailable: boolean
): string {
  if (isLoading) {
    return "…";
  }
  if (!isAvailable) {
    return "N/D";
  }
  if (unitPrice === null || unitPrice === undefined || unitPrice <= 0) {
    return "—";
  }
  if (amount === null) {
    return "—";
  }
  const converted = convertAmount(amount, unitPrice, direction);
  if (converted === null) {
    return "—";
  }
  const prefix = direction === "ars-to-usd" ? "US$" : "$";
  return `${prefix}\u00A0${formatDecimalAr(converted)}`;
}

interface TodayProps {
  initialData?: TodayRates;
  initialExchange?: CryptoExchangeId;
  initialDirection?: ConversionDirection;
}

export default function Today({
  initialData,
  initialExchange = "binance",
  initialDirection = "usd-to-ars",
}: TodayProps) {
  const [rates, setRates] = useState<TodayRates>(initialData ?? INITIAL_RATES);
  const [exchange, setExchange] = useState<CryptoExchangeId>(
    initialData?.exchange ?? initialExchange
  );
  const [direction, setDirection] =
    useState<ConversionDirection>(initialDirection);
  const [amountInput, setAmountInput] = useState(
    initialDirection === "ars-to-usd" ? "1000" : "1"
  );
  const [loading, setLoading] = useState(!initialData);
  const [hasLoaded, setHasLoaded] = useState(Boolean(initialData));
  const [shouldFetch, setShouldFetch] = useState(!initialData);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const amount = parseUsdAmountInput(amountInput);

  const applyExchangeSelection = useCallback(
    (nextExchange: CryptoExchangeId) => {
      if (nextExchange !== exchange) {
        track("exchange_change", {
          exchange: nextExchange,
          source: "comparator",
        });
      }
      setExchange(nextExchange);
      updatePreferencesCookie({ exchange: nextExchange });

      const hasCachedEntry =
        hasLoaded &&
        rates.cryptoExchanges.some((item) => item.exchange === nextExchange);
      if (!hasCachedEntry) {
        setShouldFetch(true);
        return;
      }

      setRates((prev) => {
        const { crypto, cryptoAvailable, cryptoUpdatedAt } = selectCryptoQuote(
          prev.cryptoExchanges,
          nextExchange
        );
        return {
          ...prev,
          exchange: nextExchange,
          crypto,
          cryptoAvailable,
          sourceTimestamps: prev.sourceTimestamps
            ? {
                ...prev.sourceTimestamps,
                criptoya: cryptoUpdatedAt,
              }
            : undefined,
        };
      });
    },
    [exchange, hasLoaded, rates.cryptoExchanges]
  );

  const handleDirectionChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextDirection: ConversionDirection | null
  ) => {
    if (!nextDirection || nextDirection === direction) {
      return;
    }
    track("calculator_direction_change", { direction: nextDirection });
    setDirection(nextDirection);
    updatePreferencesCookie({ dir: nextDirection });
    if (nextDirection === "ars-to-usd" && amountInput === "1") {
      setAmountInput("1000");
    } else if (nextDirection === "usd-to-ars" && amountInput === "1000") {
      setAmountInput("1");
    }
  };

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    if (isValidUsdAmountInput(next)) {
      setAmountInput(next);
    }
  };

  const handleResetAmount = () => {
    setAmountInput(direction === "ars-to-usd" ? "1000" : "1");
  };

  const handleRetry = () => {
    setShouldFetch(true);
    setRetryCount((count) => count + 1);
  };

  useEffect(() => {
    if (!shouldFetch) {
      return;
    }

    const controller = new AbortController();

    const getTodayValue = async () => {
      setLoading(true);
      setError("");

      try {
        const res = await fetch(
          `/api/today?exchange=${encodeURIComponent(exchange)}`,
          { signal: controller.signal }
        );

        if (!res.ok) {
          throw new Error("Error al consultar la API");
        }

        const data = (await res.json()) as TodayRates;
        setRates({
          oficial: data.oficial,
          blue: data.blue,
          crypto: data.crypto,
          mep: data.mep ?? null,
          ccl: data.ccl ?? null,
          tarjeta: data.tarjeta ?? null,
          cryptoExchanges:
            data.cryptoExchanges ?? createUnavailableCryptoExchanges(),
          exchange: resolveExchange(data.exchange ?? exchange),
          cryptoAvailable: data.cryptoAvailable ?? true,
          lastUpdate: data.lastUpdate ?? null,
          sourceTimestamps: data.sourceTimestamps,
          insights: data.insights,
        });
        setHasLoaded(true);
        setShouldFetch(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError("No se pudieron cargar las cotizaciones de hoy.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    getTodayValue();

    return () => controller.abort();
  }, [exchange, retryCount, shouldFetch]);

  const isBaseLoading = loading && !hasLoaded;

  const quoteMeta = useMemo(() => {
    const baseAvailable = hasLoaded;
    const cryptoAvailable = hasLoaded && rates.cryptoAvailable;
    const mepAvailable = hasLoaded && rates.mep !== null;
    const cclAvailable = hasLoaded && rates.ccl !== null;
    const tarjetaAvailable = hasLoaded && rates.tarjeta !== null;

    const activeExchangeLabel = getExchangeLabel(exchange);
    const bluelyticsTimestamp =
      rates.sourceTimestamps?.bluelytics ?? rates.lastUpdate;
    const selectedExchangeEntry = rates.cryptoExchanges.find(
      (item) => item.exchange === exchange
    );
    const cryptoTimestamp = selectedExchangeEntry
      ? selectedExchangeEntry.available
        ? (selectedExchangeEntry.updatedAt ?? null)
        : (rates.sourceTimestamps?.criptoya ?? null)
      : (rates.sourceTimestamps?.criptoya ?? null);
    const dolarApiTimestamp =
      rates.sourceTimestamps?.dolarApi ??
      pickLatestTimestamp([
        rates.mep?.updatedAt,
        rates.ccl?.updatedAt,
        rates.tarjeta?.updatedAt,
      ]);

    const bluelyticsShort = formatShortUpdateArt(bluelyticsTimestamp);
    const cryptoShort = formatShortUpdateArt(cryptoTimestamp);
    const dolarApiShort = formatShortUpdateArt(dolarApiTimestamp);
    const mepShort = formatShortUpdateArt(
      rates.mep?.updatedAt ?? dolarApiTimestamp
    );
    const cclShort = formatShortUpdateArt(
      rates.ccl?.updatedAt ?? dolarApiTimestamp
    );
    const tarjetaShort = formatShortUpdateArt(
      rates.tarjeta?.updatedAt ?? dolarApiTimestamp
    );

    const oficialInsight = baseAvailable ? rates.insights?.oficial : undefined;
    const blueInsight = baseAvailable ? rates.insights?.blue : undefined;
    const cryptoInsight = rates.insights?.crypto;
    const mepInsight = mepAvailable ? rates.insights?.mep : undefined;

    const cryptoPreviousClose =
      cryptoInsight?.previousClose ??
      (cryptoInsight?.variation
        ? {
            date: cryptoInsight.variation.previousDate,
            value: cryptoInsight.variation.previousClose,
          }
        : null);

    const liveCryptoVariation =
      cryptoAvailable && cryptoPreviousClose
        ? calculateDailyVariation(
            rates.crypto.value_sell,
            cryptoPreviousClose.value,
            cryptoPreviousClose.date
          )
        : null;

    let liveCryptoSparkline: readonly SparklinePoint[] = EMPTY_SPARKLINE;
    if (cryptoAvailable && cryptoInsight) {
      const basePoints = cryptoInsight.sparkline7d;
      const liveSell = rates.crypto.value_sell;
      if (
        !Number.isFinite(liveSell) ||
        liveSell <= 0 ||
        basePoints.length === 0
      ) {
        liveCryptoSparkline = basePoints;
      } else {
        const lastPoint = basePoints[basePoints.length - 1];
        const prevDate = cryptoPreviousClose?.date ?? null;
        if (lastPoint && (!prevDate || lastPoint.date > prevDate)) {
          liveCryptoSparkline = [
            ...basePoints.slice(0, -1),
            { ...lastPoint, value: liveSell },
          ];
        } else {
          liveCryptoSparkline = [
            ...basePoints,
            { date: "live", value: liveSell },
          ].slice(-7);
        }
      }
    }

    const brecha = hasLoaded
      ? calculateBrechaPercent(rates.oficial.value_sell, rates.blue.value_sell)
      : null;

    const freshnessParts: Array<{
      id: string;
      text: string;
      title: string | null;
    }> = [];
    if (bluelyticsShort) {
      freshnessParts.push({
        id: "bluelytics",
        text: `Oficial/Blue (hábil): ${bluelyticsShort}`,
        title: formatTooltipUpdate("Bluelytics", bluelyticsTimestamp),
      });
    }
    if (cryptoShort) {
      freshnessParts.push({
        id: "criptoya",
        text: `Cripto (24/7): ${cryptoShort}`,
        title: formatTooltipUpdate("CriptoYa", cryptoTimestamp),
      });
    }
    if (dolarApiShort) {
      freshnessParts.push({
        id: "dolarapi",
        text: `MEP/CCL: ${dolarApiShort}`,
        title: formatTooltipUpdate("DolarApi", dolarApiTimestamp),
      });
    }

    const bluelyticsTooltip = baseAvailable
      ? formatTooltipUpdate("Bluelytics (cierre hábil)", bluelyticsTimestamp)
      : null;

    return {
      brecha,
      freshnessParts,
      specs: [
        {
          id: "oficial",
          label: "Oficial",
          color: QUOTE_COLORS.oficial,
          subtitle: null,
          sellValue: rates.oficial.value_sell,
          buyValue: rates.oficial.value_buy,
          isAvailable: baseAvailable,
          updatedAtLabel: baseAvailable ? bluelyticsShort : null,
          updatedAtTitle: bluelyticsTooltip,
          freshnessBadge: null,
          variation: formatVariationDisplay(oficialInsight?.variation),
          sparkline7d: oficialInsight?.sparkline7d ?? EMPTY_SPARKLINE,
        },
        {
          id: "blue",
          label: "Blue",
          color: QUOTE_COLORS.blue,
          subtitle: null,
          sellValue: rates.blue.value_sell,
          buyValue: rates.blue.value_buy,
          isAvailable: baseAvailable,
          updatedAtLabel: baseAvailable ? bluelyticsShort : null,
          updatedAtTitle: bluelyticsTooltip,
          freshnessBadge: null,
          variation: formatVariationDisplay(blueInsight?.variation),
          sparkline7d: blueInsight?.sparkline7d ?? EMPTY_SPARKLINE,
        },
        {
          id: "crypto",
          label: "Cripto",
          color: QUOTE_COLORS.crypto,
          subtitle: activeExchangeLabel,
          sellValue: rates.crypto.value_sell,
          buyValue: rates.crypto.value_buy,
          isAvailable: cryptoAvailable,
          updatedAtLabel: cryptoAvailable ? cryptoShort : null,
          updatedAtTitle: cryptoAvailable
            ? formatTooltipUpdate("CriptoYa (24/7)", cryptoTimestamp)
            : null,
          freshnessBadge: cryptoAvailable && cryptoShort ? "24/7" : null,
          variation: formatVariationDisplay(liveCryptoVariation),
          sparkline7d: liveCryptoSparkline,
        },
        {
          id: "mep",
          label: "MEP",
          color: QUOTE_COLORS.mep,
          subtitle: null,
          sellValue: rates.mep?.value_sell,
          buyValue: rates.mep?.value_buy,
          isAvailable: mepAvailable,
          updatedAtLabel: mepAvailable ? mepShort : null,
          updatedAtTitle: mepAvailable
            ? formatTooltipUpdate(
                "DolarApi",
                rates.mep?.updatedAt ?? dolarApiTimestamp
              )
            : null,
          freshnessBadge: null,
          variation: formatVariationDisplay(mepInsight?.variation),
          sparkline7d: mepInsight?.sparkline7d ?? EMPTY_SPARKLINE,
        },
        {
          id: "ccl",
          label: "CCL",
          color: QUOTE_COLORS.ccl,
          subtitle: null,
          sellValue: rates.ccl?.value_sell,
          buyValue: rates.ccl?.value_buy,
          isAvailable: cclAvailable,
          updatedAtLabel: cclAvailable ? cclShort : null,
          updatedAtTitle: cclAvailable
            ? formatTooltipUpdate(
                "DolarApi",
                rates.ccl?.updatedAt ?? dolarApiTimestamp
              )
            : null,
          freshnessBadge: null,
          variation: null,
          sparkline7d: EMPTY_SPARKLINE,
        },
        {
          id: "tarjeta",
          label: "Tarjeta",
          color: QUOTE_COLORS.tarjeta,
          subtitle: null,
          sellValue: rates.tarjeta?.value_sell,
          buyValue: rates.tarjeta?.value_buy,
          isAvailable: tarjetaAvailable,
          updatedAtLabel: tarjetaAvailable ? tarjetaShort : null,
          updatedAtTitle: tarjetaAvailable
            ? formatTooltipUpdate(
                "DolarApi",
                rates.tarjeta?.updatedAt ?? dolarApiTimestamp
              )
            : null,
          freshnessBadge: null,
          variation: null,
          sparkline7d: EMPTY_SPARKLINE,
        },
      ],
    };
  }, [exchange, hasLoaded, rates]);

  const quoteItems: QuoteViewItem[] = useMemo(
    () =>
      quoteMeta.specs.map((spec) => {
        const cellLoading = spec.id === "crypto" ? loading : isBaseLoading;
        return {
          id: spec.id,
          label: spec.label,
          color: spec.color,
          subtitle: spec.subtitle,
          sell: formatConvertedCell(
            spec.sellValue,
            amount,
            direction,
            cellLoading,
            spec.isAvailable
          ),
          buy: formatConvertedCell(
            spec.buyValue,
            amount,
            direction,
            cellLoading,
            spec.isAvailable
          ),
          updatedAtLabel: spec.updatedAtLabel,
          updatedAtTitle: spec.updatedAtTitle,
          freshnessBadge: spec.freshnessBadge,
          variation: spec.variation,
          sparkline7d: spec.sparkline7d,
        };
      }),
    [amount, direction, isBaseLoading, loading, quoteMeta.specs]
  );

  const { brecha, freshnessParts } = quoteMeta;

  const sortedCryptoExchanges = useMemo(
    () => sortCryptoExchangesBySpread(rates.cryptoExchanges),
    [rates.cryptoExchanges]
  );

  const exchangeHighlights = useMemo(
    () => findBestCryptoExchanges(sortedCryptoExchanges),
    [sortedCryptoExchanges]
  );

  const isArsToUsd = direction === "ars-to-usd";
  const quotesRegionLabel = isArsToUsd
    ? "Conversión de pesos argentinos a dólares"
    : "Cotizaciones de hoy en pesos argentinos";

  return (
    <Box
      component="section"
      sx={{
        maxWidth: DASHBOARD_MAX_WIDTH,
        mx: "auto",
        px: { xs: 2, sm: 3 },
        pt: { xs: 2, md: 3 },
        pb: 2.5,
      }}
    >
      <Box
        component="header"
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: "center",
          justifyContent: "space-between",
          gap: { xs: 1.25, md: 2 },
          mb: 2.5,
          textAlign: { xs: "center", md: "left" },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            component="h1"
            sx={{
              fontSize: { xs: "1.6rem", md: "1.75rem" },
              fontWeight: 700,
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
              textWrap: "balance",
            }}
          >
            Cotización del dólar
          </Typography>

          {brecha !== null || freshnessParts.length > 0 ? (
            <Box
              sx={{
                mt: 0.75,
                display: "flex",
                flexWrap: "wrap",
                justifyContent: { xs: "center", md: "flex-start" },
                alignItems: "center",
                rowGap: 0.4,
                columnGap: { xs: 0.75, md: 1.1 },
                color: "text.secondary",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {brecha !== null ? (
                <Typography variant="body2" sx={{ fontSize: "0.84rem" }}>
                  Brecha Blue/Oficial:{" "}
                  <Box
                    component="strong"
                    sx={{ color: "#ffffff", fontWeight: 600 }}
                  >
                    {formatPercentAr(brecha)}
                  </Box>
                </Typography>
              ) : null}
              {freshnessParts.map((part, index) => (
                <Box
                  key={part.id}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: { xs: 0.75, md: 1.1 },
                  }}
                >
                  {brecha !== null || index > 0 ? (
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        display: { xs: "none", sm: "inline" },
                        color: "rgba(255, 255, 255, 0.3)",
                      }}
                    >
                      •
                    </Box>
                  ) : null}
                  <Typography
                    variant="body2"
                    title={part.title ?? undefined}
                    sx={{ fontSize: "0.82rem" }}
                  >
                    {part.text}
                    {index === freshnessParts.length - 1 ? " (ART)" : ""}
                  </Typography>
                </Box>
              ))}
            </Box>
          ) : null}
        </Box>

        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            flexShrink: 0,
          }}
        >
          <ShareButton exchange={exchange} />
          <Links />
        </Box>
      </Box>

      <Box
        sx={{
          backgroundColor: SURFACE_COLORS.cardBg,
          border: `1px solid ${SURFACE_COLORS.border}`,
          borderRadius: 3,
          px: { xs: 2, md: 2.5 },
          py: { xs: 1.75, md: 1.5 },
          mb: 2.5,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: "center",
          justifyContent: "space-between",
          gap: { xs: 1.5, md: 2 },
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: "center",
            gap: { xs: 1, sm: 2 },
          }}
        >
          <Typography
            variant="subtitle2"
            component="h2"
            sx={{
              fontWeight: 600,
              color: "#ffffff",
              whiteSpace: "nowrap",
            }}
          >
            {isArsToUsd ? "Conversor a dólares" : "Conversor a pesos"}
          </Typography>

          <ToggleButtonGroup
            value={direction}
            exclusive
            onChange={handleDirectionChange}
            size="small"
            aria-label="Dirección de conversión"
          >
            <ToggleButton value="usd-to-ars">USD → ARS</ToggleButton>
            <ToggleButton value="ars-to-usd">ARS → USD</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: { xs: "center", md: "flex-end" },
            flexWrap: "wrap",
            gap: 1.25,
            width: { xs: "100%", md: "auto" },
          }}
        >
          <TextField
            id="conversion-amount"
            name="conversionAmount"
            label={isArsToUsd ? "ARS" : "USD"}
            type="text"
            size="small"
            autoComplete="off"
            value={amountInput}
            onChange={handleAmountChange}
            inputProps={{ inputMode: "decimal" }}
            InputLabelProps={{ shrink: true }}
            sx={{
              width: { xs: 140, sm: 160 },
              "& input": {
                fontVariantNumeric: "tabular-nums",
              },
            }}
          />
          <Button
            variant="contained"
            onClick={handleResetAmount}
            sx={{ whiteSpace: "nowrap", height: 40 }}
          >
            {isArsToUsd ? "Restablecer 1000 ARS" : "Restablecer 1 USD"}
          </Button>
        </Box>
      </Box>

      <QuotesView quoteItems={quoteItems} regionLabel={quotesRegionLabel} />

      {error ? (
        <Box
          role="status"
          aria-live="polite"
          sx={{
            mt: 2,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.5,
          }}
        >
          <Typography variant="body2" color="error">
            {error}
          </Typography>
          <Button variant="outlined" size="small" onClick={handleRetry}>
            Reintentar
          </Button>
        </Box>
      ) : null}

      <CryptoComparator
        exchanges={sortedCryptoExchanges}
        highlights={exchangeHighlights}
        selectedExchange={exchange}
        isLoading={isBaseLoading}
        hasLoaded={hasLoaded}
        onSelectExchange={applyExchangeSelection}
      />
    </Box>
  );
}
