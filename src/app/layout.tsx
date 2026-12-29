import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Providers } from "./providers";
import { themeInitScript } from "@/store/theme-provider";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL && !process.env.NEXT_PUBLIC_SITE_URL.includes("localhost")
    ? process.env.NEXT_PUBLIC_SITE_URL
    : "https://elygains.lol";
const TITLE = "StockGains — Set your gain. Take profit automatically.";
const DESCRIPTION =
  "Take-profit orders for tokenized stocks on Ink. Choose an xStock, set your target, and StockGains sells through Uniswap when it's reached.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · StockGains" },
  description: DESCRIPTION,
  applicationName: "StockGains",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "StockGains",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/og-stockgains.png", width: 1200, height: 630, alt: "StockGains: take-profit orders for stock tokens on Ink" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og-stockgains.png"] },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#070709" }, { color: "#ffffff" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
