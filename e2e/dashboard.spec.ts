import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Dólar Blue dashboard", () => {
  test("renders initial quotes for all 6 dollar types and 5-exchange comparator", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Cotización del dólar", level: 1 })
    ).toBeVisible();

    await expect(page.locator("#crypto-exchange-select")).toHaveCount(0);

    const quotesRegion = page.getByRole("region", {
      name: "Cotizaciones de hoy en pesos argentinos",
    });
    await expect(quotesRegion).toBeVisible();

    for (const label of [
      "Oficial",
      "Blue",
      "Cripto",
      "MEP",
      "CCL",
      "Tarjeta",
    ]) {
      await expect(
        quotesRegion.getByRole("heading", { name: label, level: 3, exact: true })
      ).toBeVisible();
    }

    await expect(quotesRegion).toContainText("1.050,00");
    await expect(quotesRegion).toContainText("1.220,00");
    await expect(quotesRegion).toContainText("1.210,00");
    await expect(quotesRegion).toContainText("1.255,00");
    await expect(quotesRegion).toContainText("1.280,00");
    await expect(quotesRegion).toContainText("1.365,00");

    await expect(page.locator("header")).toContainText("Oficial/Blue (hábil): 06/03 18:00");
    await expect(page.locator("header")).toContainText("Cripto (24/7): 08/03 17:00");
    await expect(page.locator("header")).toContainText("MEP/CCL: 06/03 17:30");

    const cryptoCard = quotesRegion.locator('article[aria-label="Dólar Cripto"]');
    await expect(cryptoCard).toContainText("24/7");
    await expect(cryptoCard).toContainText("08/03 17:00");

    for (const id of ["oficial", "blue", "crypto", "mep"]) {
      await expect(quotesRegion.getByTestId(`variation-${id}`)).toBeVisible();
      await expect(quotesRegion.getByTestId(`sparkline-${id}`)).toBeVisible();
    }
    for (const id of ["ccl", "tarjeta"]) {
      await expect(quotesRegion.getByTestId(`variation-${id}`)).toHaveCount(0);
      await expect(quotesRegion.getByTestId(`sparkline-${id}`)).toHaveCount(0);
    }
    await expect(quotesRegion.getByTestId("variation-oficial")).toContainText("+");
    await expect(quotesRegion.getByTestId("variation-blue")).toContainText("-");

    const initialCryptoVariation = await quotesRegion
      .getByTestId("variation-crypto")
      .textContent();

    const comparatorTable = page.getByRole("table", {
      name: "Comparador de exchanges cripto USDT a ARS",
    });
    await expect(comparatorTable).toBeVisible();

    for (const header of ["Exchange", "Venta", "Compra", "Spread (%)"]) {
      await expect(
        comparatorTable.getByRole("columnheader", { name: header, exact: true })
      ).toBeVisible();
    }

    await expect(comparatorTable).toContainText("1.210,00");
    await expect(comparatorTable).toContainText("1,68%");

    for (const exchange of ["Binance", "Belo", "Bitso", "Fiwind", "Lemon"]) {
      await expect(
        comparatorTable.getByRole("button", { name: exchange, exact: true })
      ).toBeVisible();
    }

    await comparatorTable
      .getByRole("button", { name: "Lemon", exact: true })
      .click();

    await expect(page).toHaveURL(/[?&]exchange=lemoncash/);
    await expect(quotesRegion).toContainText("1.235,00");
    await expect(cryptoCard).toContainText("08/03 17:05");
    await expect(quotesRegion.getByTestId("variation-crypto")).not.toHaveText(
      initialCryptoVariation ?? ""
    );

    const beloRow = comparatorTable.locator("tbody tr", { hasText: "Belo" });
    await beloRow.locator("td").last().click();

    await expect(page).toHaveURL(/[?&]exchange=belo/);
    await expect(quotesRegion).toContainText("1.220,00");
  });

  test("converts bidirectionally with decimal comma and resets amount", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const quotesRegion = page.getByRole("region", {
      name: "Cotizaciones de hoy en pesos argentinos",
    });
    const amountInput = page.locator("#conversion-amount");

    await expect(amountInput).toHaveValue("1");
    await amountInput.fill("2,5");

    await expect(quotesRegion).toContainText("2.625,00");
    await expect(quotesRegion).toContainText("3.050,00");

    await amountInput.fill("1000");
    await expect(quotesRegion).toContainText("1.220.000,00");

    await page.getByRole("button", { name: "Restablecer 1 USD" }).click();
    await expect(amountInput).toHaveValue("1");
    await expect(quotesRegion).toContainText("1.220,00");

    await page.getByRole("button", { name: "ARS → USD" }).click();
    await expect(page).toHaveURL(/[?&]dir=ars-to-usd/);
    await expect(amountInput).toHaveValue("1000");

    const arsRegion = page.getByRole("region", {
      name: "Conversión de pesos argentinos a dólares",
    });
    await amountInput.fill("1220,0");
    await expect(arsRegion).toContainText("US$\u00A01,00");

    await page.getByRole("button", { name: "USD → ARS" }).click();
    await expect(page).not.toHaveURL(/[?&]dir=/);
  });

  test("updates Recharts presets, series, and syncs URL query params", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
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
      page.getByRole("group", { name: "Cotizaciones visibles en el gráfico" })
    ).toHaveCount(0);
    await expect(
      page.getByText("Brecha porcentual: Blue vs. Oficial")
    ).toBeVisible();
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de brecha porcentual entre dólar blue y oficial",
      })
    ).toBeVisible();

    await page.getByRole("button", { name: "Venta", exact: true }).click();
    await expect(page).not.toHaveURL(/[?&]series=/);
    await expect(
      page.getByRole("group", { name: "Cotizaciones visibles en el gráfico" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Cripto", exact: true }).click();
    await expect(page).toHaveURL(/[?&]quotes=oficial(?:%2C|,)blue(?:%2C|,)crypto(?:&|$)/);
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de cotización de venta del dólar oficial, blue y cripto",
      })
    ).toBeVisible();
    await expect(
      page.locator(".recharts-legend-wrapper")
    ).toContainText("Cripto venta");

    await page.getByRole("button", { name: "MEP", exact: true }).click();
    await expect(page).toHaveURL(
      /[?&]quotes=oficial(?:%2C|,)blue(?:%2C|,)crypto(?:%2C|,)mep(?:&|$)/
    );
    await expect(
      page.locator(".recharts-legend-wrapper")
    ).toContainText("MEP venta");

    await page.getByRole("button", { name: "Cripto", exact: true }).click();
    await page.getByRole("button", { name: "MEP", exact: true }).click();
    await expect(page).not.toHaveURL(/[?&]quotes=/);
  });

  test("preserves compact mobile layout without horizontal overflow and passes axe audit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const mobileTable = page.getByRole("table", {
      name: "Cotizaciones de hoy en pesos argentinos",
    });
    await expect(mobileTable).toBeVisible();
    await expect(mobileTable).toContainText("1.220,00");
    await expect(mobileTable).toContainText("24/7 · 08/03 17:00");

    for (const id of ["oficial", "blue", "crypto", "mep"]) {
      await expect(
        mobileTable.getByTestId(`mobile-variation-${id}`)
      ).toBeVisible();
      await expect(page.getByTestId(`sparkline-${id}`)).toBeHidden();
    }
    for (const id of ["ccl", "tarjeta"]) {
      await expect(
        mobileTable.getByTestId(`mobile-variation-${id}`)
      ).toHaveCount(0);
    }

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
    const blockingViolations = accessibilityScanResults.violations.filter(
      (violation) =>
        violation.impact === "critical" || violation.impact === "serious"
    );

    expect(blockingViolations).toEqual([]);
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

    await page.setViewportSize({ width: 1280, height: 800 });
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
