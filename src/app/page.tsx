import { Suspense } from "react";
import { io } from "next/cache";
import { formatArtDate } from "@/lib/currency";
import { getInitialDashboardData } from "@/lib/quotes";
import DashboardSkeleton from "./components/dashboard-skeleton";
import Graph from "./components/graph/graph";
import Today from "./components/today/today";

async function DashboardContent() {
  await io();
  const todayArt = formatArtDate(new Date());
  const { todayRates, graphPoints } = await getInitialDashboardData(todayArt);

  return (
    <>
      <Today initialData={todayRates ?? undefined} />
      <Graph initialData={graphPoints ?? undefined} />
    </>
  );
}

export default function Home() {
  return (
    <main>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}
