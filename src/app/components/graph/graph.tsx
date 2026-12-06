"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Chart } from "react-google-charts";
import { Box, Button, TextField, Typography } from "@mui/material";
import {
  type GraphPoint,
  type GraphTableRow,
  formatArtDate,
  mapGraphTableToPoints,
} from "@/lib/currency";

const CHART_HEIGHT = 400;

function parseLocalMidday(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00`);
}

function generateTicks(rows: GraphPoint[], maxTicks: number): Date[] {
  if (rows.length === 0) {
    return [];
  }
  const timestamps = rows.map((row) => parseLocalMidday(row.date).getTime());
  const minTs = Math.min(...timestamps);
  const maxTs = Math.max(...timestamps);

  if (rows.length === 1 || minTs === maxTs) {
    return [new Date(minTs)];
  }

  const tickCount = Math.min(maxTicks, rows.length);
  const interval = (maxTs - minTs) / (tickCount - 1);
  const ticks: Date[] = [];

  for (let i = 0; i < tickCount; i++) {
    ticks.push(new Date(minTs + interval * i));
  }

  return ticks;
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
}

export default function Graph({ initialData }: GraphProps) {
  const [data, setData] = useState<GraphPoint[]>(initialData ?? []);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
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
    setStartDate(event.target.value);
    setShouldFetch(true);
  };

  const handleEndDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setEndDate(event.target.value);
    setShouldFetch(true);
  };

  const handleReset = () => {
    const hadDates = startDate !== "" || endDate !== "";
    setStartDate("");
    setEndDate("");
    setFetchError("");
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

  const format = useMemo(() => {
    if (data.length > 365) {
      return "yyyy";
    }
    if (data.length > 30) {
      return "MM/yyyy";
    }
    return "dd/MM/yyyy";
  }, [data.length]);

  const ticks = useMemo(() => generateTicks(data, 7), [data]);

  const chartData = useMemo(
    () => [
      ["Fecha", "Valor oficial", "Valor blue"],
      ...data.map((row) => [
        parseLocalMidday(row.date),
        row.oficialSell,
        row.blueSell,
      ]),
    ],
    [data]
  );

  const options = useMemo(
    () => ({
      title: "Evolución del dólar",
      titleTextStyle: {
        color: "white",
      },
      hAxis: {
        ticks,
        format,
        textStyle: {
          color: "white",
        },
        gridlines: {
          color: "none",
        },
      },
      vAxis: {
        textStyle: {
          color: "white",
        },
        gridlines: {
          color: "rgba(255, 255, 255, 0.14)",
        },
        minorGridlines: {
          color: "transparent",
        },
      },
      legend: {
        position: "bottom",
        textStyle: {
          color: "white",
        },
      },
      colors: ["#4ade80", "#6ea8fe"],
      backgroundColor: "#212121",
    }),
    [ticks, format]
  );

  const displayError = validationError || fetchError;
  const isLoading = loading && !validationError;

  return (
    <Box component="section" sx={{ px: 2 }}>
      <Typography variant="h5" component="h2" sx={{ fontWeight: 500 }}>
        Evolución histórica
      </Typography>
      <Box
        sx={{
          marginTop: 2,
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-evenly",
          alignItems: { sm: "center" },
          gap: 2,
        }}
      >
        <TextField
          id="start-date"
          name="startDate"
          label="Fecha inicial"
          type="date"
          value={startDate}
          onChange={handleStartDateChange}
          error={Boolean(validationError)}
          inputProps={{ max: maxDate || undefined }}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          id="end-date"
          name="endDate"
          label="Fecha final"
          type="date"
          value={endDate}
          onChange={handleEndDateChange}
          error={Boolean(validationError)}
          inputProps={{
            min: startDate || undefined,
            max: maxDate || undefined,
          }}
          InputLabelProps={{ shrink: true }}
        />

        <Button onClick={handleReset} variant="contained">
          Restablecer
        </Button>
      </Box>

      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: 1.5,
          marginTop: 1.5,
          minHeight: 32,
        }}
      >
        {displayError ? (
          <Typography
            variant="body2"
            role="status"
            aria-live="polite"
            color="error"
          >
            {displayError}
          </Typography>
        ) : null}
        {fetchError && !validationError ? (
          <Button variant="outlined" size="small" onClick={handleRetry}>
            Reintentar
          </Button>
        ) : null}
      </Box>

      <Box
        aria-busy={isLoading}
        sx={{
          position: "relative",
          height: `${CHART_HEIGHT}px`,
          minHeight: `${CHART_HEIGHT}px`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {data.length > 0 ? (
          <Box sx={{ width: "100%", height: `${CHART_HEIGHT}px` }}>
            <Chart
              chartType="LineChart"
              loader={
                <Box
                  sx={{
                    height: `${CHART_HEIGHT}px`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  Cargando gráfico…
                </Box>
              }
              data={chartData}
              options={options}
              width="100%"
              height={`${CHART_HEIGHT}px`}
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
                data.length > 0 ? "rgba(33, 33, 33, 0.72)" : "transparent",
            }}
          >
            <Typography variant="body1">Cargando gráfico…</Typography>
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
