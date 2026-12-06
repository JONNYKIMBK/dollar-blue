"use client";

import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  SelectChangeEvent,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CRYPTO_EXCHANGES,
  type ConversionDirection,
  type CryptoExchangeId,
  type TodayRates,
  calculateBrechaPercent,
  convertAmount,
  createUnavailableCryptoExchanges,
  findBestCryptoExchanges,
  formatLastUpdateArt,
  getExchangeLabel,
  isValidUsdAmountInput,
  parseUsdAmountInput,
  resolveExchange,
} from "@/lib/currency";
import { updateQueryParams } from "@/lib/url-state";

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
};

const QUOTE_COLORS = {
  oficial: "#4ade80",
  blue: "#6ea8fe",
  mep: "#c084fc",
  ccl: "#fb923c",
  tarjeta: "#f472b6",
  crypto: "#facc15",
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

function formatUnitArs(
  value: number,
  isLoading: boolean,
  isAvailable: boolean
): string {
  if (isLoading) {
    return "…";
  }
  if (!isAvailable || value <= 0) {
    return "N/D";
  }
  return `$\u00A0${amountFormatter.format(value)}`;
}

function buildCopySummary(params: {
  rates: TodayRates;
  exchange: CryptoExchangeId;
  amount: number | null;
  direction: ConversionDirection;
  hasLoaded: boolean;
}): string {
  const { rates, exchange, amount, direction, hasLoaded } = params;
  const effectiveAmount = amount ?? (direction === "ars-to-usd" ? 1000 : 1);
  const inputLabel =
    direction === "ars-to-usd"
      ? `$\u00A0${amountFormatter.format(effectiveAmount)} ARS -> USD`
      : `US$\u00A0${amountFormatter.format(effectiveAmount)} USD -> ARS`;

  const formatPair = (
    name: string,
    sell: number | null | undefined,
    buy: number | null | undefined,
    available: boolean
  ) => {
    const sellText = formatConvertedCell(
      sell,
      effectiveAmount,
      direction,
      false,
      hasLoaded && available
    );
    const buyText = formatConvertedCell(
      buy,
      effectiveAmount,
      direction,
      false,
      hasLoaded && available
    );
    return `${name}: Venta ${sellText} | Compra ${buyText}`;
  };

  const lines = [
    `Cotización del dólar (${inputLabel})`,
    formatPair(
      "Oficial",
      rates.oficial.value_sell,
      rates.oficial.value_buy,
      true
    ),
    formatPair("Blue", rates.blue.value_sell, rates.blue.value_buy, true),
    formatPair(
      "MEP",
      rates.mep?.value_sell,
      rates.mep?.value_buy,
      rates.mep !== null
    ),
    formatPair(
      "CCL",
      rates.ccl?.value_sell,
      rates.ccl?.value_buy,
      rates.ccl !== null
    ),
    formatPair(
      "Tarjeta",
      rates.tarjeta?.value_sell,
      rates.tarjeta?.value_buy,
      rates.tarjeta !== null
    ),
    formatPair(
      `Cripto (${getExchangeLabel(exchange)})`,
      rates.crypto.value_sell,
      rates.crypto.value_buy,
      rates.cryptoAvailable
    ),
  ];

  return lines.join("\n");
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
  const [copyStatus, setCopyStatus] = useState<"" | "copied" | "error">("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const amount = parseUsdAmountInput(amountInput);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const applyExchangeSelection = (nextExchange: CryptoExchangeId) => {
    setExchange(nextExchange);
    updateQueryParams({
      exchange: nextExchange === "binance" ? null : nextExchange,
    });

    const cachedEntry = rates.cryptoExchanges.find(
      (item) => item.exchange === nextExchange
    );
    if (hasLoaded && cachedEntry) {
      setRates((prev) => ({
        ...prev,
        exchange: nextExchange,
        crypto: cachedEntry.available
          ? {
              value_sell: cachedEntry.value_sell,
              value_buy: cachedEntry.value_buy,
            }
          : { value_sell: 0, value_buy: 0 },
        cryptoAvailable: cachedEntry.available,
      }));
      return;
    }

    setShouldFetch(true);
  };

  const handleExchangeChange = (event: SelectChangeEvent) => {
    const next = resolveExchange(event.target.value);
    applyExchangeSelection(next);
  };

  const handleDirectionChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextDirection: ConversionDirection | null
  ) => {
    if (!nextDirection || nextDirection === direction) {
      return;
    }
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

  const handleCopyQuotes = async () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      const summary = buildCopySummary({
        rates,
        exchange,
        amount,
        direction,
        hasLoaded,
      });
      await navigator.clipboard.writeText(summary);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }

    copyTimerRef.current = setTimeout(() => {
      setCopyStatus("");
    }, 2500);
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

  const brecha = hasLoaded
    ? calculateBrechaPercent(rates.oficial.value_sell, rates.blue.value_sell)
    : null;
  const formattedLastUpdate = formatLastUpdateArt(rates.lastUpdate);

  const exchangeHighlights = useMemo(
    () => findBestCryptoExchanges(rates.cryptoExchanges),
    [rates.cryptoExchanges]
  );

  const isArsToUsd = direction === "ars-to-usd";

  return (
    <Box component="section" sx={{ px: 2, mb: 4 }}>
      <Typography
        variant="h4"
        component="h1"
        sx={{
          textAlign: "center",
          fontWeight: 600,
          mb: 2.5,
          textWrap: "balance",
        }}
      >
        Cotización del dólar
      </Typography>

      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          flexDirection: { xs: "column", lg: "row" },
          alignItems: { xs: "center", lg: "flex-start" },
          gap: { xs: 3, lg: 5 },
          maxWidth: 1120,
          mx: "auto",
        }}
      >
        <Box sx={{ width: { xs: "100%", sm: "auto" }, maxWidth: 360 }}>
          <Typography
            variant="subtitle1"
            component="h2"
            sx={{
              textAlign: { xs: "center", lg: "left" },
              fontWeight: 500,
              mb: 1.5,
            }}
          >
            {isArsToUsd ? "Conversor a dólares" : "Conversor a pesos"}
          </Typography>

          <Box
            sx={{
              display: "flex",
              justifyContent: { xs: "center", lg: "flex-start" },
              mb: 1.5,
            }}
          >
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
              justifyContent: { xs: "center", lg: "flex-start" },
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <TextField
              id="conversion-amount"
              name="conversionAmount"
              label={isArsToUsd ? "ARS" : "USD"}
              type="text"
              autoComplete="off"
              value={amountInput}
              onChange={handleAmountChange}
              inputProps={{ inputMode: "decimal" }}
              InputLabelProps={{ shrink: true }}
              sx={{
                width: 132,
                "& input": {
                  fontVariantNumeric: "tabular-nums",
                },
              }}
            />
            <Button
              variant="contained"
              onClick={handleResetAmount}
              sx={{ whiteSpace: "nowrap" }}
            >
              {isArsToUsd ? "Restablecer 1000 ARS" : "Restablecer 1 USD"}
            </Button>
          </Box>

          <Box
            sx={{
              mt: 1.5,
              display: "flex",
              flexDirection: "column",
              alignItems: { xs: "center", lg: "flex-start" },
              gap: 0.75,
            }}
          >
            <Button
              variant="outlined"
              size="small"
              onClick={handleCopyQuotes}
              disabled={!hasLoaded}
              sx={{ whiteSpace: "nowrap" }}
            >
              {copyStatus === "copied"
                ? "Cotizaciones copiadas"
                : "Copiar cotizaciones"}
            </Button>
            <Typography
              variant="caption"
              role="status"
              aria-live="polite"
              sx={{
                minHeight: 20,
                color:
                  copyStatus === "error"
                    ? "error.main"
                    : copyStatus === "copied"
                      ? QUOTE_COLORS.oficial
                      : "text.secondary",
              }}
            >
              {copyStatus === "copied"
                ? "Cotizaciones copiadas al portapapeles."
                : copyStatus === "error"
                  ? "No se pudo copiar al portapapeles."
                  : ""}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ width: "100%", maxWidth: 740, minWidth: 0 }}>
          <Box sx={{ overflowX: "auto", width: "100%" }}>
            <Box
              component="table"
              aria-label={
                isArsToUsd
                  ? "Conversión de pesos argentinos a dólares"
                  : "Cotizaciones de hoy en pesos argentinos"
              }
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontVariantNumeric: "tabular-nums",
                fontSize: { xs: "0.875rem", sm: "0.95rem" },
                "& th, & td": {
                  px: { xs: 1, sm: 1.5 },
                  py: 0.85,
                  textAlign: "right",
                  whiteSpace: "nowrap",
                },
                "& tbody th": {
                  textAlign: "left",
                  fontWeight: 500,
                },
                "& thead th": {
                  fontWeight: 600,
                  borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
                },
              }}
            >
              <thead>
                <tr>
                  <th scope="col" aria-label="Operación" />
                  <th scope="col" style={{ color: QUOTE_COLORS.oficial }}>
                    Oficial
                  </th>
                  <th scope="col" style={{ color: QUOTE_COLORS.blue }}>
                    Blue
                  </th>
                  <th scope="col" style={{ color: QUOTE_COLORS.mep }}>
                    MEP
                  </th>
                  <th scope="col" style={{ color: QUOTE_COLORS.ccl }}>
                    CCL
                  </th>
                  <th scope="col" style={{ color: QUOTE_COLORS.tarjeta }}>
                    Tarjeta
                  </th>
                  <th scope="col" style={{ color: QUOTE_COLORS.crypto }}>
                    Cripto
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Venta</th>
                  <td style={{ color: QUOTE_COLORS.oficial }}>
                    {formatConvertedCell(
                      rates.oficial.value_sell,
                      amount,
                      direction,
                      isBaseLoading,
                      baseAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.blue }}>
                    {formatConvertedCell(
                      rates.blue.value_sell,
                      amount,
                      direction,
                      isBaseLoading,
                      baseAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.mep }}>
                    {formatConvertedCell(
                      rates.mep?.value_sell,
                      amount,
                      direction,
                      isBaseLoading,
                      mepAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.ccl }}>
                    {formatConvertedCell(
                      rates.ccl?.value_sell,
                      amount,
                      direction,
                      isBaseLoading,
                      cclAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.tarjeta }}>
                    {formatConvertedCell(
                      rates.tarjeta?.value_sell,
                      amount,
                      direction,
                      isBaseLoading,
                      tarjetaAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.crypto }}>
                    {formatConvertedCell(
                      rates.crypto.value_sell,
                      amount,
                      direction,
                      loading,
                      cryptoAvailable
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Compra</th>
                  <td style={{ color: QUOTE_COLORS.oficial }}>
                    {formatConvertedCell(
                      rates.oficial.value_buy,
                      amount,
                      direction,
                      isBaseLoading,
                      baseAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.blue }}>
                    {formatConvertedCell(
                      rates.blue.value_buy,
                      amount,
                      direction,
                      isBaseLoading,
                      baseAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.mep }}>
                    {formatConvertedCell(
                      rates.mep?.value_buy,
                      amount,
                      direction,
                      isBaseLoading,
                      mepAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.ccl }}>
                    {formatConvertedCell(
                      rates.ccl?.value_buy,
                      amount,
                      direction,
                      isBaseLoading,
                      cclAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.tarjeta }}>
                    {formatConvertedCell(
                      rates.tarjeta?.value_buy,
                      amount,
                      direction,
                      isBaseLoading,
                      tarjetaAvailable
                    )}
                  </td>
                  <td style={{ color: QUOTE_COLORS.crypto }}>
                    {formatConvertedCell(
                      rates.crypto.value_buy,
                      amount,
                      direction,
                      loading,
                      cryptoAvailable
                    )}
                  </td>
                </tr>
              </tbody>
            </Box>
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              mt: 2,
              gap: 2,
            }}
          >
            <Typography component="span" variant="body1">
              Exchange cripto
            </Typography>
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel id="crypto-exchange-label">Exchange</InputLabel>
              <Select
                labelId="crypto-exchange-label"
                id="crypto-exchange-select"
                label="Exchange"
                value={exchange}
                onChange={handleExchangeChange}
              >
                {CRYPTO_EXCHANGES.map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box
            sx={{
              mt: 1.5,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              color: "text.secondary",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {brecha !== null ? (
              <Typography variant="body2">
                Brecha cambiaria (Blue vs. Oficial venta):{" "}
                <strong>{percentFormatter.format(brecha)}%</strong>
              </Typography>
            ) : null}
            {formattedLastUpdate ? (
              <Typography variant="body2">
                Última actualización: {formattedLastUpdate} (ART)
              </Typography>
            ) : null}
          </Box>

          {error ? (
            <Box
              role="status"
              aria-live="polite"
              sx={{
                mt: 1.5,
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
        </Box>
      </Box>

      <Box sx={{ mt: 3.5, maxWidth: 740, mx: "auto" }}>
        <Typography
          variant="subtitle1"
          component="h2"
          sx={{ fontWeight: 500, mb: 1 }}
        >
          Comparador de exchanges cripto (USDT/ARS)
        </Typography>
        <Box sx={{ overflowX: "auto", width: "100%" }}>
          <Box
            component="table"
            aria-label="Comparador de exchanges cripto USDT a ARS"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontVariantNumeric: "tabular-nums",
              fontSize: { xs: "0.875rem", sm: "0.95rem" },
              "& th, & td": {
                px: { xs: 1, sm: 1.5 },
                py: 0.85,
                textAlign: "right",
                whiteSpace: "nowrap",
                borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
              },
              "& th:first-of-type, & td:first-of-type": {
                textAlign: "left",
              },
              "& thead th": {
                fontWeight: 600,
                borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
              },
            }}
          >
            <thead>
              <tr>
                <th scope="col">Exchange</th>
                <th scope="col">Venta</th>
                <th scope="col">Compra</th>
                <th scope="col">Destacado</th>
              </tr>
            </thead>
            <tbody>
              {rates.cryptoExchanges.map((item) => {
                const isBestSell =
                  hasLoaded &&
                  exchangeHighlights.bestSellExchanges.includes(item.exchange);
                const isBestBuy =
                  hasLoaded &&
                  exchangeHighlights.bestBuyExchanges.includes(item.exchange);
                const isSelected = item.exchange === exchange;

                return (
                  <tr
                    key={item.exchange}
                    style={{
                      backgroundColor: isSelected
                        ? "rgba(110, 168, 254, 0.12)"
                        : "transparent",
                    }}
                  >
                    <th scope="row" style={{ fontWeight: isSelected ? 700 : 500 }}>
                      <Button
                        variant="text"
                        size="small"
                        onClick={() => applyExchangeSelection(item.exchange)}
                        aria-pressed={isSelected}
                        sx={{
                          px: 0.75,
                          py: 0.5,
                          ml: -0.75,
                          minWidth: 0,
                          minHeight: 32,
                          color: isSelected ? "#6ea8fe" : "#ffffff",
                          fontWeight: isSelected ? 700 : 500,
                          textTransform: "none",
                          justifyContent: "flex-start",
                        }}
                      >
                        <span translate="no">{item.label}</span>
                      </Button>
                    </th>
                    <td
                      style={{
                        color: isBestSell ? QUOTE_COLORS.oficial : "#ffffff",
                        fontWeight: isBestSell ? 700 : 400,
                      }}
                    >
                      {formatUnitArs(
                        item.value_sell,
                        isBaseLoading,
                        hasLoaded && item.available
                      )}
                    </td>
                    <td
                      style={{
                        color: isBestBuy ? QUOTE_COLORS.blue : "#ffffff",
                        fontWeight: isBestBuy ? 700 : 400,
                      }}
                    >
                      {formatUnitArs(
                        item.value_buy,
                        isBaseLoading,
                        hasLoaded && item.available
                      )}
                    </td>
                    <td>
                      <Box
                        sx={{
                          display: "inline-flex",
                          gap: 0.75,
                          justifyContent: "flex-end",
                        }}
                      >
                        {isBestSell ? (
                          <Box
                            component="span"
                            sx={{
                              px: 1,
                              py: 0.25,
                              borderRadius: 1,
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              backgroundColor: "#14532d",
                              color: "#dcfce7",
                            }}
                          >
                            Mejor venta
                          </Box>
                        ) : null}
                        {isBestBuy ? (
                          <Box
                            component="span"
                            sx={{
                              px: 1,
                              py: 0.25,
                              borderRadius: 1,
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              backgroundColor: "#1e3a8a",
                              color: "#dbeafe",
                            }}
                          >
                            Mejor compra
                          </Box>
                        ) : null}
                        {!isBestSell && !isBestBuy ? "—" : null}
                      </Box>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
