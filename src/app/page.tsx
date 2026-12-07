import { Suspense } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { computePresetDateRange, formatArtDate } from "@/lib/currency";
import {
  PREFERENCES_COOKIE_NAME,
  parsePreferencesCookie,
} from "@/lib/preferences";
import { getInitialDashboardData } from "@/lib/quotes";
import DashboardSkeleton from "./components/dashboard-skeleton";
import Footer from "./components/footer/footer";
import Graph from "./components/graph/graph";
import Today from "./components/today/today";

async function DashboardContent() {
  await io();
  const cookieStore = await cookies();
  const preferences = parsePreferencesCookie(
    cookieStore.get(PREFERENCES_COOKIE_NAME)?.value
  );
  const todayArt = formatArtDate(new Date());

  let startDate: string | undefined;
  let endDate: string | undefined;
  let initialStartInput = "";
  let initialEndInput = "";

  if (preferences.range) {
    const presetRange = computePresetDateRange(preferences.range, todayArt);
    startDate = presetRange.startDate;
    endDate = presetRange.endDate;
    initialStartInput = presetRange.startDate;
    initialEndInput = presetRange.endDate;
  }

  const { todayRates, graphPoints } = await getInitialDashboardData({
    todayArt,
    exchange: preferences.exchange,
    startDate,
    endDate,
  });

  return (
    <>
      <Today
        initialData={todayRates ?? undefined}
        initialExchange={preferences.exchange}
        initialDirection={preferences.dir}
      />
      <Graph
        initialData={graphPoints ?? undefined}
        initialStartDate={initialStartInput}
        initialEndDate={initialEndInput}
        initialPreset={preferences.range}
        initialSeries={preferences.series}
        initialQuotes={preferences.quotes}
      />
    </>
  );
}

export default function Home() {
  return (
    <>
      <main>
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
