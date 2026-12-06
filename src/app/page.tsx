import { Suspense } from "react";
import { io } from "next/cache";
import {
  computePresetDateRange,
  formatArtDate,
  resolveConversionDirection,
  resolveExchange,
  resolveGraphQuotes,
  resolveGraphRangePreset,
  resolveGraphSeries,
} from "@/lib/currency";
import { getInitialDashboardData, resolveGraphRange } from "@/lib/quotes";
import DashboardSkeleton from "./components/dashboard-skeleton";
import Graph from "./components/graph/graph";
import Today from "./components/today/today";

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await io();
  const resolvedParams = await searchParams;
  const todayArt = formatArtDate(new Date());

  const exchange = resolveExchange(firstParam(resolvedParams.exchange));
  const direction = resolveConversionDirection(firstParam(resolvedParams.dir));
  const series = resolveGraphSeries(firstParam(resolvedParams.series));
  const quotes = resolveGraphQuotes(firstParam(resolvedParams.quotes));
  const preset = resolveGraphRangePreset(firstParam(resolvedParams.range));

  let startDate: string | undefined;
  let endDate: string | undefined;
  let initialStartInput = "";
  let initialEndInput = "";

  if (preset) {
    const presetRange = computePresetDateRange(preset, todayArt);
    startDate = presetRange.startDate;
    endDate = presetRange.endDate;
    initialStartInput = presetRange.startDate;
    initialEndInput = presetRange.endDate;
  } else {
    const rawStart = firstParam(resolvedParams.start);
    const rawEnd = firstParam(resolvedParams.end);
    const validatedRange = resolveGraphRange(rawStart, rawEnd, todayArt);
    if (validatedRange.ok) {
      startDate = validatedRange.startDate;
      endDate = validatedRange.endDate;
      initialStartInput = validatedRange.startDate ?? "";
      initialEndInput = rawEnd ? validatedRange.endDate : "";
    }
  }

  const { todayRates, graphPoints } = await getInitialDashboardData({
    todayArt,
    exchange,
    startDate,
    endDate,
  });

  return (
    <>
      <Today
        initialData={todayRates ?? undefined}
        initialExchange={exchange}
        initialDirection={direction}
      />
      <Graph
        initialData={graphPoints ?? undefined}
        initialStartDate={initialStartInput}
        initialEndDate={initialEndInput}
        initialPreset={preset}
        initialSeries={series}
        initialQuotes={quotes}
      />
    </>
  );
}

export default function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <main>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
