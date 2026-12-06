import { defineConfig, devices } from "@playwright/test";

const MOCK_UPSTREAM_PORT = 4010;
const APP_PORT = 3100;
const MOCK_UPSTREAM_BASE = `http://127.0.0.1:${MOCK_UPSTREAM_PORT}`;
const APP_BASE_URL = `http://127.0.0.1:${APP_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: APP_BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "node e2e/mock-upstream-server.mjs",
      url: `${MOCK_UPSTREAM_BASE}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        ...process.env,
        MOCK_UPSTREAM_PORT: String(MOCK_UPSTREAM_PORT),
      },
    },
    {
      command: `npx next start -H 127.0.0.1 -p ${APP_PORT}`,
      url: `${APP_BASE_URL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        BLUELYTICS_LATEST_URL: `${MOCK_UPSTREAM_BASE}/v2/latest`,
        BLUELYTICS_EVOLUTION_URL: `${MOCK_UPSTREAM_BASE}/v2/evolution.json`,
        CRIPTOYA_ALL_URL: `${MOCK_UPSTREAM_BASE}/api/usdt/ars/0.1`,
        CRIPTOYA_EXCHANGE_BASE_URL: `${MOCK_UPSTREAM_BASE}/api`,
        DOLAR_API_URL: `${MOCK_UPSTREAM_BASE}/v1/dolares`,
        ARGENTINADATOS_CRIPTO_URL: `${MOCK_UPSTREAM_BASE}/v1/cotizaciones/dolares/cripto`,
        ARGENTINADATOS_BOLSA_URL: `${MOCK_UPSTREAM_BASE}/v1/cotizaciones/dolares/bolsa`,
      },
    },
  ],
});
