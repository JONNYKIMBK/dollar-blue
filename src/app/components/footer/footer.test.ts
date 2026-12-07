import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Links from "@/app/components/links/links";
import { DASHBOARD_MAX_WIDTH } from "@/lib/layout";
import { AUTHOR_NAME, AUTHOR_URLS, DATA_SOURCES } from "@/lib/site";
import Footer from "./footer";

describe("Footer", () => {
  it("renders semantic footer with author branding, GitHub repo, 4 data sources, safe external links, and disclaimer", () => {
    const html = renderToStaticMarkup(createElement(Footer));

    expect(html).toContain("<footer");
    expect(html).toContain(`max-width:${DASHBOARD_MAX_WIDTH}px`);
    expect(html).toContain("Hecho por ");
    expect(html).toContain(AUTHOR_NAME);
    expect(html).toContain(`href="${AUTHOR_URLS.portfolio}"`);
    expect(html).toContain("Código en GitHub");
    expect(html).toContain(`href="${AUTHOR_URLS.github}"`);
    expect(html).toContain("Cotizaciones a título informativo.");

    const expectedSources = [
      { name: "Bluelytics", href: "https://bluelytics.com.ar" },
      { name: "CriptoYa", href: "https://criptoya.com" },
      { name: "DolarApi", href: "https://dolarapi.com" },
      { name: "ArgentinaDatos", href: "https://argentinadatos.com" },
    ];

    expect(DATA_SOURCES).toEqual(expectedSources);

    for (const source of expectedSources) {
      expect(html).toContain(`href="${source.href}"`);
      expect(html).toContain(`>${source.name}</a>`);
    }

    const anchorTags = html.match(/<a\b[^>]*>/g) ?? [];
    expect(anchorTags).toHaveLength(6);
    for (const tag of anchorTags) {
      expect(tag).toContain('target="_blank"');
      expect(tag).toContain('rel="noopener noreferrer"');
    }
  });

  it("shares portfolio and GitHub repository URLs with Links", () => {
    const linksHtml = renderToStaticMarkup(createElement(Links));

    expect(linksHtml).toContain(`href="${AUTHOR_URLS.linkedin}"`);
    expect(linksHtml).toContain(`href="${AUTHOR_URLS.portfolio}"`);
    expect(linksHtml).toContain(`href="${AUTHOR_URLS.github}"`);
  });
});
