// Server-only price client for StockGains.
// Live prices: the stock's Uniswap pool on Ink (src/lib/server/ink-prices.ts), the market
// orders actually sell into. History and previous close: Hyperliquid's public spot markets
// for the same xStock, where one exists (e.g. "@702" = NVIDIA xStock). No API keys needed.
// API reference: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
import "server-only";
import { MOCK_STOCK_CATALOG } from "@/data/mock/stocks";
import { inkPrice } from "./ink-prices";

const API = process.env.HYPERLIQUID_API_URL || "https://api.hyperliquid.xyz/info";

async function info<T>(body: unknown): Promise<T> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Hyperliquid ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

type Candle = { t: number; T: number; o: string; h: string; l: string; c: string };

const coinFor = (symbol: string) => MOCK_STOCK_CATALOG.find((c) => c.symbol === symbol)?.hlCoin;

async function candles(coin: string, interval: string, from: number): Promise<Candle[]> {
  return info<Candle[]>({ type: "candleSnapshot", req: { coin, interval, startTime: from, endTime: Date.now() } });
}

export interface LiveQuote { symbol: string; price: number; previousClose: number; time: string | null }

export async function getSnapshots(symbols: string[]): Promise<LiveQuote[]> {
  let mids: Record<string, string> = {};
  try {
    mids = await info<Record<string, string>>({ type: "allMids" });
  } catch {
    /* Hyperliquid unavailable: on-chain prices still work */
  }
  const out: LiveQuote[] = [];
  await Promise.all(
    symbols.map(async (symbol) => {
      const coin = coinFor(symbol);
      const onChain = await inkPrice(symbol);
      const price = onChain ?? (coin ? Number(mids[coin]) : NaN);
      if (!(price > 0)) return;
      // Previous close = the close of the last completed daily candle, where history exists.
      let previousClose = price;
      if (coin) {
        try {
          const days = await candles(coin, "1d", Date.now() - 4 * 86400000);
          const done = days.filter((d) => d.T < Date.now());
          if (done.length) previousClose = Number(done[done.length - 1].c);
        } catch {
          /* keep price as previous close */
        }
      }
      out.push({ symbol, price, previousClose, time: new Date().toISOString() });
    })
  );
  return out;
}

const RANGES = {
  "1D": { interval: "5m", days: 1 },
  "1W": { interval: "1h", days: 7 },
  "1M": { interval: "4h", days: 30 },
  "3M": { interval: "1d", days: 90 },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (r: string): r is Range => r in RANGES;

export async function getBars(symbol: string, range: Range): Promise<{ t: number; price: number }[]> {
  const coin = coinFor(symbol);
  if (!coin) return [];
  const { interval, days } = RANGES[range];
  const rows = await candles(coin, interval, Date.now() - days * 86400000);
  return rows.map((r) => ({ t: r.t, price: Number(r.c) })).filter((p) => p.price > 0);
}
