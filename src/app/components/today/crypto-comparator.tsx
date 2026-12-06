"use client";

import { Box, Button, Typography } from "@mui/material";
import {
  type CryptoExchangeHighlights,
  type CryptoExchangeId,
  type CryptoExchangeQuote,
  calculateCryptoSpreadPercent,
} from "@/lib/currency";
import { SURFACE_COLORS } from "@/lib/layout";

const BEST_SELL_COLOR = "#4ade80";
const BEST_BUY_COLOR = "#6ea8fe";

const amountFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const spreadPercentFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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

function formatSpreadPercent(
  valueSell: number,
  valueBuy: number,
  isLoading: boolean,
  isAvailable: boolean
): string {
  if (isLoading) {
    return "…";
  }
  if (!isAvailable) {
    return "N/D";
  }
  const spread = calculateCryptoSpreadPercent(valueSell, valueBuy);
  if (spread === null) {
    return "—";
  }
  return `${spreadPercentFormatter.format(spread)}%`;
}

interface CryptoComparatorProps {
  exchanges: CryptoExchangeQuote[];
  highlights: CryptoExchangeHighlights;
  selectedExchange: CryptoExchangeId;
  isLoading: boolean;
  hasLoaded: boolean;
  onSelectExchange: (exchange: CryptoExchangeId) => void;
}

