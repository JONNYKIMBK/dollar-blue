"use client";

import { memo } from "react";
import { Box, Typography } from "@mui/material";
import type { SparklinePoint, VariationDirection } from "@/lib/currency";
import { SURFACE_COLORS } from "@/lib/layout";
import Sparkline from "./sparkline";

export interface QuoteVariationDisplay {
  compactLabel: string;
  fullLabel: string;
  title: string;
  direction: VariationDirection;
}

export interface QuoteViewItem {
  id: string;
  label: string;
  color: string;
  subtitle: string | null;
  sell: string;
  buy: string;
  updatedAtLabel: string | null;
  updatedAtTitle: string | null;
  freshnessBadge: string | null;
  variation: QuoteVariationDisplay | null;
  sparkline7d: readonly SparklinePoint[];
}

const VARIATION_STYLES: Record<
  VariationDirection,
  { color: string; backgroundColor: string; border: string }
> = {
  up: {
    color: "#86efac",
    backgroundColor: "rgba(74, 222, 128, 0.12)",
    border: "1px solid rgba(74, 222, 128, 0.24)",
  },
  down: {
    color: "#fca5a5",
    backgroundColor: "rgba(248, 113, 113, 0.14)",
    border: "1px solid rgba(248, 113, 113, 0.28)",
  },
  flat: {
    color: "#c8ced8",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    border: "1px solid rgba(255, 255, 255, 0.12)",
  },
};

interface QuotesViewProps {
  quoteItems: QuoteViewItem[];
  regionLabel: string;
}

const srOnlySx = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

