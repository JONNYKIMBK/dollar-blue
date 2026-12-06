import { NextRequest, NextResponse } from "next/server";
import {
  GRAPH_CACHE_CONTROL,
  getHistoricalSeries,
  resolveGraphRange,
} from "@/lib/quotes";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const range = resolveGraphRange(
    searchParams.get("start"),
    searchParams.get("end")
  );

  if (!range.ok) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  const result = await getHistoricalSeries({
    startDate: range.startDate,
    endDate: range.endDate,
    todayArt: range.todayArt,
    exchange: searchParams.get("exchange") ?? undefined,
    logRoute: "/api/graph",
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json(
    { data: result.data.data, points: result.data.points },
    {
      headers: {
        "Cache-Control": GRAPH_CACHE_CONTROL,
      },
    }
  );
}
