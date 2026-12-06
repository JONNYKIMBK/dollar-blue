import { NextRequest, NextResponse } from "next/server";
import {
  type BluelyticsLatestResponse,
  type CriptoYaResponse,
  resolveExchange,
} from "@/lib/currency";

export async function GET(request: NextRequest) {
  const exchange = resolveExchange(
    request.nextUrl.searchParams.get("exchange")
  );

  try {
    const [bluelyticsResult, criptoResult] = await Promise.allSettled([
      fetch("https://api.bluelytics.com.ar/v2/latest", {
        next: { revalidate: 60 },
      }),
      fetch(`https://criptoya.com/api/${exchange}/usdt/ars/0.1`, {
        next: { revalidate: 60 },
      }),
    ]);

    if (
      bluelyticsResult.status !== "fulfilled" ||
      !bluelyticsResult.value.ok
    ) {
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
        const criptoData = (await criptoResult.value.json()) as CriptoYaResponse;
        const ask = Number(criptoData.ask);
        const bid = Number(criptoData.bid);
        if (Number.isFinite(ask) && Number.isFinite(bid)) {
          cryptoSell = ask;
          cryptoBuy = bid;
          cryptoAvailable = true;
        }
      } catch {
        cryptoAvailable = false;
      }
    }

    return NextResponse.json({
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
    });
  } catch {
    return NextResponse.json(
      { error: "Error inesperado al consultar las cotizaciones." },
      { status: 502 }
    );
  }
}
