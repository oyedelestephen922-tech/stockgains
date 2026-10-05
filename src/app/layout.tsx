import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Providers } from "./providers";
import { themeInitScript } from "@/store/theme-provider";

export const metadata: Metadata = {
  title: { default: "Stock Gains — Set your gain. Take profit automatically.", template: "%s · Stock Gains" },
  description: "Choose a stock, set your profit target, and let Stock Gains trigger your take-profit order when the target is reached.",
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
