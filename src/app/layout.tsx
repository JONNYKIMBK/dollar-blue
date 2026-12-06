import Links from "./components/links/links";
import "./globals.css";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Dollar blue - Kim",
  description:
    'Application to see the changes of the official dollar and "blue" in Argentina',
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
    <html lang="es">
      <body className={inter.className}>
        <Links />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
