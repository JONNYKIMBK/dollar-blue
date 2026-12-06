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
import { track } from "@vercel/analytics";
import { useEffect, useMemo, useState } from "react";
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
  isValidUsdAmountInput,
  parseUsdAmountInput,
  resolveExchange,
  sortCryptoExchangesBySpread,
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
  crypto: "#facc15",
  mep: "#c084fc",
  ccl: "#fb923c",
  tarjeta: "#f472b6",
} as const;

const amountFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const comparatorAmountFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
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
  return `$\u00A0${comparatorAmountFormatter.format(value)}`;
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

  const applyExchangeSelection = (
    nextExchange: CryptoExchangeId,
    source: "select" | "comparator"
  ) => {
    if (nextExchange !== exchange) {
      track("exchange_change", { exchange: nextExchange, source });
    }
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
    applyExchangeSelection(next, "select");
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

  const quoteColumns = [
    {
      id: "oficial",
      label: "Oficial",
      color: QUOTE_COLORS.oficial,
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
    },
    {
      id: "blue",
      label: "Blue",
      color: QUOTE_COLORS.blue,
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
    },
    {
      id: "crypto",
      label: "Cripto",
      color: QUOTE_COLORS.crypto,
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
    },
    {
      id: "mep",
      label: "MEP",
      color: QUOTE_COLORS.mep,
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
    },
    {
      id: "ccl",
      label: "CCL",
      color: QUOTE_COLORS.ccl,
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
    },
    {
      id: "tarjeta",
      label: "Tarjeta",
      color: QUOTE_COLORS.tarjeta,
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
    },
  ];

  const brecha = hasLoaded
    ? calculateBrechaPercent(rates.oficial.value_sell, rates.blue.value_sell)
    : null;
  const formattedLastUpdate = formatLastUpdateArt(rates.lastUpdate);

  const sortedCryptoExchanges = useMemo(
    () => sortCryptoExchangesBySpread(rates.cryptoExchanges),
    [rates.cryptoExchanges]
  );

  const exchangeHighlights = useMemo(
    () => findBestCryptoExchanges(sortedCryptoExchanges),
    [sortedCryptoExchanges]
  );

  const isArsToUsd = direction === "ars-to-usd";
  const tableAriaLabel = isArsToUsd
    ? "Conversión de pesos argentinos a dólares"
    : "Cotizaciones de hoy en pesos argentinos";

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
        </Box>

        <Box sx={{ width: "100%", maxWidth: 740, minWidth: 0 }}>
          <Box
            sx={{
              display: { xs: "block", md: "none" },
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: 1.5,
              overflow: "hidden",
            }}
          >
            <Box
              component="table"
              aria-label={tableAriaLabel}
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontVariantNumeric: "tabular-nums",
                fontSize: "0.9375rem",
                "& th, & td": {
                  px: 1.25,
                  py: 0.9,
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                },
                "& th:first-child, & td:first-child": {
                  textAlign: "left",
                },
                "& thead th": {
                  fontWeight: 600,
                  backgroundColor: "rgba(255, 255, 255, 0.04)",
                  borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
                },
                "& tbody tr:last-child th, & tbody tr:last-child td": {
                  borderBottom: "none",
                },
              }}
            >
              <thead>
                <tr>
                  <th scope="col">Dólar</th>
                  <th scope="col">Venta</th>
                  <th scope="col">Compra</th>
                </tr>
              </thead>
              <tbody>
                {quoteColumns.map((quote) => (
                  <tr key={quote.id}>
                    <th
                      scope="row"
                      style={{ color: quote.color, fontWeight: 600 }}
                    >
                      {quote.label}
                    </th>
                    <td style={{ color: quote.color }}>{quote.sell}</td>
                    <td style={{ color: quote.color }}>{quote.buy}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>

          <Box
            sx={{
              display: { xs: "none", md: "block" },
              overflowX: "auto",
              width: "100%",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: 1.5,
            }}
          >
            <Box
              component="table"
              aria-label={tableAriaLabel}
              sx={{
                width: "100%",
                borderCollapse: "collapse",
                fontVariantNumeric: "tabular-nums",
                fontSize: "0.95rem",
                "& th, & td": {
                  px: 1.5,
                  py: 0.9,
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                },
                "& tbody th": {
                  textAlign: "left",
                  fontWeight: 500,
                },
                "& thead th": {
                  fontWeight: 600,
                  backgroundColor: "rgba(255, 255, 255, 0.04)",
                  borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
                },
                "& tbody tr:last-child th, & tbody tr:last-child td": {
                  borderBottom: "none",
                },
              }}
            >
              <thead>
                <tr>
                  <th scope="col" aria-label="Operación" />
                  {quoteColumns.map((quote) => (
                    <th
                      key={quote.id}
                      scope="col"
                      style={{ color: quote.color }}
                    >
                      {quote.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Venta</th>
                  {quoteColumns.map((quote) => (
                    <td key={quote.id} style={{ color: quote.color }}>
                      {quote.sell}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Compra</th>
                  {quoteColumns.map((quote) => (
                    <td key={quote.id} style={{ color: quote.color }}>
                      {quote.buy}
                    </td>
                  ))}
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
        <Box
          sx={{
            overflowX: "auto",
            width: "100%",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: 1.5,
          }}
        >
          <Box
            component="table"
            aria-label="Comparador de exchanges cripto USDT a ARS"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontVariantNumeric: "tabular-nums",
              fontSize: { xs: "0.875rem", sm: "0.95rem" },
              "& th, & td": {
                px: { xs: 1.25, sm: 1.5 },
                py: 0.9,
                textAlign: "right",
                whiteSpace: "nowrap",
                borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
              },
              "& th:first-child, & td:first-child": {
                textAlign: "left",
              },
              "& thead th": {
                fontWeight: 600,
                backgroundColor: "rgba(255, 255, 255, 0.04)",
                borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
              },
              "& tbody tr:last-child th, & tbody tr:last-child td": {
                borderBottom: "none",
              },
            }}
          >
            <thead>
              <tr>
                <th scope="col">Exchange</th>
                <th scope="col">Venta</th>
                <th scope="col">Compra</th>
              </tr>
            </thead>
            <tbody>
              {sortedCryptoExchanges.map((item) => {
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
                    <th
                      scope="row"
                      style={{ fontWeight: isSelected ? 700 : 500 }}
                    >
                      <Button
                        variant="text"
                        size="small"
                        onClick={() =>
                          applyExchangeSelection(item.exchange, "comparator")
                        }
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
                      <Box
                        sx={{
                          display: "inline-flex",
                          flexDirection: "column",
                          alignItems: "flex-end",
                          gap: 0.35,
                        }}
                      >
                        <span>
                          {formatUnitArs(
                            item.value_sell,
                            isBaseLoading,
                            hasLoaded && item.available
                          )}
                        </span>
                        {isBestSell ? (
                          <Box
                            component="span"
                            sx={{
                              px: 0.75,
                              py: 0.15,
                              borderRadius: 1,
                              fontSize: "0.7rem",
                              lineHeight: 1.3,
                              fontWeight: 600,
                              backgroundColor: "#14532d",
                              color: "#dcfce7",
                            }}
                          >
                            Mejor venta
                          </Box>
                        ) : null}
                      </Box>
                    </td>
                    <td
                      style={{
                        color: isBestBuy ? QUOTE_COLORS.blue : "#ffffff",
                        fontWeight: isBestBuy ? 700 : 400,
                      }}
                    >
                      <Box
                        sx={{
                          display: "inline-flex",
                          flexDirection: "column",
                          alignItems: "flex-end",
                          gap: 0.35,
                        }}
                      >
                        <span>
                          {formatUnitArs(
                            item.value_buy,
                            isBaseLoading,
                            hasLoaded && item.available
                          )}
                        </span>
                        {isBestBuy ? (
                          <Box
                            component="span"
                            sx={{
                              px: 0.75,
                              py: 0.15,
                              borderRadius: 1,
                              fontSize: "0.7rem",
                              lineHeight: 1.3,
                              fontWeight: 600,
                              backgroundColor: "#1e3a8a",
                              color: "#dbeafe",
                            }}
                          >
                            Mejor compra
                          </Box>
                        ) : null}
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
