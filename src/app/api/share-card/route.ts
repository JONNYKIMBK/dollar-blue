import { type NextRequest, NextResponse, connection } from "next/server";
import { ALLOWED_EXCHANGES, logApiError, serializeError } from "@/lib/currency";
import { TODAY_CACHE_CONTROL } from "@/lib/quotes";
import { getShareCardData, renderShareCardImage } from "@/lib/share-card";

export async function GET(request: NextRequest) {
  await connection();

  const rawExchange = request.nextUrl.searchParams.get("exchange");
  if (rawExchange && !ALLOWED_EXCHANGES.has(rawExchange)) {
    return NextResponse.json(
      { error: "Exchange inválido." },
      { status: 400 }
    );
  }

  try {
    const result = await getShareCardData("/api/share-card", rawExchange);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    return renderShareCardImage(result.data, {
      "Cache-Control": TODAY_CACHE_CONTROL,
    });
  } catch (error) {
    logApiError("/api/share-card", "Failed to render share card PNG", {
      error: serializeError(error),
    });
    return NextResponse.json(
      { error: "No se pudo generar la tarjeta de cotizaciones." },
      { status: 500 }
    );
  }
}
