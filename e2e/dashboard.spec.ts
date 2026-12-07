import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectCleanRootUrl(page: Page) {
  const currentUrl = new URL(page.url());
  expect(currentUrl.pathname).toBe("/");
  expect(currentUrl.search).toBe("");
}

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

    await expect(page.locator("header")).toContainText(
      "Oficial/Blue (hábil): 06/03 18:00"
    );
    await expect(page.locator("header")).toContainText(
      "Cripto (24/7): 08/03 17:00"
    );
    await expect(page.locator("header")).toContainText(
      "MEP/CCL: 06/03 17:30"
    );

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

    await expectCleanRootUrl(page);
    await expect(quotesRegion).toContainText("1.235,00");
    await expect(cryptoCard).toContainText("08/03 17:05");
    await expect(quotesRegion.getByTestId("variation-crypto")).not.toHaveText(
      initialCryptoVariation ?? ""
    );

    const beloRow = comparatorTable.locator("tbody tr", { hasText: "Belo" });
    await beloRow.locator("td").last().click();

    await expectCleanRootUrl(page);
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
    await expectCleanRootUrl(page);
    await expect(amountInput).toHaveValue("1000");

    const arsRegion = page.getByRole("region", {
      name: "Conversión de pesos argentinos a dólares",
    });
    await amountInput.fill("1220,0");
    await expect(arsRegion).toContainText("US$\u00A01,00");

    await page.getByRole("button", { name: "USD → ARS" }).click();
    await expectCleanRootUrl(page);
  });

  test("updates Recharts presets, series, and quotes while keeping URL clean", async ({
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

    const presets = ["7D", "30D", "90D", "1A", "Todo"];

    for (const label of presets) {
      const responsePromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/graph") && res.request().method() === "GET"
      );
      await page.getByRole("button", { name: label, exact: true }).click();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      await expectCleanRootUrl(page);
    }

    await page.getByRole("button", { name: "Compra", exact: true }).click();
    await expectCleanRootUrl(page);
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de cotización de compra del dólar oficial y blue",
      })
    ).toBeVisible();

    await page.getByRole("button", { name: "Brecha %", exact: true }).click();
    await expectCleanRootUrl(page);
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
    await expectCleanRootUrl(page);
    await expect(
      page.getByRole("group", { name: "Cotizaciones visibles en el gráfico" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Cripto", exact: true }).click();
    await expectCleanRootUrl(page);
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de cotización de venta del dólar oficial, blue y cripto",
      })
    ).toBeVisible();
    await expect(page.locator(".recharts-legend-wrapper")).toContainText(
      "Cripto venta"
    );

    await page.getByRole("button", { name: "MEP", exact: true }).click();
    await expectCleanRootUrl(page);
    await expect(page.locator(".recharts-legend-wrapper")).toContainText(
      "MEP venta"
    );

    await page.getByRole("button", { name: "Cripto", exact: true }).click();
    await page.getByRole("button", { name: "MEP", exact: true }).click();
    await expectCleanRootUrl(page);
  });

  test("persists preferences via cookie across SSR reload without query params or double fetch", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const comparatorTable = page.getByRole("table", {
      name: "Comparador de exchanges cripto USDT a ARS",
    });
    await comparatorTable
      .getByRole("button", { name: "Lemon", exact: true })
      .click();

    await page.getByRole("button", { name: "ARS → USD" }).click();

    const presetResponse = page.waitForResponse(
      (res) =>
        res.url().includes("/api/graph") && res.request().method() === "GET"
    );
    await page.getByRole("button", { name: "30D", exact: true }).click();
    expect((await presetResponse).status()).toBe(200);

    await page.getByRole("button", { name: "Compra", exact: true }).click();
    await page.getByRole("button", { name: "Cripto", exact: true }).click();
    await page.getByRole("button", { name: "MEP", exact: true }).click();

    await expectCleanRootUrl(page);

    const cookies = await page.context().cookies();
    const prefsCookie = cookies.find(
      (cookie) => cookie.name === "dollar_blue_prefs"
    );
    expect(prefsCookie).toBeDefined();
    expect(prefsCookie?.sameSite).toBe("Lax");
    expect(prefsCookie?.path).toBe("/");

    const decodedPrefs = JSON.parse(
      decodeURIComponent(prefsCookie!.value)
    ) as Record<string, unknown>;
    expect(decodedPrefs).toEqual({
      exchange: "lemoncash",
      dir: "ars-to-usd",
      range: "30d",
      series: "buy",
      quotes: ["oficial", "blue", "crypto", "mep"],
    });
    expect("start" in decodedPrefs).toBe(false);
    expect("end" in decodedPrefs).toBe(false);

    const clientApiRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("/api/today") || url.includes("/api/graph")) {
        clientApiRequests.push(url);
      }
    });

    await page.reload();
    await expectCleanRootUrl(page);

    const arsRegion = page.getByRole("region", {
      name: "Conversión de pesos argentinos a dólares",
    });
    await expect(arsRegion).toBeVisible();
    await expect(page.locator("#conversion-amount")).toHaveValue("1000");

    const cryptoCard = arsRegion.locator('article[aria-label="Dólar Cripto"]');
    await expect(cryptoCard).toContainText("Lemon");
    await expect(cryptoCard).toContainText("08/03 17:05");

    await expect(
      page.getByRole("button", { name: "30D", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Compra", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("img", {
        name: "Gráfico histórico de cotización de compra del dólar oficial, blue, cripto y mep",
      })
    ).toBeVisible();
    await expect(page.locator("#start-date")).not.toHaveValue("");
    await expect(page.locator("#end-date")).not.toHaveValue("");

    expect(clientApiRequests).toEqual([]);

    const manualDateResponse = page.waitForResponse(
      (res) =>
        res.url().includes("/api/graph") && res.request().method() === "GET"
    );
    await page.locator("#start-date").fill("2026-03-01");
    expect((await manualDateResponse).status()).toBe(200);
    await expectCleanRootUrl(page);

    await page.reload();
    await expectCleanRootUrl(page);
    await expect(page.locator("#start-date")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "30D", exact: true })
    ).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.getByRole("button", { name: "Compra", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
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

  test("shares PNG quote card from header on desktop and mobile and serves /api/share-card PNG", async ({
    page,
    request,
  }) => {
    const realShareCard = await request.get("/api/share-card?exchange=belo");
    expect(realShareCard.status()).toBe(200);
    expect(realShareCard.headers()["content-type"]).toContain("image/png");
    const realPngBytes = await realShareCard.body();
    expect(Array.from(realPngBytes.subarray(0, 4))).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);

    const tinyPngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const tinyPngBuffer = Buffer.from(tinyPngBase64, "base64");

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: () => false,
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          write: async () => {
            throw new Error("Clipboard unavailable in test");
          },
        },
      });
    });

    const shareCardUrls: string[] = [];
    await page.route("**/api/share-card*", async (route) => {
      shareCardUrls.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: tinyPngBuffer,
      });
    });

    await page.goto("/");

    const comparatorTable = page.getByRole("table", {
      name: "Comparador de exchanges cripto USDT a ARS",
    });
    await comparatorTable
      .getByRole("button", { name: "Belo", exact: true })
      .click();

    const shareButton = page.getByRole("button", {
      name: "Compartir cotizaciones como imagen PNG",
    });
    await expect(shareButton).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await shareButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^dollar-blue-\d{4}-\d{2}-\d{2}\.png$/
    );
    expect(shareCardUrls).toHaveLength(1);
    expect(new URL(shareCardUrls[0]).searchParams.get("exchange")).toBe("belo");
    await expect(shareButton).toContainText("Descargada");

    const desktopAxe = await new AxeBuilder({ page }).analyze();
    expect(
      desktopAxe.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      )
    ).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: (data?: ShareData) => Boolean(data?.files?.length),
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async () => {},
      });
    });

    await page.goto("/");
    const mobileShareButton = page.getByRole("button", {
      name: "Compartir cotizaciones como imagen PNG",
    });
    await expect(mobileShareButton).toBeVisible();
    await mobileShareButton.click();
    await expect(mobileShareButton).toContainText("Compartida");
    expect(shareCardUrls).toHaveLength(2);
    expect(new URL(shareCardUrls[1]).searchParams.get("exchange")).toBe("belo");

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    const mobileAxe = await new AxeBuilder({ page }).analyze();
    expect(
      mobileAxe.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      )
    ).toEqual([]);
  });

  test("renders minimal attribution footer with safe external links and passes axe audit on desktop and mobile", async ({
    page,
  }) => {
    const expectedFooterLinks = [
      {
        name: "Jonathan Kim",
        href: "https://jonathan-kim-portfolio.vercel.app",
      },
      {
        name: "Código en GitHub",
        href: "https://github.com/JONNYKIMBK/dollar-blue",
      },
      { name: "Bluelytics", href: "https://bluelytics.com.ar" },
      { name: "CriptoYa", href: "https://criptoya.com" },
      { name: "DolarApi", href: "https://dolarapi.com" },
      { name: "ArgentinaDatos", href: "https://argentinadatos.com" },
    ];

    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");

      await expect(page.locator("main footer")).toHaveCount(0);

      const footer = page.getByRole("contentinfo");
      await expect(footer).toBeVisible();
      await expect(footer).toContainText("Hecho por Jonathan Kim");
      await expect(footer).toContainText("Cotizaciones a título informativo.");

      for (const { name, href } of expectedFooterLinks) {
        const link = footer.getByRole("link", { name, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", href);
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasHorizontalOverflow).toBe(false);

      const axeResults = await new AxeBuilder({ page }).analyze();
      expect(
        axeResults.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious"
        )
      ).toEqual([]);
    }
  });
});
