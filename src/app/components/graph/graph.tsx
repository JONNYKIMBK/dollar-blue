"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Chart } from "react-google-charts";
import { Box, Button, TextField, Typography } from "@mui/material";

type ApiDataRow = [string, number, number, number, number, number?, number?];

interface DataRow {
  date: string;
  value1: number;
  value2: number;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalMidday(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00`);
}

function generateTicks(rows: DataRow[], maxTicks: number): Date[] {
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

const subscribeNoop = () => () => {};
const getEmptySnapshot = () => "";

export default function Graph() {
  const [data, setData] = useState<DataRow[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [validationError, setValidationError] = useState("");
  const [fetchError, setFetchError] = useState("");

  const maxDate = useSyncExternalStore(
    subscribeNoop,
    getLocalTodayIso,
    getEmptySnapshot
  );

  const handleStartDateChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const newStartDate = event.target.value;
    if (!newStartDate) {
      setStartDate("");
      setValidationError("");
      return;
    }

    const todayIso = getLocalTodayIso();
    if (newStartDate <= todayIso && (!endDate || newStartDate <= endDate)) {
      setStartDate(newStartDate);
      setValidationError("");
    } else {
      setStartDate("");
      setValidationError(
        "La fecha inicial debe ser igual o anterior a hoy y a la fecha final."
      );
    }
  };

  const handleEndDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newEndDate = event.target.value;
    if (!newEndDate) {
      setEndDate("");
      setValidationError("");
      return;
    }

    const todayIso = getLocalTodayIso();
    if (newEndDate <= todayIso && (!startDate || newEndDate >= startDate)) {
      setEndDate(newEndDate);
      setValidationError("");
    } else {
      setEndDate("");
      setValidationError(
        "La fecha final debe ser igual o anterior a hoy y posterior a la fecha inicial."
      );
    }
  };

  const handleReset = () => {
    setStartDate("");
    setEndDate("");
    setValidationError("");
    setFetchError("");
  };

  useEffect(() => {
    const controller = new AbortController();

    const getGraph = async () => {
      setLoading(true);
      setFetchError("");

      try {
        const startParam = startDate || "n";
        const endParam = endDate || "n";
        let response = await fetch(`/api/graph/${startParam}/${endParam}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Error al consultar el gráfico.");
        }

        let todayGraph = (await response.json()) as { data: ApiDataRow[] };

        if (todayGraph.data.length <= 1 && (startDate || endDate)) {
          response = await fetch("/api/graph/n/n", {
            signal: controller.signal,
          });
          if (!response.ok) {
            throw new Error("Error al consultar el gráfico.");
          }
          todayGraph = (await response.json()) as { data: ApiDataRow[] };
        }

        const mappedData: DataRow[] = todayGraph.data
          .slice(1)
          .map((row) => ({
            date: row[0],
            value1: row[1],
            value2: row[3],
          }));

        setData(mappedData);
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
  }, [startDate, endDate]);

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
      ["Date", "Official Value", "Blue Value"],
      ...data.map((row) => [
        parseLocalMidday(row.date),
        row.value1,
        row.value2,
      ]),
    ],
    [data]
  );

  const options = useMemo(
    () => ({
      title: "Dollar",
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
          color: "white",
        },
      },
      legend: {
        position: "bottom",
        textStyle: {
          color: "white",
        },
      },
      colors: ["#00ff00", "#4169e1"],
      backgroundColor: "#212121",
    }),
    [ticks, format]
  );

  const displayError = validationError || fetchError;

  return (
    <Box sx={{ backgroundColor: "#212121" }}>
      <Typography variant="h5" sx={{ color: "white", marginLeft: 1 }}>
        Graph:
      </Typography>
      <Box
        sx={{
          marginTop: 2,
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-evenly",
          alignItems: { sm: "center" },
        }}
      >
        <TextField
          id="start-date"
          name="startDate"
          label="Start Date"
          type="date"
          value={startDate}
          onChange={handleStartDateChange}
          inputProps={{ max: maxDate || undefined }}
          InputLabelProps={{
            shrink: true,
            style: { color: "white" },
          }}
          InputProps={{
            style: { color: "white" },
          }}
          sx={{ "& fieldset": { borderColor: "white" }, marginBottom: 2 }}
        />
        <TextField
          id="end-date"
          name="endDate"
          label="End Date"
          type="date"
          value={endDate}
          onChange={handleEndDateChange}
          inputProps={{
            min: startDate || undefined,
            max: maxDate || undefined,
          }}
          InputLabelProps={{
            shrink: true,
            style: { color: "white" },
          }}
          InputProps={{
            style: { color: "white" },
          }}
          sx={{ "& fieldset": { borderColor: "white" }, marginBottom: 2 }}
        />

        <Button
          onClick={handleReset}
          variant="contained"
          sx={{ marginBottom: 2 }}
        >
          Reset
        </Button>
      </Box>

      <Box sx={{ display: "flex", justifyContent: "center", marginTop: 1 }}>
        {displayError ? (
          <Typography
            variant="body1"
            role="status"
            aria-live="polite"
            sx={{ color: "#ff6b6b" }}
          >
            {displayError}
          </Typography>
        ) : null}
      </Box>

      {loading && data.length === 0 ? (
        <Typography
          variant="body1"
          aria-live="polite"
          sx={{ color: "white", textAlign: "center", py: 6 }}
        >
          Cargando gráfico…
        </Typography>
      ) : data.length > 0 ? (
        <Chart
          chartType="LineChart"
          loader={<div>Cargando gráfico…</div>}
          data={chartData}
          options={options}
          width="100%"
          height="400px"
        />
      ) : (
        <Typography
          variant="body1"
          sx={{ color: "white", textAlign: "center", py: 6 }}
        >
          No hay datos disponibles para el rango seleccionado.
        </Typography>
      )}
    </Box>
  );
}
