import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Dólar Blue dashboard", () => {
  test("renders initial quotes for all 6 dollar types and 5-exchange comparator", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Cotización del dólar", level: 1 })
    ).toBeVisible();

    const quotesTable = page.getByRole("table", {
      name: "Cotizaciones de hoy en pesos argentinos",
    });
    await expect(quotesTable).toBeVisible();

    for (const label of [
      "Oficial",
      "Blue",
      "Cripto",
      "MEP",
      "CCL",
      "Tarjeta",
    ]) {
      await expect(
        quotesTable.getByRole("columnheader", { name: label, exact: true })
      ).toBeVisible();
    }

    await expect(quotesTable).toContainText("1.050,00");
    await expect(quotesTable).toContainText("1.220,00");
    await expect(quotesTable).toContainText("1.210,00");
    await expect(quotesTable).toContainText("1.255,00");
    await expect(quotesTable).toContainText("1.280,00");
    await expect(quotesTable).toContainText("1.365,00");

    const comparatorTable = page.getByRole("table", {
      name: "Comparador de exchanges cripto USDT a ARS",
    });
    await expect(comparatorTable).toBeVisible();

    for (const exchange of ["Binance", "Belo", "Bitso", "Fiwind", "Lemon"]) {
      await expect(
        comparatorTable.getByRole("button", { name: exchange, exact: true })
      ).toBeVisible();
    }

    await comparatorTable
      .getByRole("button", { name: "Lemon", exact: true })
      .click();

    await expect(page).toHaveURL(/[?&]exchange=lemoncash/);
    await expect(quotesTable).toContainText("1.235,00");
  });

  test("converts bidirectionally with decimal comma and resets amount", async ({
    page,
  }) => {
    await page.goto("/");

    const quotesTable = page.getByRole("table", {
      name: "Cotizaciones de hoy en pesos argentinos",
    });
    const amountInput = page.locator("#conversion-amount");

    await expect(amountInput).toHaveValue("1");
    await amountInput.fill("2,5");

    await expect(quotesTable).toContainText("2.625,00");
    await expect(quotesTable).toContainText("3.050,00");

    await page.getByRole("button", { name: "Restablecer 1 USD" }).click();
    await expect(amountInput).toHaveValue("1");
    await expect(quotesTable).toContainText("1.220,00");

    await page.getByRole("button", { name: "ARS → USD" }).click();
    await expect(page).toHaveURL(/[?&]dir=ars-to-usd/);
    await expect(amountInput).toHaveValue("1000");

    const arsTable = page.getByRole("table", {
      name: "Conversión de pesos argentinos a dólares",
    });
    await amountInput.fill("1220,0");
    await expect(arsTable).toContainText("US$\u00A01,00");

    await page.getByRole("button", { name: "USD → ARS" }).click();
    await expect(page).not.toHaveURL(/[?&]dir=/);
  });

  test("updates Recharts presets, series, and syncs URL query params", async ({
    page,
  }) => {
    await page.goto("/");

    const chartRegion = page.getByRole("img", {
      name: "Gráfico histórico de cotización de venta del dólar oficial y blue",
    });
    await expect(chartRegion).toBeVisible();
    await expect(
      chartRegion.locator('svg.recharts-surface[role="application"]')
    ).toBeVisible();

    const presets = [
      { label: "7D", param: "7d" },
      { label: "30D", param: "30d" },
      { label: "90D", param: "90d" },
      { label: "1A", param: "1y" },
      { label: "Todo", param: "all" },
    ];

    for (const preset of presets) {
      const responsePromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/graph") && res.request().method() === "GET"
      );
      await page
        .getByRole("button", { name: preset.label, exact: true })
        .click();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      await expect(page).toHaveURL(
        new RegExp(`[?&]range=${preset.param}(?:&|$)`)
      );
    }

    await page.getByRole("button", { name: "Compra", exact: true }).click();
    await expect(page).toHaveURL(/[?&]series=buy(?:&|$)/);
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de cotización de compra del dólar oficial y blue",
      })
    ).toBeVisible();

    await page.getByRole("button", { name: "Brecha %", exact: true }).click();
    await expect(page).toHaveURL(/[?&]series=brecha(?:&|$)/);
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de brecha porcentual entre dólar blue y oficial",
      })
    ).toBeVisible();

    await page.getByRole("button", { name: "Venta", exact: true }).click();
    await expect(page).not.toHaveURL(/[?&]series=/);
  });

  test("passes axe accessibility audit without critical or serious violations and serves /api/health", async ({
    page,
    request,
  }) => {
    const healthResponse = await request.get("/api/health");
    expect(healthResponse.status()).toBe(200);
    const healthBody = (await healthResponse.json()) as {
      status: string;
      timestamp: string;
    };
    expect(healthBody.status).toBe("ok");
    expect(Number.isNaN(Date.parse(healthBody.timestamp))).toBe(false);

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Cotización del dólar", level: 1 })
    ).toBeVisible();
    await expect(
      page.locator('svg.recharts-surface[role="application"]')
    ).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
    const blockingViolations = accessibilityScanResults.violations.filter(
      (violation) =>
        violation.impact === "critical" || violation.impact === "serious"
    );

    expect(blockingViolations).toEqual([]);
  });
});
