import http from "node:http";

const PORT = Number(process.env.MOCK_UPSTREAM_PORT ?? 4010);

const BLUELYTICS_LATEST = {
  oficial: { value_sell: 1050, value_buy: 1010 },
  blue: { value_sell: 1220, value_buy: 1200 },
  last_update: "2026-03-06T18:00:00-03:00",
};

const CRIPTOYA_ALL = {
  binance: { ask: 1210, bid: 1190, time: 1773000000 },
  belo: { ask: 1220, bid: 1200, time: 1773000120 },
  bitsoalpha: { ask: 1215, bid: 1195, time: 1773000180 },
  fiwind: { ask: 1225, bid: 1185, time: 1773000240 },
  lemoncash: { ask: 1235, bid: 1215, time: 1773000300 },
};

const DOLAR_API = [
  {
    casa: "bolsa",
    compra: 1240,
    venta: 1255,
    fechaActualizacion: "2026-03-06T20:30:00.000Z",
  },
  {
    casa: "contadoconliqui",
    compra: 1265,
    venta: 1280,
    fechaActualizacion: "2026-03-06T20:30:00.000Z",
  },
  {
    casa: "tarjeta",
    compra: 0,
    venta: 1365,
    fechaActualizacion: "2026-03-06T19:00:00.000Z",
  },
];

function buildEvolutionFixture() {
  const entries = [];
  const now = new Date();
  const cursor = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  for (let i = 0; i < 420; i++) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      const iso = cursor.toISOString().slice(0, 10);
      const offset = Math.round((420 - i) * 0.4);
      entries.push(
        {
          date: iso,
          source: "Oficial",
          value_sell: 870 + offset,
          value_buy: 830 + offset,
        },
        {
          date: iso,
          source: "Blue",
          value_sell: 1080 + Math.round(offset * 1.15),
          value_buy: 1050 + Math.round(offset * 1.15),
        }
      );
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return entries;
}

function buildArgentinaDatosFixture(casa, baseSell, baseBuy) {
  const entries = [];
  const now = new Date();
  const cursor = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  for (let i = 0; i < 420; i++) {
    const iso = cursor.toISOString().slice(0, 10);
    const offset = Math.round((420 - i) * 0.45);
    entries.push({
      casa,
      compra: baseBuy + offset,
      venta: baseSell + offset,
      fecha: iso,
    });
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return entries.reverse();
}

const EVOLUTION_DATA = buildEvolutionFixture();
const ARGENTINADATOS_CRIPTO = buildArgentinaDatosFixture("cripto", 1095, 1075);
const ARGENTINADATOS_BOLSA = buildArgentinaDatosFixture("bolsa", 1110, 1090);

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;

  if (pathname === "/health") {
    return sendJson(res, 200, { status: "ok" });
  }

  if (pathname === "/v2/latest") {
    return sendJson(res, 200, BLUELYTICS_LATEST);
  }

  if (pathname === "/v2/evolution.json") {
    return sendJson(res, 200, EVOLUTION_DATA);
  }

  if (pathname === "/api/usdt/ars/0.1") {
    return sendJson(res, 200, CRIPTOYA_ALL);
  }

  const exchangeMatch = /^\/api\/([a-z]+)\/usdt\/ars\/0\.1$/.exec(pathname);
  if (exchangeMatch && exchangeMatch[1] in CRIPTOYA_ALL) {
    return sendJson(res, 200, CRIPTOYA_ALL[exchangeMatch[1]]);
  }

  if (pathname === "/v1/dolares") {
    return sendJson(res, 200, DOLAR_API);
  }

  if (pathname === "/v1/cotizaciones/dolares/cripto") {
    return sendJson(res, 200, ARGENTINADATOS_CRIPTO);
  }

  if (pathname === "/v1/cotizaciones/dolares/bolsa") {
    return sendJson(res, 200, ARGENTINADATOS_BOLSA);
  }

  return sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock upstream server listening on http://127.0.0.1:${PORT}`);
});