export default function CryptoComparator({
  exchanges,
  highlights,
  selectedExchange,
  isLoading,
  hasLoaded,
  onSelectExchange,
}: CryptoComparatorProps) {
  return (
    <Box
      sx={{
        mt: 2.5,
        backgroundColor: SURFACE_COLORS.cardBg,
        border: `1px solid ${SURFACE_COLORS.border}`,
        borderRadius: 3,
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          px: { xs: 2, md: 2.5 },
          py: 1.5,
          borderBottom: `1px solid ${SURFACE_COLORS.divider}`,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 1,
        }}
      >
        <Typography
          variant="subtitle1"
          component="h2"
          sx={{ fontWeight: 600, fontSize: "1rem" }}
        >
          Comparador de exchanges cripto (USDT/ARS)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Elegí un exchange para actualizar la cotización Cripto
        </Typography>
      </Box>

      <Box sx={{ overflowX: "auto", width: "100%" }}>
        <Box
          component="table"
          aria-label="Comparador de exchanges cripto USDT a ARS"
          sx={{
            width: "100%",
            borderCollapse: "collapse",
            fontVariantNumeric: "tabular-nums",
            fontSize: { xs: "0.8125rem", sm: "0.9375rem" },
            "& th, & td": {
              px: { xs: 0.875, sm: 2.5 },
              py: 1.1,
              textAlign: "right",
              whiteSpace: "nowrap",
              borderBottom: `1px solid ${SURFACE_COLORS.divider}`,
            },
            "& th:first-child, & td:first-child": {
              textAlign: "left",
              pl: { xs: 1.5, sm: 2.5 },
            },
            "& th:last-child, & td:last-child": {
              pr: { xs: 1.5, sm: 2.5 },
            },
            "& thead th": {
              fontWeight: 600,
              fontSize: { xs: "0.75rem", sm: "0.8rem" },
              color: "text.secondary",
              backgroundColor: SURFACE_COLORS.subtleBg,
              borderBottom: `1px solid ${SURFACE_COLORS.border}`,
            },
            "& tbody tr": {
              cursor: "pointer",
              transition: "background-color 150ms ease",
            },
            "& tbody tr:hover": {
              backgroundColor: "rgba(255, 255, 255, 0.04)",
            },
            "& tbody tr:last-child th, & tbody tr:last-child td": {
              borderBottom: "none",
            },
            "@media (prefers-reduced-motion: reduce)": {
              "& tbody tr": {
                transition: "none",
              },
            },
          }}
        >
          <thead>
            <tr>
              <th scope="col">Exchange</th>
              <th scope="col">Venta</th>
              <th scope="col">Compra</th>
              <th scope="col">Spread (%)</th>
            </tr>
          </thead>
          <tbody>
            {exchanges.map((item) => {
              const isBestSell =
                hasLoaded &&
                highlights.bestSellExchanges.includes(item.exchange);
              const isBestBuy =
                hasLoaded &&
                highlights.bestBuyExchanges.includes(item.exchange);
              const isSelected = item.exchange === selectedExchange;

              return (
                <tr
                  key={item.exchange}
                  onClick={() => onSelectExchange(item.exchange)}
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(110, 168, 254, 0.14)"
                      : undefined,
                  }}
                >
                  <th
                    scope="row"
                    style={{ fontWeight: isSelected ? 700 : 500 }}
                  >
                    <Box
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 1,
                      }}
                    >
                      <Button
                        variant="text"
                        size="small"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectExchange(item.exchange);
                        }}
                        aria-pressed={isSelected}
                        sx={{
                          px: 0.75,
                          py: 0.5,
                          ml: -0.75,
                          minWidth: 0,
                          minHeight: 32,
                          color: isSelected ? BEST_BUY_COLOR : "#ffffff",
                          fontWeight: isSelected ? 700 : 500,
                          textTransform: "none",
                          justifyContent: "flex-start",
                        }}
                      >
                        <span translate="no">{item.label}</span>
                      </Button>
                      {isSelected ? (
                        <Box
                          component="span"
                          sx={{
                            display: { xs: "none", sm: "inline-block" },
                            px: 0.75,
                            py: 0.15,
                            borderRadius: 1,
                            fontSize: "0.7rem",
                            lineHeight: 1.3,
                            fontWeight: 600,
                            backgroundColor: "rgba(110, 168, 254, 0.2)",
                            color: "#bfdbfe",
                          }}
                        >
                          Activo
                        </Box>
                      ) : null}
                    </Box>
                  </th>
                  <td
                    style={{
                      color: isBestSell ? BEST_SELL_COLOR : "#ffffff",
                      fontWeight: isBestSell ? 700 : 500,
                    }}
                  >
                    <Box
                      sx={{
                        display: "inline-flex",
                        flexDirection: { xs: "column-reverse", sm: "row" },
                        alignItems: { xs: "flex-end", sm: "center" },
                        justifyContent: "flex-end",
                        gap: { xs: 0.25, sm: 0.75 },
                      }}
                    >
                      {isBestSell ? (
                        <Box
                          component="span"
                          sx={{
                            px: 0.65,
                            py: 0.15,
                            borderRadius: 1,
                            fontSize: { xs: "0.65rem", sm: "0.7rem" },
                            lineHeight: 1.3,
                            fontWeight: 600,
                            backgroundColor: "#14532d",
                            color: "#dcfce7",
                          }}
                        >
                          Mejor venta
                        </Box>
                      ) : null}
                      <span>
                        {formatUnitArs(
                          item.value_sell,
                          isLoading,
                          hasLoaded && item.available
                        )}
                      </span>
                    </Box>
                  </td>
                  <td
                    style={{
                      color: isBestBuy ? BEST_BUY_COLOR : "#ffffff",
                      fontWeight: isBestBuy ? 700 : 500,
                    }}
                  >
                    <Box
                      sx={{
                        display: "inline-flex",
                        flexDirection: { xs: "column-reverse", sm: "row" },
                        alignItems: { xs: "flex-end", sm: "center" },
                        justifyContent: "flex-end",
                        gap: { xs: 0.25, sm: 0.75 },
                      }}
                    >
                      {isBestBuy ? (
                        <Box
                          component="span"
                          sx={{
                            px: 0.65,
                            py: 0.15,
                            borderRadius: 1,
                            fontSize: { xs: "0.65rem", sm: "0.7rem" },
                            lineHeight: 1.3,
                            fontWeight: 600,
                            backgroundColor: "#1e3a8a",
                            color: "#dbeafe",
                          }}
                        >
                          Mejor compra
                        </Box>
                      ) : null}
                      <span>
                        {formatUnitArs(
                          item.value_buy,
                          isLoading,
                          hasLoaded && item.available
                        )}
                      </span>
                    </Box>
                  </td>
                  <td style={{ color: "#c8ced8" }}>
                    {formatSpreadPercent(
                      item.value_sell,
                      item.value_buy,
                      isLoading,
                      hasLoaded && item.available
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Box>
      </Box>
    </Box>
  );
}