const QuotesView = memo(function QuotesView({
  quoteItems,
  regionLabel,
}: QuotesViewProps) {
  return (
    <>
      <Box component="h2" id="today-quotes-heading" sx={srOnlySx}>
        {regionLabel}
      </Box>

      <Box
        sx={{
          display: { xs: "block", md: "none" },
          backgroundColor: SURFACE_COLORS.cardBg,
          border: `1px solid ${SURFACE_COLORS.border}`,
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <Box
          component="table"
          aria-label={regionLabel}
          sx={{
            width: "100%",
            borderCollapse: "collapse",
            fontVariantNumeric: "tabular-nums",
            fontSize: "0.9375rem",
            "& th, & td": {
              px: 1.5,
              py: 1,
              textAlign: "right",
              whiteSpace: "nowrap",
              borderBottom: `1px solid ${SURFACE_COLORS.divider}`,
            },
            "& th:first-child, & td:first-child": {
              textAlign: "left",
            },
            "& thead th": {
              fontWeight: 600,
              fontSize: "0.8rem",
              color: "text.secondary",
              backgroundColor: SURFACE_COLORS.subtleBg,
              borderBottom: `1px solid ${SURFACE_COLORS.border}`,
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
            {quoteItems.map((quote) => (
              <tr key={quote.id}>
                <th scope="row" style={{ fontWeight: 600 }}>
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 0.2,
                    }}
                  >
                    <Box
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 1,
                      }}
                    >
                      <Box
                        component="span"
                        aria-hidden="true"
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: quote.color,
                          flexShrink: 0,
                        }}
                      />
                      <Box component="span" sx={{ color: "#ffffff" }}>
                        {quote.label}
                      </Box>
                      {quote.subtitle ? (
                        <Box
                          component="span"
                          translate="no"
                          sx={{
                            fontSize: "0.72rem",
                            fontWeight: 500,
                            color: "text.secondary",
                          }}
                        >
                          ({quote.subtitle})
                        </Box>
                      ) : null}
                    </Box>
                    {quote.updatedAtLabel ? (
                      <Box
                        component="span"
                        title={quote.updatedAtTitle ?? undefined}
                        sx={{
                          pl: 2,
                          fontSize: "0.68rem",
                          fontWeight: 400,
                          color: "text.secondary",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {quote.freshnessBadge
                          ? `${quote.freshnessBadge} · ${quote.updatedAtLabel}`
                          : quote.updatedAtLabel}
                      </Box>
                    ) : null}
                  </Box>
                </th>
                <td style={{ color: "#ffffff", fontWeight: 600 }}>
                  <Box
                    sx={{
                      display: "inline-flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: 0.2,
                    }}
                  >
                    <span>{quote.sell}</span>
                    {quote.variation ? (
                      <Box
                        component="span"
                        title={quote.variation.title}
                        data-testid={`mobile-variation-${quote.id}`}
                        sx={{
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          lineHeight: 1.2,
                          fontVariantNumeric: "tabular-nums",
                          color:
                            VARIATION_STYLES[quote.variation.direction].color,
                        }}
                      >
                        {quote.variation.compactLabel}
                      </Box>
                    ) : null}
                  </Box>
                </td>
                <td style={{ color: "#d1d5db" }}>{quote.buy}</td>
              </tr>
            ))}
          </tbody>
        </Box>
      </Box>

      <Box
        role="region"
        aria-labelledby="today-quotes-heading"
        sx={{
          display: { xs: "none", md: "grid" },
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 2,
        }}
      >
        {quoteItems.map((quote) => (
          <Box
            key={quote.id}
            component="article"
            aria-label={`Dólar ${quote.label}`}
            sx={{
              backgroundColor: SURFACE_COLORS.cardBg,
              border: `1px solid ${SURFACE_COLORS.border}`,
              borderTop: `2px solid ${quote.color}`,
              borderRadius: 2.5,
              p: 2,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 1.25,
              transition:
                "border-color 150ms ease, background-color 150ms ease",
              "&:hover": {
                borderColor: SURFACE_COLORS.borderStrong,
                borderTopColor: quote.color,
                backgroundColor: SURFACE_COLORS.cardHoverBg,
              },
              "@media (prefers-reduced-motion: reduce)": {
                transition: "none",
              },
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                minHeight: 24,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  minWidth: 0,
                }}
              >
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    backgroundColor: quote.color,
                    flexShrink: 0,
                  }}
                />
                <Typography
                  component="h3"
                  variant="subtitle2"
                  sx={{
                    fontWeight: 600,
                    color: "#ffffff",
                    letterSpacing: "0.01em",
                  }}
                >
                  {quote.label}
                </Typography>
                {quote.subtitle ? (
                  <Box
                    component="span"
                    translate="no"
                    sx={{
                      px: 0.75,
                      py: 0.15,
                      borderRadius: 1,
                      fontSize: "0.72rem",
                      lineHeight: 1.3,
                      fontWeight: 500,
                      color: "#c8ced8",
                      backgroundColor: "rgba(255, 255, 255, 0.06)",
                      border: "1px solid rgba(255, 255, 255, 0.1)",
                    }}
                  >
                    {quote.subtitle}
                  </Box>
                ) : null}
              </Box>
              {quote.updatedAtLabel ? (
                <Box
                  title={quote.updatedAtTitle ?? undefined}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.6,
                    flexShrink: 0,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {quote.freshnessBadge ? (
                    <Box
                      component="span"
                      sx={{
                        px: 0.55,
                        py: 0.1,
                        borderRadius: 1,
                        fontSize: "0.66rem",
                        lineHeight: 1.3,
                        fontWeight: 600,
                        color: "#fde68a",
                        backgroundColor: "rgba(250, 204, 21, 0.14)",
                        border: "1px solid rgba(250, 204, 21, 0.3)",
                      }}
                    >
                      {quote.freshnessBadge}
                    </Box>
                  ) : null}
                  <Typography
                    component="span"
                    variant="caption"
                    sx={{
                      fontSize: "0.72rem",
                      color: "text.secondary",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {quote.updatedAtLabel}
                  </Typography>
                </Box>
              ) : null}
            </Box>

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.25,
                minWidth: 0,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="caption"
                  sx={{
                    display: "block",
                    color: "text.secondary",
                    mb: 0.25,
                    fontSize: "0.75rem",
                  }}
                >
                  Venta
                </Typography>
                <Typography
                  sx={{
                    fontSize: "1.3rem",
                    fontWeight: 700,
                    color: "#ffffff",
                    fontVariantNumeric: "tabular-nums",
                    lineHeight: 1.25,
                    overflowWrap: "anywhere",
                  }}
                >
                  {quote.sell}
                </Typography>
                {quote.variation ? (
                  <Box
                    component="span"
                    title={quote.variation.title}
                    data-testid={`variation-${quote.id}`}
                    sx={{
                      mt: 0.65,
                      display: "inline-flex",
                      alignItems: "center",
                      px: 0.7,
                      py: 0.15,
                      borderRadius: 1,
                      fontSize: "0.72rem",
                      fontWeight: 600,
                      lineHeight: 1.3,
                      fontVariantNumeric: "tabular-nums",
                      whiteSpace: "nowrap",
                      ...VARIATION_STYLES[quote.variation.direction],
                    }}
                  >
                    {quote.variation.fullLabel}
                  </Box>
                ) : null}
              </Box>
              {quote.sparkline7d.length >= 2 ? (
                <Box
                  sx={{
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Sparkline
                    id={quote.id}
                    points={quote.sparkline7d}
                    color={quote.color}
                  />
                </Box>
              ) : null}
            </Box>

            <Box
              sx={{
                mt: "auto",
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 0.75,
                pt: 1,
                borderTop: `1px solid ${SURFACE_COLORS.divider}`,
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  color: "text.secondary",
                  fontSize: "0.78rem",
                }}
              >
                Compra
              </Typography>
              <Typography
                sx={{
                  fontSize: "0.975rem",
                  fontWeight: 600,
                  color: "#d1d5db",
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1.25,
                  overflowWrap: "anywhere",
                }}
              >
                {quote.buy}
              </Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </>
  );
});

export default QuotesView;
