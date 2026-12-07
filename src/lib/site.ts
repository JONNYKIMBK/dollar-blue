export const SITE_BRAND = "dollar-blue.vercel.app";
export const SITE_URL = `https://${SITE_BRAND}`;
export const AUTHOR_NAME = "Jonathan Kim";
export const AUTHOR_ATTRIBUTION = `por ${AUTHOR_NAME}`;

export const AUTHOR_URLS = {
  linkedin: "https://www.linkedin.com/in/jonathan-kim-bk/",
  portfolio: "https://jonathan-kim-portfolio.vercel.app",
  github: "https://github.com/JONNYKIMBK/dollar-blue",
} as const;

export interface DataSourceLink {
  name: string;
  href: string;
}

export const DATA_SOURCES: readonly DataSourceLink[] = [
  { name: "Bluelytics", href: "https://bluelytics.com.ar" },
  { name: "CriptoYa", href: "https://criptoya.com" },
  { name: "DolarApi", href: "https://dolarapi.com" },
  { name: "ArgentinaDatos", href: "https://argentinadatos.com" },
];
