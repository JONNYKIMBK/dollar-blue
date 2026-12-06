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
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import {
  calculateBrechaPercent,
  formatLastUpdateArt,
  isValidUsdAmountInput,
  parseUsdAmountInput,
} from "@/lib/currency";

interface QuotePair {
  value_sell: number;
  value_buy: number;
}

interface TodayRates {
  oficial: QuotePair;
  blue: QuotePair;
  crypto: QuotePair;
  cryptoAvailable: boolean;
  lastUpdate: string | null;
}

const INITIAL_RATES: TodayRates = {
  oficial: { value_sell: 0, value_buy: 0 },
  blue: { value_sell: 0, value_buy: 0 },
  crypto: { value_sell: 0, value_buy: 0 },
  cryptoAvailable: true,
  lastUpdate: null,
};

const QUOTE_COLORS = {
  oficial: "#4ade80",
  blue: "#6ea8fe",
  crypto: "#facc15",
} as const;

const arsFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatCurrencyCell(
  unitPrice: number,
  multiplier: number | null,
  isLoading: boolean,
  isAvailable: boolean
): string {
  if (isLoading) {
    return "…";
  }
  if (!isAvailable) {
    return "N/D";
  }
  if (multiplier === null) {
    return "—";
  }
  return `$ ${arsFormatter.format(unitPrice * multiplier)}`;
}

export default function Today() {
  const [rates, setRates] = useState<TodayRates>(INITIAL_RATES);
  const [exchange, setExchange] = useState("binance");
  const [amountInput, setAmountInput] = useState("1");
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const multiplier = parseUsdAmountInput(amountInput);

  const handleExchangeChange = (event: SelectChangeEvent) => {
    setExchange(event.target.value);
  };

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    if (isValidUsdAmountInput(next)) {
      setAmountInput(next);
    }
  };

  const handleRetry = () => {
    setRetryCount((count) => count + 1);
  };

  useEffect(() => {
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
          cryptoAvailable: data.cryptoAvailable ?? true,
          lastUpdate: data.lastUpdate ?? null,
        });
        setHasLoaded(true);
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
  }, [exchange, retryCount]);

  const isBaseLoading = loading && !hasLoaded;
  const baseAvailable = hasLoaded;
  const cryptoAvailable = hasLoaded && rates.cryptoAvailable;

  const brecha = hasLoaded
    ? calculateBrechaPercent(rates.oficial.value_sell, rates.blue.value_sell)
    : null;
  const formattedLastUpdate = formatLastUpdateArt(rates.lastUpdate);

  return (
    <Box component="section" sx={{ px: 2, mb: 3 }}>
      <Typography
        variant="h4"
        component="h1"
        sx={{
          textAlign: "center",
          fontWeight: 600,
          mb: 2,
          textWrap: "balance",
        }}
      >
        Cotización del dólar
      </Typography>

      <Box
        sx={{
          display: "flex",
          justifyContent: { xs: "space-evenly", sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "center", sm: "flex-start" },
          gap: { xs: 3, sm: 6 },
        }}
      >
        <Box>
          <Typography
            variant="subtitle1"
            component="h2"
            sx={{
              textAlign: { xs: "center", sm: "left" },
              fontWeight: 500,
              mb: 1.5,
            }}
          >
            Conversor a pesos
          </Typography>
          <Box
            sx={{
              display: "flex",
              justifyContent: { xs: "center", sm: "flex-start" },
              alignItems: "center",
              gap: 1.5,
            }}
          >
            <TextField
              id="usd-amount"
              name="usdAmount"
              label="USD"
              type="text"
              autoComplete="off"
              value={amountInput}
              onChange={handleAmountChange}
              inputProps={{ inputMode: "decimal" }}
              InputLabelProps={{
                shrink: true,
                style: { color: "white" },
              }}
              sx={{
                width: 120,
                "& input": {
                  color: "white",
                  fontVariantNumeric: "tabular-nums",
                },
                "& fieldset": { borderColor: "white" },
                "&:hover fieldset": { borderColor: "#d1d5db" },
              }}
            />
            <Button
              variant="contained"
              onClick={() => setAmountInput("1")}
              sx={{ whiteSpace: "nowrap" }}
            >
              Restablecer 1 USD
            </Button>
          </Box>
        </Box>

        <Box sx={{ width: { xs: "100%", sm: "auto" }, maxWidth: 520 }}>
          <Box
            component="table"
            aria-label="Cotizaciones de hoy en pesos argentinos"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontVariantNumeric: "tabular-nums",
              "& th, & td": {
                px: { xs: 1, sm: 2 },
                py: 0.75,
                textAlign: "right",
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
                <th scope="col" style={{ color: QUOTE_COLORS.crypto }}>
                  Cripto
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Venta</th>
                <td style={{ color: QUOTE_COLORS.oficial }}>
                  {formatCurrencyCell(
                    rates.oficial.value_sell,
                    multiplier,
                    isBaseLoading,
                    baseAvailable
                  )}
                </td>
                <td style={{ color: QUOTE_COLORS.blue }}>
                  {formatCurrencyCell(
                    rates.blue.value_sell,
                    multiplier,
                    isBaseLoading,
                    baseAvailable
                  )}
                </td>
                <td style={{ color: QUOTE_COLORS.crypto }}>
                  {formatCurrencyCell(
                    rates.crypto.value_sell,
                    multiplier,
                    loading,
                    cryptoAvailable
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">Compra</th>
                <td style={{ color: QUOTE_COLORS.oficial }}>
                  {formatCurrencyCell(
                    rates.oficial.value_buy,
                    multiplier,
                    isBaseLoading,
                    baseAvailable
                  )}
                </td>
                <td style={{ color: QUOTE_COLORS.blue }}>
                  {formatCurrencyCell(
                    rates.blue.value_buy,
                    multiplier,
                    isBaseLoading,
                    baseAvailable
                  )}
                </td>
                <td style={{ color: QUOTE_COLORS.crypto }}>
                  {formatCurrencyCell(
                    rates.crypto.value_buy,
                    multiplier,
                    loading,
                    cryptoAvailable
                  )}
                </td>
              </tr>
            </tbody>
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mt: 2,
              gap: 2,
            }}
          >
            <Typography component="span" variant="body1">
              Exchange cripto
            </Typography>
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel
                id="crypto-exchange-label"
                sx={{ color: "white", "&.Mui-focused": { color: "white" } }}
              >
                Exchange
              </InputLabel>
              <Select
                labelId="crypto-exchange-label"
                id="crypto-exchange-select"
                label="Exchange"
                value={exchange}
                onChange={handleExchangeChange}
                sx={{
                  color: "white",
                  "& .MuiOutlinedInput-notchedOutline": {
                    borderColor: "white",
                  },
                  "& .MuiSvgIcon-root": {
                    color: "white",
                  },
                }}
              >
                <MenuItem value="binance">Binance</MenuItem>
                <MenuItem value="lemoncash">Lemon</MenuItem>
                <MenuItem value="bitsoalpha">Bitso</MenuItem>
                <MenuItem value="belo">Belo</MenuItem>
                <MenuItem value="buenbit">Buenbit</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <Box
            sx={{
              mt: 1.5,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              color: "#d1d5db",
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
              <Typography variant="body2" sx={{ color: "#ff6b6b" }}>
                {error}
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={handleRetry}
                sx={{
                  color: "white",
                  borderColor: "white",
                  "&:hover": {
                    borderColor: "#6ea8fe",
                    color: "#6ea8fe",
                  },
                }}
              >
                Reintentar
              </Button>
            </Box>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}
