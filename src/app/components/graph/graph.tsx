"use client";

import { track } from "@vercel/analytics";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
  Box,
  Button,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import {
  GRAPH_RANGE_PRESETS,
  type GraphPoint,
  type GraphRangePreset,
  type GraphSeries,
  type GraphTableRow,
  computePresetDateRange,
  formatArtDate,
  mapGraphTableToPoints,
} from "@/lib/currency";
import { DASHBOARD_MAX_WIDTH, SURFACE_COLORS } from "@/lib/layout";
import { updateQueryParams } from "@/lib/url-state";

const CHART_HEIGHT = 360;

const currencyTooltipFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const axisCurrencyFormatter = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatIsoDateForTooltip(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) {
    return isoDate;
  }
  return `${day}/${month}/${year}`;
}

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

function validateDateRange(
  startDate: string,
  endDate: string,
  maxDate: string
): string {
  if (startDate && maxDate && startDate > maxDate) {
    return "La fecha inicial debe ser igual o anterior a hoy.";
  }
  if (endDate && maxDate && endDate > maxDate) {
    return "La fecha final debe ser igual o anterior a hoy.";
  }
  if (startDate && endDate && startDate > endDate) {
    return "La fecha inicial debe ser anterior o igual a la fecha final.";
  }
  return "";
}

const subscribeNoop = () => () => {};
const getArtTodaySnapshot = () => formatArtDate();
const getEmptySnapshot = () => "";

interface GraphProps {
  initialData?: GraphPoint[];
  initialStartDate?: string;
  initialEndDate?: string;
  initialPreset?: GraphRangePreset | null;
  initialSeries?: GraphSeries;
}

