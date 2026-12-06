import { NextRequest, NextResponse } from "next/server";
import {
  GRAPH_CACHE_CONTROL,
  getHistoricalRates,
  resolveGraphRange,
} from "@/lib/quotes";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ pars: string[] }> }
) {
  const { pars } = await context.params;
  const range = resolveGraphRange(pars[0], pars[1], undefined, true);

  if (!range.ok) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  const result = await getHistoricalRates({
    startDate: range.startDate,
    endDate: range.endDate,
    todayArt: range.todayArt,
    exchange: pars[2],
    logRoute: "/api/graph/[...pars]",
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json(
    { data: result.data },
    {
      headers: {
        "Cache-Control": GRAPH_CACHE_CONTROL,
      },
    }
  );
}
