"use client";

import dynamic from "next/dynamic";
import { track } from "@vercel/analytics";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Box,
  Button,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import {
  DEFAULT_GRAPH_QUOTES,
  GRAPH_QUOTE_OPTIONS,
  GRAPH_RANGE_PRESETS,
  type GraphPoint,
  type GraphQuoteId,
  type GraphRangePreset,
  type GraphSeries,
  type GraphTableRow,
  computePresetDateRange,
  formatArtDate,
  mapGraphTableToPoints,
} from "@/lib/currency";
import { DASHBOARD_MAX_WIDTH, SURFACE_COLORS } from "@/lib/layout";
import { updatePreferencesCookie } from "@/lib/preferences";

const HistoricalChart = dynamic(() => import("./historical-chart"), {
  ssr: false,
});

const CHART_HEIGHT = 360;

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

function formatSpanishList(items: string[]): string {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return items[0] ?? "";
  }
  if (items.length === 2) {
    return `${items[0]} y ${items[1]}`;
  }
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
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
  initialQuotes?: GraphQuoteId[];
}

export default function Graph({
  initialData,
  initialStartDate = "",
  initialEndDate = "",
  initialPreset = null,
  initialSeries = "sell",
  initialQuotes = [...DEFAULT_GRAPH_QUOTES],
}: GraphProps) {
  const [data, setData] = useState<GraphPoint[]>(initialData ?? []);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [activePreset, setActivePreset] = useState<GraphRangePreset | null>(
    initialPreset
  );
  const [series, setSeries] = useState<GraphSeries>(initialSeries);
  const [selectedQuotes, setSelectedQuotes] =
    useState<GraphQuoteId[]>(initialQuotes);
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
    updatePreferencesCookie({ range: null });
  };

  const handleEndDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextEnd = event.target.value;
    setActivePreset(null);
    setEndDate(nextEnd);
    setShouldFetch(true);
    updatePreferencesCookie({ range: null });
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
    updatePreferencesCookie({ range: nextPreset });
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
    updatePreferencesCookie({ series: nextSeries });
  };

  const handleQuotesChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextQuotes: GraphQuoteId[]
  ) => {
    if (!nextQuotes || nextQuotes.length === 0) {
      return;
    }
    const nextSet = new Set(nextQuotes);
    const ordered = GRAPH_QUOTE_OPTIONS.map((option) => option.id).filter(
      (id) => nextSet.has(id)
    );
    track("graph_quotes_change", { quotes: ordered.join(",") });
    setSelectedQuotes(ordered);
    updatePreferencesCookie({ quotes: ordered });
  };

  const handleReset = () => {
    const hadDates =
      startDate !== "" || endDate !== "" || activePreset !== null;
    setActivePreset(null);
    setStartDate("");
    setEndDate("");
    setFetchError("");
    updatePreferencesCookie({ range: null });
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
          points?: GraphPoint[];
        };

        setData(todayGraph.points ?? mapGraphTableToPoints(todayGraph.data));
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

  const showOficial = selectedQuotes.includes("oficial");
  const showBlue = selectedQuotes.includes("blue");
  const showCrypto = selectedQuotes.includes("crypto");
  const showMep = selectedQuotes.includes("mep");

  const hasCryptoPoints = useMemo(
    () =>
      !isBrecha && showCrypto
        ? data.some((point) =>
            isBuy ? point.cryptoBuy !== null : point.cryptoSell !== null
          )
        : true,
    [data, isBrecha, isBuy, showCrypto]
  );

  const hasMepPoints = useMemo(
    () =>
      !isBrecha && showMep
        ? data.some((point) =>
            isBuy ? point.mepBuy !== null : point.mepSell !== null
          )
        : true,
    [data, isBrecha, isBuy, showMep]
  );

  const chartData = useMemo(
    () =>
      data.filter((point) => {
        if (isBrecha) {
          return point.brechaSell !== null;
        }
        return (
          (showOficial &&
            (isBuy ? point.oficialBuy !== null : point.oficialSell !== null)) ||
          (showBlue &&
            (isBuy ? point.blueBuy !== null : point.blueSell !== null)) ||
          (showCrypto &&
            (isBuy ? point.cryptoBuy !== null : point.cryptoSell !== null)) ||
          (showMep &&
            (isBuy ? point.mepBuy !== null : point.mepSell !== null))
        );
      }),
    [data, isBrecha, isBuy, showBlue, showCrypto, showMep, showOficial]
  );

  const activeQuoteLabels = GRAPH_QUOTE_OPTIONS.filter((option) =>
    selectedQuotes.includes(option.id)
  ).map((option) => option.label.toLowerCase());

  const chartAriaLabel = isBrecha
    ? "Gráfico histórico de brecha porcentual entre dólar blue y oficial"
    : `Gráfico histórico de cotización de ${isBuy ? "compra" : "venta"} del dólar ${formatSpanishList(activeQuoteLabels)}`;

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

        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            minHeight: 36,
            mb: displayError ? 1.5 : 2,
          }}
        >
          {isBrecha ? (
            <Typography
              variant="caption"
              sx={{ color: "text.secondary", fontWeight: 500 }}
            >
              Brecha porcentual: Blue vs. Oficial
            </Typography>
          ) : (
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 1,
              }}
            >
              <Typography
                variant="caption"
                sx={{ color: "text.secondary", fontWeight: 500 }}
              >
                Cotizaciones:
              </Typography>
              <ToggleButtonGroup
                value={selectedQuotes}
                onChange={handleQuotesChange}
                size="small"
                aria-label="Cotizaciones visibles en el gráfico"
              >
                {GRAPH_QUOTE_OPTIONS.map((option) => (
                  <ToggleButton
                    key={option.id}
                    value={option.id}
                    sx={{ gap: 0.75, px: 1.25 }}
                  >
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        backgroundColor: option.color,
                        flexShrink: 0,
                      }}
                    />
                    <span>{option.label}</span>
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          )}

          {!isBrecha &&
          !isLoading &&
          data.length > 0 &&
          ((showCrypto && !hasCryptoPoints) || (showMep && !hasMepPoints)) ? (
            <Typography
              variant="caption"
              role="status"
              aria-live="polite"
              sx={{ color: "text.secondary" }}
            >
              Sin datos históricos de{" "}
              {formatSpanishList([
                ...(showCrypto && !hasCryptoPoints ? ["Cripto"] : []),
                ...(showMep && !hasMepPoints ? ["MEP"] : []),
              ])}{" "}
              para este rango.
            </Typography>
          ) : null}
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
        {chartData.length > 0 ? (
          <Box
            role="img"
            aria-label={chartAriaLabel}
            sx={{ width: "100%", height: `${CHART_HEIGHT}px` }}
          >
            <HistoricalChart
              data={chartData}
              height={CHART_HEIGHT}
              isBrecha={isBrecha}
              isBuy={isBuy}
              selectedQuotes={selectedQuotes}
            />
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
                chartData.length > 0 ? "rgba(24, 25, 28, 0.72)" : "transparent",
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
