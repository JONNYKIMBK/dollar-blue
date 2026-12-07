"use client";

import { memo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  GRAPH_QUOTE_OPTIONS,
  QUOTE_COLORS,
  type GraphPoint,
  type GraphQuoteId,
  formatDecimalAr,
  formatFullIsoDate,
  formatIntegerAr,
  formatPercentAr,
} from "@/lib/currency";

interface HistoricalChartProps {
  data: GraphPoint[];
  height: number;
  isBrecha: boolean;
  isBuy: boolean;
  selectedQuotes: readonly GraphQuoteId[];
}

const QUOTE_SERIES_KEYS: Record<
  GraphQuoteId,
  { sell: keyof GraphPoint; buy: keyof GraphPoint }
> = {
  oficial: { sell: "oficialSell", buy: "oficialBuy" },
  blue: { sell: "blueSell", buy: "blueBuy" },
  crypto: { sell: "cryptoSell", buy: "cryptoBuy" },
  mep: { sell: "mepSell", buy: "mepBuy" },
};

function formatAxisDate(isoDate: string, pointCount: number): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) {
    return isoDate;
  }
  if (pointCount > 365) {
    return year;
  }
  if (pointCount > 30) {
    return `${month}/${year}`;
  }
  return `${day}/${month}/${year}`;
}

const HistoricalChart = memo(function HistoricalChart({
  data,
  height,
  isBrecha,
  isBuy,
  selectedQuotes,
}: HistoricalChartProps) {
  const visibleQuoteOptions = isBrecha
    ? []
    : GRAPH_QUOTE_OPTIONS.filter((option) =>
        selectedQuotes.includes(option.id)
      );

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 16, right: 20, left: 8, bottom: 8 }}>
        <CartesianGrid stroke="rgba(255, 255, 255, 0.14)" vertical={false} />
        <XAxis
          dataKey="date"
          stroke="#d1d5db"
          tick={{ fill: "#d1d5db", fontSize: 12 }}
          minTickGap={32}
          tickFormatter={(value: string) => formatAxisDate(value, data.length)}
        />
        <YAxis
          stroke="#d1d5db"
          tick={{ fill: "#d1d5db", fontSize: 12 }}
          width={isBrecha ? 56 : 72}
          domain={["auto", "auto"]}
          padding={{ top: 16, bottom: 16 }}
          tickFormatter={(value: number) =>
            isBrecha
              ? formatPercentAr(value)
              : `$\u00A0${formatIntegerAr(value)}`
          }
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "#181818",
            border: "1px solid rgba(255, 255, 255, 0.22)",
            borderRadius: 8,
            color: "#ffffff",
          }}
          labelStyle={{
            color: "#d1d5db",
            marginBottom: 4,
            fontWeight: 600,
          }}
          labelFormatter={(label) => formatFullIsoDate(String(label))}
          formatter={(value, name) => {
            if (value === null || value === undefined || value === "") {
              return ["N/D", String(name)];
            }
            const numeric = typeof value === "number" ? value : Number(value);
            if (!Number.isFinite(numeric)) {
              return ["N/D", String(name)];
            }
            if (isBrecha) {
              return [formatPercentAr(numeric), String(name)];
            }
            return [`$\u00A0${formatDecimalAr(numeric)}`, String(name)];
          }}
        />
        <Legend wrapperStyle={{ color: "#ffffff", paddingTop: 8 }} />
        {isBrecha ? (
          <Line
            type="linear"
            dataKey="brechaSell"
            name="Brecha Blue vs. Oficial (%)"
            stroke={QUOTE_COLORS.crypto}
            strokeWidth={2}
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
        ) : (
          visibleQuoteOptions.map((option) => (
            <Line
              key={option.id}
              type="linear"
              dataKey={
                isBuy
                  ? QUOTE_SERIES_KEYS[option.id].buy
                  : QUOTE_SERIES_KEYS[option.id].sell
              }
              name={`${option.label} ${isBuy ? "compra" : "venta"}`}
              stroke={option.color}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))
        )}
      </LineChart>
    </ResponsiveContainer>
  );
});

export default HistoricalChart;
