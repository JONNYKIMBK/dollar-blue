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
import { useEffect, useMemo, useState } from "react";
import {
  type ConversionDirection,
  type CryptoExchangeId,
  type TodayRates,
  calculateBrechaPercent,
  convertAmount,
  createUnavailableCryptoExchanges,
  findBestCryptoExchanges,
  formatLastUpdateArt,
  formatShortUpdateArt,
  getExchangeLabel,
  isValidUsdAmountInput,
  parseUsdAmountInput,
  pickLatestTimestamp,
  resolveExchange,
  sortCryptoExchangesBySpread,
} from "@/lib/currency";
import { DASHBOARD_MAX_WIDTH, SURFACE_COLORS } from "@/lib/layout";
import { updateQueryParams } from "@/lib/url-state";
import Links from "../links/links";
import CryptoComparator from "./crypto-comparator";
import QuotesView, { type QuoteViewItem } from "./quotes-view";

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
  return `${prefix}\u00A0${amountFormatter.format(converted)}`;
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

  const applyExchangeSelection = (nextExchange: CryptoExchangeId) => {
    if (nextExchange !== exchange) {
      track("exchange_change", {
        exchange: nextExchange,
        source: "comparator",
      });
    }
    setExchange(nextExchange);
    updateQueryParams({
      exchange: nextExchange === "binance" ? null : nextExchange,
    });

    const cachedEntry = rates.cryptoExchanges.find(
      (item) => item.exchange === nextExchange
    );
    if (hasLoaded && cachedEntry) {
      setRates((prev) => {
        const nextCryptoUpdatedAt = cachedEntry.available
          ? (cachedEntry.updatedAt ?? null)
          : pickLatestTimestamp(
              prev.cryptoExchanges
                .filter((item) => item.available)
                .map((item) => item.updatedAt)
            );

        return {
          ...prev,
          exchange: nextExchange,
          crypto: cachedEntry.available
            ? {
                value_sell: cachedEntry.value_sell,
                value_buy: cachedEntry.value_buy,
              }
            : { value_sell: 0, value_buy: 0 },
          cryptoAvailable: cachedEntry.available,
          sourceTimestamps: prev.sourceTimestamps
            ? {
                ...prev.sourceTimestamps,
                criptoya: nextCryptoUpdatedAt,
              }
            : undefined,
        };
      });
      return;
    }

    setShouldFetch(true);
  };

  const handleDirectionChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextDirection: ConversionDirection | null
  ) => {
    if (!nextDirection || nextDirection === direction) {
      return;
    }
    track("calculator_direction_change", { direction: nextDirection });
    setDirection(nextDirection);
    updateQueryParams({
      dir: nextDirection === "usd-to-ars" ? null : nextDirection,
    });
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
  const mepShort = formatShortUpdateArt(rates.mep?.updatedAt ?? dolarApiTimestamp);
  const cclShort = formatShortUpdateArt(rates.ccl?.updatedAt ?? dolarApiTimestamp);
  const tarjetaShort = formatShortUpdateArt(
    rates.tarjeta?.updatedAt ?? dolarApiTimestamp
  );

  const formatTooltipUpdate = (
    sourceLabel: string,
    timestamp: string | null | undefined
  ): string | null => {
    const full = formatLastUpdateArt(timestamp ?? null);
    return full ? `${sourceLabel}: ${full} (ART)` : null;
  };

  const quoteItems: QuoteViewItem[] = [
    {
      id: "oficial",
      label: "Oficial",
      color: QUOTE_COLORS.oficial,
      subtitle: null,
      sell: formatConvertedCell(
        rates.oficial.value_sell,
        amount,
        direction,
        isBaseLoading,
        baseAvailable
      ),
      buy: formatConvertedCell(
        rates.oficial.value_buy,
        amount,
        direction,
        isBaseLoading,
        baseAvailable
      ),
      updatedAtLabel: baseAvailable ? bluelyticsShort : null,
      updatedAtTitle: baseAvailable
        ? formatTooltipUpdate("Bluelytics (cierre hábil)", bluelyticsTimestamp)
        : null,
      freshnessBadge: null,
    },
    {
      id: "blue",
      label: "Blue",
      color: QUOTE_COLORS.blue,
      subtitle: null,
      sell: formatConvertedCell(
        rates.blue.value_sell,
        amount,
        direction,
        isBaseLoading,
        baseAvailable
      ),
      buy: formatConvertedCell(
        rates.blue.value_buy,
        amount,
        direction,
        isBaseLoading,
        baseAvailable
      ),
      updatedAtLabel: baseAvailable ? bluelyticsShort : null,
      updatedAtTitle: baseAvailable
        ? formatTooltipUpdate("Bluelytics (cierre hábil)", bluelyticsTimestamp)
        : null,
      freshnessBadge: null,
    },
    {
      id: "crypto",
      label: "Cripto",
      color: QUOTE_COLORS.crypto,
      subtitle: activeExchangeLabel,
      sell: formatConvertedCell(
        rates.crypto.value_sell,
        amount,
        direction,
        loading,
        cryptoAvailable
      ),
      buy: formatConvertedCell(
        rates.crypto.value_buy,
        amount,
        direction,
        loading,
        cryptoAvailable
      ),
      updatedAtLabel: cryptoAvailable ? cryptoShort : null,
      updatedAtTitle: cryptoAvailable
        ? formatTooltipUpdate("CriptoYa (24/7)", cryptoTimestamp)
        : null,
      freshnessBadge: cryptoAvailable && cryptoShort ? "24/7" : null,
    },
    {
      id: "mep",
      label: "MEP",
      color: QUOTE_COLORS.mep,
      subtitle: null,
      sell: formatConvertedCell(
        rates.mep?.value_sell,
        amount,
        direction,
        isBaseLoading,
        mepAvailable
      ),
      buy: formatConvertedCell(
        rates.mep?.value_buy,
        amount,
        direction,
        isBaseLoading,
        mepAvailable
      ),
      updatedAtLabel: mepAvailable ? mepShort : null,
      updatedAtTitle: mepAvailable
        ? formatTooltipUpdate("DolarApi", rates.mep?.updatedAt ?? dolarApiTimestamp)
        : null,
      freshnessBadge: null,
    },
    {
      id: "ccl",
      label: "CCL",
      color: QUOTE_COLORS.ccl,
      subtitle: null,
      sell: formatConvertedCell(
        rates.ccl?.value_sell,
        amount,
        direction,
        isBaseLoading,
        cclAvailable
      ),
      buy: formatConvertedCell(
        rates.ccl?.value_buy,
        amount,
        direction,
        isBaseLoading,
        cclAvailable
      ),
      updatedAtLabel: cclAvailable ? cclShort : null,
      updatedAtTitle: cclAvailable
        ? formatTooltipUpdate("DolarApi", rates.ccl?.updatedAt ?? dolarApiTimestamp)
        : null,
      freshnessBadge: null,
    },
    {
      id: "tarjeta",
      label: "Tarjeta",
      color: QUOTE_COLORS.tarjeta,
      subtitle: null,
      sell: formatConvertedCell(
        rates.tarjeta?.value_sell,
        amount,
        direction,
        isBaseLoading,
        tarjetaAvailable
      ),
      buy: formatConvertedCell(
        rates.tarjeta?.value_buy,
        amount,
        direction,
        isBaseLoading,
        tarjetaAvailable
      ),
      updatedAtLabel: tarjetaAvailable ? tarjetaShort : null,
      updatedAtTitle: tarjetaAvailable
        ? formatTooltipUpdate(
            "DolarApi",
            rates.tarjeta?.updatedAt ?? dolarApiTimestamp
          )
        : null,
      freshnessBadge: null,
    },
  ];

  const brecha = hasLoaded
    ? calculateBrechaPercent(rates.oficial.value_sell, rates.blue.value_sell)
    : null;
  const freshnessParts: Array<{ id: string; text: string; title: string | null }> =
    [];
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
                    {percentFormatter.format(brecha)}%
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

        <Links />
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
