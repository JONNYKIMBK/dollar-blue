import { NextRequest, NextResponse } from "next/server";
import { TODAY_CACHE_CONTROL, getTodayRates } from "@/lib/quotes";

export async function GET(request: NextRequest) {
  const result = await getTodayRates(
    request.nextUrl.searchParams.get("exchange"),
    "/api/today"
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json(result.data, {
    headers: {
      "Cache-Control": TODAY_CACHE_CONTROL,
    },
  });
}
