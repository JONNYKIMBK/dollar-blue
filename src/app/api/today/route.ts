import { NextRequest, NextResponse } from "next/server";
import {
  type BluelyticsLatestResponse,
  type CriptoYaResponse,
  UPSTREAM_TIMEOUT_MS,
  logApiError,
  resolveExchange,
  serializeError,
} from "@/lib/currency";

const TODAY_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

export async function GET(request: NextRequest) {
  const exchange = resolveExchange(
    request.nextUrl.searchParams.get("exchange")
  );

  try {
    const [bluelyticsResult, criptoResult] = await Promise.allSettled([
      fetch("https://api.bluelytics.com.ar/v2/latest", {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }),
      fetch(`https://criptoya.com/api/${exchange}/usdt/ars/0.1`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      }),
    ]);

    if (
      bluelyticsResult.status !== "fulfilled" ||
      !bluelyticsResult.value.ok
    ) {
      logApiError("/api/today", "Failed to fetch Bluelytics latest quotes", {
        exchange,
        status:
          bluelyticsResult.status === "fulfilled"
            ? bluelyticsResult.value.status
            : null,
        error:
          bluelyticsResult.status === "rejected"
            ? serializeError(bluelyticsResult.reason)
            : undefined,
      });
      return NextResponse.json(
        { error: "No se pudo obtener la cotización oficial y blue." },
        { status: 502 }
      );
    }

    const todayData =
      (await bluelyticsResult.value.json()) as BluelyticsLatestResponse;

    const oficialSell = Number(todayData.oficial?.value_sell);
    const oficialBuy = Number(todayData.oficial?.value_buy);
    const blueSell = Number(todayData.blue?.value_sell);
    const blueBuy = Number(todayData.blue?.value_buy);

    if (
      !Number.isFinite(oficialSell) ||
      !Number.isFinite(oficialBuy) ||
      !Number.isFinite(blueSell) ||
      !Number.isFinite(blueBuy)
    ) {
      logApiError("/api/today", "Invalid numeric payload from Bluelytics", {
        exchange,
      });
      return NextResponse.json(
        { error: "Respuesta inválida del proveedor de cotizaciones." },
        { status: 502 }
      );
    }

    let cryptoSell = 0;
    let cryptoBuy = 0;
    let cryptoAvailable = false;

    if (criptoResult.status === "fulfilled" && criptoResult.value.ok) {
      try {
        const criptoData =
          (await criptoResult.value.json()) as CriptoYaResponse;
        const ask = Number(criptoData.ask);
        const bid = Number(criptoData.bid);
        if (Number.isFinite(ask) && Number.isFinite(bid)) {
          cryptoSell = ask;
          cryptoBuy = bid;
          cryptoAvailable = true;
        }
      } catch (error) {
        logApiError("/api/today", "Failed to parse CriptoYa response", {
          exchange,
          error: serializeError(error),
        });
        cryptoAvailable = false;
      }
    } else {
      logApiError("/api/today", "Failed to fetch CriptoYa quotes", {
        exchange,
        status:
          criptoResult.status === "fulfilled"
            ? criptoResult.value.status
            : null,
        error:
          criptoResult.status === "rejected"
            ? serializeError(criptoResult.reason)
            : undefined,
      });
    }

    return NextResponse.json(
      {
        oficial: {
          value_sell: oficialSell,
          value_buy: oficialBuy,
        },
        blue: {
          value_sell: blueSell,
          value_buy: blueBuy,
        },
        crypto: {
          value_sell: cryptoSell,
          value_buy: cryptoBuy,
        },
        exchange,
        cryptoAvailable,
        lastUpdate: todayData.last_update ?? null,
      },
      {
        headers: {
          "Cache-Control": TODAY_CACHE_CONTROL,
        },
      }
    );
  } catch (error) {
    logApiError("/api/today", "Unexpected error while fetching today quotes", {
      exchange,
      error: serializeError(error),
    });
    return NextResponse.json(
      { error: "Error inesperado al consultar las cotizaciones." },
      { status: 502 }
    );
  }
}
