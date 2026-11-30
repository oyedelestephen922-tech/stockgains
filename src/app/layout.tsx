import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Providers } from "./providers";
import { themeInitScript } from "@/store/theme-provider";

export const metadata: Metadata = {
  title: { default: "ElyGains — Set your gain. Take profit automatically.", template: "%s · ElyGains" },
  description: "Take-profit orders for tokenized stocks on Elysium. Choose an xStock, set your target, and ElyGains sells through Uniswap when it's reached.",
  icons: { icon: "/icon.svg" },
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
