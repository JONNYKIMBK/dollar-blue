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

interface QuotePair {
  value_sell: number;
  value_buy: number;
}

interface TodayRates {
  oficial: QuotePair;
  blue: QuotePair;
  crypto: QuotePair;
  cryptoAvailable: boolean;
}

const INITIAL_RATES: TodayRates = {
  oficial: { value_sell: 0, value_buy: 0 },
  blue: { value_sell: 0, value_buy: 0 },
  crypto: { value_sell: 0, value_buy: 0 },
  cryptoAvailable: true,
};

const arsFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatAmount(unitPrice: number, multiplier: number): string {
  return arsFormatter.format(unitPrice * multiplier);
}

export default function Today() {
  const [rates, setRates] = useState<TodayRates>(INITIAL_RATES);
  const [exchange, setExchange] = useState("binance");
  const [amountInput, setAmountInput] = useState("1");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const parsedAmount = Number(amountInput);
  const multiplier =
    Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;

  const handleExchangeChange = (event: SelectChangeEvent) => {
    setExchange(event.target.value);
  };

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    if (next === "" || /^\d*\.?\d*$/.test(next)) {
      setAmountInput(next);
    }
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
        });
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
  }, [exchange]);

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: { xs: "space-evenly", sm: "center" },
        flexDirection: { xs: "column", sm: "row" },
        alignItems: { sm: "center" },
        marginBottom: 2,
      }}
    >
      <Box sx={{ marginRight: { sm: 10 } }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: { xs: "center", sm: "flex-start" },
          }}
        >
          <p>Dollar</p>
        </Box>
        <Box
          sx={{
            display: "flex",
            justifyContent: { xs: "center", sm: "space-evenly" },
          }}
        >
          <TextField
            id="usd-amount"
            name="usdAmount"
            label="USD"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={amountInput}
            onChange={handleAmountChange}
            InputLabelProps={{
              shrink: true,
              style: { color: "white" },
            }}
            sx={{
              width: 110,
              "& input": { color: "white", fontVariantNumeric: "tabular-nums" },
              "& fieldset": { borderColor: "white" },
              marginRight: 1,
            }}
          />
          <Button variant="contained" onClick={() => setAmountInput("1")}>
            Reset
          </Button>
        </Box>
      </Box>

      <Box>
        <Box
          sx={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-evenly",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <Box sx={{ marginRight: { sm: 2 } }}>
            <p style={{ color: "#212121" }} aria-hidden="true">
              .
            </p>
            <p>Venta:</p>
            <p>Compra:</p>
          </Box>
          <Box sx={{ color: "#00ff00", marginRight: { sm: 2 } }}>
            <p>Oficial:</p>
            <p>$ {loading ? "…" : formatAmount(rates.oficial.value_sell, multiplier)}</p>
            <p>$ {loading ? "…" : formatAmount(rates.oficial.value_buy, multiplier)}</p>
          </Box>
          <Box sx={{ color: "#4169e1", marginRight: { sm: 2 } }}>
            <p>Blue:</p>
            <p>$ {loading ? "…" : formatAmount(rates.blue.value_sell, multiplier)}</p>
            <p>$ {loading ? "…" : formatAmount(rates.blue.value_buy, multiplier)}</p>
          </Box>

          <Box sx={{ color: "#ffff00", marginRight: { sm: 2 } }}>
            <p>Cripto:</p>
            <p>
              ${" "}
              {loading
                ? "…"
                : rates.cryptoAvailable
                ? formatAmount(rates.crypto.value_sell, multiplier)
                : "N/D"}
            </p>
            <p>
              ${" "}
              {loading
                ? "…"
                : rates.cryptoAvailable
                ? formatAmount(rates.crypto.value_buy, multiplier)
                : "N/D"}
            </p>
          </Box>
        </Box>

        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginLeft: { xs: 3, sm: 0 },
            marginRight: { xs: 3, sm: 0 },
            gap: 2,
          }}
        >
          <p>Exchange Cripto</p>
          <FormControl size="small" sx={{ minWidth: 130 }}>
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

        {error ? (
          <Typography
            variant="body2"
            role="status"
            aria-live="polite"
            sx={{ color: "#ff6b6b", mt: 1, textAlign: "center" }}
          >
            {error}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}