export default function Graph({
  initialData,
  initialStartDate = "",
  initialEndDate = "",
  initialPreset = null,
  initialSeries = "sell",
}: GraphProps) {
  const [data, setData] = useState<GraphPoint[]>(initialData ?? []);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [activePreset, setActivePreset] = useState<GraphRangePreset | null>(
    initialPreset
  );
  const [series, setSeries] = useState<GraphSeries>(initialSeries);
  const [loading, setLoading] = useState(!initialData);
  const [shouldFetch, setShouldFetch] = useState(!initialData);
  const [fetchError, setFetchError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const maxDate = useSyncExternalStore(
    subscribeNoop,
    getArtTodaySnapshot,
    getEmptySnapshot
  );

  const validationError = useMemo(
    () => validateDateRange(startDate, endDate, maxDate),
    [startDate, endDate, maxDate]
  );

  const handleStartDateChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const nextStart = event.target.value;
    setActivePreset(null);
    setStartDate(nextStart);
    setShouldFetch(true);
    updateQueryParams({
      range: null,
      start: nextStart || null,
      end: endDate || null,
    });
  };

  const handleEndDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextEnd = event.target.value;
    setActivePreset(null);
    setEndDate(nextEnd);
    setShouldFetch(true);
    updateQueryParams({
      range: null,
      start: startDate || null,
      end: nextEnd || null,
    });
  };

  const handlePresetChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextPreset: GraphRangePreset | null
  ) => {
    if (!nextPreset) {
      return;
    }
    track("graph_preset_change", { preset: nextPreset });
    const todayArt = maxDate || formatArtDate();
    const range = computePresetDateRange(nextPreset, todayArt);
    setActivePreset(nextPreset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setFetchError("");
    setShouldFetch(true);
    updateQueryParams({
      range: nextPreset,
      start: null,
      end: null,
    });
  };

  const handleSeriesChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextSeries: GraphSeries | null
  ) => {
    if (!nextSeries || nextSeries === series) {
      return;
    }
    track("graph_series_change", { series: nextSeries });
    setSeries(nextSeries);
    updateQueryParams({
      series: nextSeries === "sell" ? null : nextSeries,
    });
  };

  const handleReset = () => {
    const hadDates =
      startDate !== "" || endDate !== "" || activePreset !== null;
    setActivePreset(null);
    setStartDate("");
    setEndDate("");
    setFetchError("");
    updateQueryParams({ range: null, start: null, end: null });
    if (hadDates) {
      setShouldFetch(true);
    } else if (fetchError) {
      setShouldFetch(true);
      setRetryCount((count) => count + 1);
    }
  };

  const handleRetry = () => {
    setShouldFetch(true);
    setRetryCount((count) => count + 1);
  };

  useEffect(() => {
    if (!shouldFetch || validationError) {
      return;
    }

    const controller = new AbortController();

    const getGraph = async () => {
      setLoading(true);
      setFetchError("");

      try {
        const params = new URLSearchParams();
        if (startDate) {
          params.set("start", startDate);
        }
        if (endDate) {
          params.set("end", endDate);
        }
        const query = params.toString();
        const url = query ? `/api/graph?${query}` : "/api/graph";
        const response = await fetch(url, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Error al consultar el gráfico.");
        }

        const todayGraph = (await response.json()) as {
          data: GraphTableRow[];
        };

        setData(mapGraphTableToPoints(todayGraph.data));
        setShouldFetch(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFetchError("No se pudo cargar el gráfico histórico.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    getGraph();

    return () => controller.abort();
  }, [startDate, endDate, validationError, retryCount, shouldFetch]);

  const displayError = validationError || fetchError;
  const isLoading = loading && !validationError;
  const isBrecha = series === "brecha";
  const isBuy = series === "buy";

  return (
    <Box
      component="section"
      sx={{
        maxWidth: DASHBOARD_MAX_WIDTH,
        mx: "auto",
        px: { xs: 2, sm: 3 },
        pb: 4,
      }}
    >
      <Box
        sx={{
          backgroundColor: SURFACE_COLORS.cardBg,
          border: `1px solid ${SURFACE_COLORS.border}`,
          borderRadius: 3,
          p: { xs: 2, md: 2.5 },
        }}
      >
        <Typography
          variant="h6"
          component="h2"
          sx={{ fontWeight: 600, mb: 1.75, textWrap: "balance" }}
        >
          Evolución histórica
        </Typography>

        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.25,
            mb: displayError ? 1.5 : 2,
          }}
        >
          <ToggleButtonGroup
            value={activePreset}
            exclusive
            onChange={handlePresetChange}
            size="small"
            aria-label="Rango rápido de fechas"
          >
            {GRAPH_RANGE_PRESETS.map((preset) => (
              <ToggleButton key={preset.id} value={preset.id}>
                {preset.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <Box
            sx={{
              width: { xs: "100%", md: "auto" },
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              alignItems: { xs: "stretch", sm: "center" },
              gap: 1.25,
            }}
          >
            <TextField
              id="start-date"
              name="startDate"
              label="Fecha inicial"
              type="date"
              size="small"
              value={startDate}
              onChange={handleStartDateChange}
              error={Boolean(validationError)}
              inputProps={{ max: maxDate || undefined }}
              InputLabelProps={{ shrink: true }}
              sx={{ width: { xs: "100%", sm: 146 } }}
            />
            <TextField
              id="end-date"
              name="endDate"
              label="Fecha final"
              type="date"
              size="small"
              value={endDate}
              onChange={handleEndDateChange}
              error={Boolean(validationError)}
              inputProps={{
                min: startDate || undefined,
                max: maxDate || undefined,
              }}
              InputLabelProps={{ shrink: true }}
              sx={{ width: { xs: "100%", sm: 146 } }}
            />
            <Button
              onClick={handleReset}
              variant="outlined"
              size="small"
              sx={{ height: 40, px: 1.75, whiteSpace: "nowrap" }}
            >
              Restablecer
            </Button>
          </Box>

          <ToggleButtonGroup
            value={series}
            exclusive
            onChange={handleSeriesChange}
            size="small"
            aria-label="Serie del gráfico"
          >
            <ToggleButton value="sell">Venta</ToggleButton>
            <ToggleButton value="buy">Compra</ToggleButton>
            <ToggleButton value="brecha">Brecha %</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {displayError ? (
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: 1.5,
              mb: 1.5,
            }}
          >
            <Typography
              variant="body2"
              role="status"
              aria-live="polite"
              color="error"
            >
              {displayError}
            </Typography>
            {fetchError && !validationError ? (
              <Button variant="outlined" size="small" onClick={handleRetry}>
                Reintentar
              </Button>
            ) : null}
          </Box>
        ) : null}

        <Box
          aria-busy={isLoading}
          sx={{
            position: "relative",
            height: `${CHART_HEIGHT}px`,
            minHeight: `${CHART_HEIGHT}px`,
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
        {data.length > 0 ? (
          <Box
            role="img"
            aria-label={
              isBrecha
                ? "Gráfico histórico de brecha porcentual entre dólar blue y oficial"
                : isBuy
                  ? "Gráfico histórico de cotización de compra del dólar oficial y blue"
                  : "Gráfico histórico de cotización de venta del dólar oficial y blue"
            }
            sx={{ width: "100%", height: `${CHART_HEIGHT}px` }}
          >
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <LineChart
                data={data}
                margin={{ top: 16, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid
                  stroke="rgba(255, 255, 255, 0.14)"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke="#d1d5db"
                  tick={{ fill: "#d1d5db", fontSize: 12 }}
                  minTickGap={32}
                  tickFormatter={(value: string) =>
                    formatAxisDate(value, data.length)
                  }
                />
                <YAxis
                  stroke="#d1d5db"
                  tick={{ fill: "#d1d5db", fontSize: 12 }}
                  width={isBrecha ? 56 : 72}
                  domain={["auto", "auto"]}
                  padding={{ top: 16, bottom: 16 }}
                  tickFormatter={(value: number) =>
                    isBrecha
                      ? `${percentFormatter.format(value)}%`
                      : `$\u00A0${axisCurrencyFormatter.format(value)}`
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
                  labelFormatter={(label) =>
                    formatIsoDateForTooltip(String(label))
                  }
                  formatter={(value, name) => {
                    if (value === null || value === undefined || value === "") {
                      return ["N/D", String(name)];
                    }
                    const numeric =
                      typeof value === "number" ? value : Number(value);
                    if (!Number.isFinite(numeric)) {
                      return ["N/D", String(name)];
                    }
                    if (isBrecha) {
                      return [`${percentFormatter.format(numeric)}%`, String(name)];
                    }
                    return [
                      `$\u00A0${currencyTooltipFormatter.format(numeric)}`,
                      String(name),
                    ];
                  }}
                />
                <Legend wrapperStyle={{ color: "#ffffff", paddingTop: 8 }} />
                {isBrecha ? (
                  <Line
                    type="linear"
                    dataKey="brechaSell"
                    name="Brecha Blue vs. Oficial (%)"
                    stroke="#facc15"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                ) : (
                  <>
                    <Line
                      type="linear"
                      dataKey={isBuy ? "oficialBuy" : "oficialSell"}
                      name={isBuy ? "Oficial compra" : "Oficial venta"}
                      stroke="#4ade80"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="linear"
                      dataKey={isBuy ? "blueBuy" : "blueSell"}
                      name={isBuy ? "Blue compra" : "Blue venta"}
                      stroke="#6ea8fe"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </LineChart>
            </ResponsiveContainer>
          </Box>
        ) : !isLoading ? (
          <Typography variant="body1" sx={{ textAlign: "center", px: 2 }}>
            No hay datos disponibles para el rango seleccionado.
          </Typography>
        ) : null}

        {isLoading ? (
          <Box
            role="status"
            aria-live="polite"
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor:
                data.length > 0 ? "rgba(24, 25, 28, 0.72)" : "transparent",
            }}
          >
            <Typography variant="body1">Cargando gráfico…</Typography>
          </Box>
        ) : null}
        </Box>
      </Box>
    </Box>
  );
}
