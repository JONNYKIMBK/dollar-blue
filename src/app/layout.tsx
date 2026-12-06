import Links from "./components/links/links";
import "./globals.css";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Dólar Blue - Cotización hoy e histórico",
  description:
    "Consultá la cotización actual e histórica del dólar oficial, dólar blue y dólar cripto en Argentina.",
};

export const viewport: Viewport = {
  themeColor: "#212121",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-AR">
      <body className={inter.className}>
        <Links />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
