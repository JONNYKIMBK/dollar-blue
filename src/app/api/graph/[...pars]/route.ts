import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_EXCHANGES,
  type BluelyticsLatestResponse,
  type CriptoYaResponse,
  type EvolutionEntry,
  formatUtcDate,
  isValidIsoDate,
  isWeekdayUtc,
  parseUtcDate,
} from "@/lib/currency";

type DataRow = [string, number, number, number, number, number, number];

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

  const startDate = rawStart && rawStart !== "n" ? rawStart : undefined;
  const endDate =
    rawEnd && rawEnd !== "n" ? rawEnd : formatUtcDate(new Date());

  if (startDate && startDate > endDate) {
    return NextResponse.json(
      { error: "La fecha inicial debe ser anterior o igual a la fecha final." },
      { status: 400 }
    );
  }

  const exchange =
    rawExchange && ALLOWED_EXCHANGES.has(rawExchange) ? rawExchange : undefined;

  try {
    const historicPromise = fetch(
      "https://api.bluelytics.com.ar/v2/evolution.json",
      { next: { revalidate: 300 } }
    );

    const todayPromise = startDate
      ? null
      : fetch("https://api.bluelytics.com.ar/v2/latest", {
          next: { revalidate: 60 },
        });

    const criptoPromise =
      !startDate && exchange
        ? fetch(`https://criptoya.com/api/${exchange}/usdt/ars/0.1`, {
            next: { revalidate: 60 },
          })
        : null;

    const [historicRes, todayRes, criptoRes] = await Promise.all([
      historicPromise,
      todayPromise,
      criptoPromise,
    ]);

    if (!historicRes.ok || (todayRes && !todayRes.ok)) {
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
      } catch {
        todayCriptoValue = null;
      }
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
      const now = new Date();
      const todayStr = formatUtcDate(now);

      if (todayValue?.oficial && todayValue?.blue) {
        rows.push([
          todayStr,
          todayValue.oficial.value_sell,
          todayValue.oficial.value_buy,
          todayValue.blue.value_sell,
          todayValue.blue.value_buy,
          Number(todayCriptoValue?.ask ?? 0) || 0,
          Number(todayCriptoValue?.bid ?? 0) || 0,
        ]);
      }

      const cursor = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
      );
      let weekdaysFound = 0;
      let iterations = 0;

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
    }

    const data: (string[] | DataRow)[] = [
      ["Fecha", "Valor oficial", "Valor blue"],
      ...rows,
    ];

    return NextResponse.json({ data });
  } catch {
    return NextResponse.json(
      { error: "Error inesperado al procesar el gráfico histórico." },
      { status: 502 }
    );
  }
}
