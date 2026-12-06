import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_EXCHANGES,
  type BluelyticsLatestResponse,
  type CriptoYaResponse,
  type EvolutionEntry,
  UPSTREAM_TIMEOUT_MS,
  formatArtDate,
  formatUtcDate,
  isValidIsoDate,
  isWeekdayUtc,
  logApiError,
  parseUtcDate,
  serializeError,
} from "@/lib/currency";

type DataRow = [string, number, number, number, number, number, number];

const GRAPH_CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=600";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ pars: string[] }> }
) {
  const { pars } = await context.params;

  const rawStart = pars[0];
  const rawEnd = pars[1];
  const rawExchange = pars[2];

  if (rawStart && rawStart !== "n" && !isValidIsoDate(rawStart)) {
    return NextResponse.json(
      { error: "Formato de fecha inicial inválido." },
      { status: 400 }
    );
  }

  if (rawEnd && rawEnd !== "n" && !isValidIsoDate(rawEnd)) {
    return NextResponse.json(
      { error: "Formato de fecha final inválido." },
      { status: 400 }
    );
  }

  const todayArt = formatArtDate(new Date());
  const startDate = rawStart && rawStart !== "n" ? rawStart : undefined;
  const endDate = rawEnd && rawEnd !== "n" ? rawEnd : todayArt;

  if (startDate && startDate > endDate) {
    return NextResponse.json(
      { error: "La fecha inicial debe ser anterior o igual a la fecha final." },
      { status: 400 }
    );
  }

  const exchange =
    rawExchange && ALLOWED_EXCHANGES.has(rawExchange) ? rawExchange : undefined;
  const isEndToday = endDate === todayArt;

  try {
    const historicPromise = fetch(
      "https://api.bluelytics.com.ar/v2/evolution.json",
      {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }
    );

    const todayPromise =
      !startDate && isEndToday
        ? fetch("https://api.bluelytics.com.ar/v2/latest", {
            next: { revalidate: 60 },
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          })
        : Promise.resolve(null);

    const criptoPromise =
      !startDate && isEndToday && exchange
        ? fetch(`https://criptoya.com/api/${exchange}/usdt/ars/0.1`, {
            next: { revalidate: 60 },
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          })
        : Promise.resolve(null);

    const [historicResult, todayResult, criptoResult] =
      await Promise.allSettled([historicPromise, todayPromise, criptoPromise]);

    const historicRes =
      historicResult.status === "fulfilled" ? historicResult.value : null;
    const todayRes =
      todayResult.status === "fulfilled" ? todayResult.value : null;
    const criptoRes =
      criptoResult.status === "fulfilled" ? criptoResult.value : null;

    if (
      !historicRes ||
      !historicRes.ok ||
      (!startDate && isEndToday && (!todayRes || !todayRes.ok))
    ) {
      logApiError("/api/graph", "Failed to fetch Bluelytics historical data", {
        startDate: startDate ?? null,
        endDate,
        historicStatus: historicRes?.status ?? null,
        historicError:
          historicResult.status === "rejected"
            ? serializeError(historicResult.reason)
            : undefined,
        todayStatus: todayRes?.status ?? null,
        todayError:
          todayResult.status === "rejected"
            ? serializeError(todayResult.reason)
            : undefined,
      });
      return NextResponse.json(
        { error: "No se pudo obtener el histórico de cotizaciones." },
        { status: 502 }
      );
    }

    const [historicValue, todayValue] = await Promise.all([
      historicRes.json() as Promise<EvolutionEntry[]>,
      todayRes ? (todayRes.json() as Promise<BluelyticsLatestResponse>) : null,
    ]);

    let todayCriptoValue: CriptoYaResponse | null = null;
    if (criptoRes && criptoRes.ok) {
      try {
        todayCriptoValue = (await criptoRes.json()) as CriptoYaResponse;
      } catch (error) {
        logApiError("/api/graph", "Failed to parse CriptoYa response", {
          exchange,
          error: serializeError(error),
        });
        todayCriptoValue = null;
      }
    } else if (!startDate && isEndToday && exchange) {
      logApiError("/api/graph", "Failed to fetch CriptoYa quotes", {
        exchange,
        status: criptoRes?.status ?? null,
        error:
          criptoResult.status === "rejected"
            ? serializeError(criptoResult.reason)
            : undefined,
      });
    }

    const historicByDate = new Map<
      string,
      { Oficial?: EvolutionEntry; Blue?: EvolutionEntry }
    >();

    for (const entry of historicValue) {
      let bySource = historicByDate.get(entry.date);
      if (!bySource) {
        bySource = {};
        historicByDate.set(entry.date, bySource);
      }
      if (entry.source === "Oficial") {
        bySource.Oficial = entry;
      } else if (entry.source === "Blue") {
        bySource.Blue = entry;
      }
    }

    const rows: DataRow[] = [];

    if (startDate) {
      const matchingDates = Array.from(historicByDate.keys())
        .filter(
          (date) =>
            date >= startDate &&
            date <= endDate &&
            isValidIsoDate(date) &&
            isWeekdayUtc(parseUtcDate(date))
        )
        .sort();

      for (const day of matchingDates) {
        const dayQuotes = historicByDate.get(day);
        if (dayQuotes?.Oficial && dayQuotes?.Blue) {
          rows.push([
            day,
            dayQuotes.Oficial.value_sell,
            dayQuotes.Oficial.value_buy,
            dayQuotes.Blue.value_sell,
            dayQuotes.Blue.value_buy,
            0,
            0,
          ]);
        }
      }
    } else {
      const cursor = parseUtcDate(endDate);
      let weekdaysFound = 0;
      let iterations = 0;

      if (isEndToday) {
        if (todayValue?.oficial && todayValue?.blue) {
          rows.push([
            todayArt,
            todayValue.oficial.value_sell,
            todayValue.oficial.value_buy,
            todayValue.blue.value_sell,
            todayValue.blue.value_buy,
            Number(todayCriptoValue?.ask ?? 0) || 0,
            Number(todayCriptoValue?.bid ?? 0) || 0,
          ]);
        }
      } else if (isWeekdayUtc(cursor)) {
        weekdaysFound++;
        const dayQuotes = historicByDate.get(endDate);
        if (dayQuotes?.Oficial && dayQuotes?.Blue) {
          rows.push([
            endDate,
            dayQuotes.Oficial.value_sell,
            dayQuotes.Oficial.value_buy,
            dayQuotes.Blue.value_sell,
            dayQuotes.Blue.value_buy,
            0,
            0,
          ]);
        }
      }

      while (weekdaysFound < 30 && iterations < 90) {
        cursor.setUTCDate(cursor.getUTCDate() - 1);
        iterations++;

        if (!isWeekdayUtc(cursor)) {
          continue;
        }

        weekdaysFound++;
        const day = formatUtcDate(cursor);
        const dayQuotes = historicByDate.get(day);
        if (dayQuotes?.Oficial && dayQuotes?.Blue) {
          rows.push([
            day,
            dayQuotes.Oficial.value_sell,
            dayQuotes.Oficial.value_buy,
            dayQuotes.Blue.value_sell,
            dayQuotes.Blue.value_buy,
            0,
            0,
          ]);
        }
      }

      rows.reverse();
    }

    const data: (string[] | DataRow)[] = [
      ["Fecha", "Valor oficial", "Valor blue"],
      ...rows,
    ];

    return NextResponse.json(
      { data },
      {
        headers: {
          "Cache-Control": GRAPH_CACHE_CONTROL,
        },
      }
    );
  } catch (error) {
    logApiError(
      "/api/graph",
      "Unexpected error while processing historical graph",
      {
        startDate: startDate ?? null,
        endDate,
        exchange: exchange ?? null,
        error: serializeError(error),
      }
    );
    return NextResponse.json(
      { error: "Error inesperado al procesar el gráfico histórico." },
      { status: 502 }
    );
  }
}
