import { NextResponse, connection } from "next/server";
import { logApiError, serializeError } from "@/lib/currency";
import { TODAY_CACHE_CONTROL } from "@/lib/quotes";
import { getShareCardData, renderShareCardImage } from "@/lib/share-card";

export async function GET() {
  await connection();

  try {
    const result = await getShareCardData("/api/share-card");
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
