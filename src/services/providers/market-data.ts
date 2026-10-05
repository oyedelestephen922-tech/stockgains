// Market-data adapter. The app only talks to `MarketDataProvider`.
// To go live, implement this interface against Polygon, Alpaca, Finnhub, etc.
// and return it from `getMarketDataProvider()`.
import type { PricePoint, Stock } from "@/lib/types";
import { MOCK_STOCK_CATALOG, type CatalogEntry } from "@/data/mock/stocks";
import { config } from "@/lib/config";
import { round2 } from "@/lib/utils";

export type HistoryRange = "1D" | "1W" | "1M" | "3M";
export type Quote = Omit<Stock, "position" | "activeOrder">;
export type TickListener = (prices: Record<string, number>) => void;

export interface MarketDataProvider {
  readonly name: string;
  readonly simulated: boolean;
  listQuotes(): Promise<Quote[]>;
  getQuote(symbol: string): Promise<Quote | null>;
  getHistory(symbol: string, range: HistoryRange): Promise<PricePoint[]>;
  subscribe(listener: TickListener): () => void;
  /** Demo-only controls; undefined for real providers */
  demo?: { setPrice(symbol: string, price: number): void };
}

function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

class MockMarketDataProvider implements MarketDataProvider {
  readonly name = "Demo market feed";
  readonly simulated = true;
  private prices = new Map<string, number>();
  private catalog = new Map<string, CatalogEntry>();
  private listeners = new Set<TickListener>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    for (const c of MOCK_STOCK_CATALOG) {
      this.catalog.set(c.symbol, c);
      this.prices.set(c.symbol, c.basePrice);
    }
  }

  private toQuote(c: CatalogEntry): Quote {
    const price = this.prices.get(c.symbol) ?? c.basePrice;
    const change = round2(price - c.previousClose);
    return {
      id: c.id,
      symbol: c.symbol,
      name: c.name,
      sector: c.sector,
      price: round2(price),
      previousClose: c.previousClose,
      change,
      changePercent: (change / c.previousClose) * 100,
    };
  }

  async listQuotes() {
    await new Promise((r) => setTimeout(r, 250));
    return [...this.catalog.values()].map((c) => this.toQuote(c));
  }

  async getQuote(symbol: string) {
    const c = this.catalog.get(symbol.toUpperCase());
    return c ? this.toQuote(c) : null;
  }

  async getHistory(symbol: string, range: HistoryRange) {
    const c = this.catalog.get(symbol.toUpperCase());
    if (!c) return [];
    const points = { "1D": 78, "1W": 70, "1M": 60, "3M": 90 }[range];
    const stepMs = { "1D": 5 * 60e3, "1W": 2.4 * 3600e3, "1M": 12 * 3600e3, "3M": 24 * 3600e3 }[range];
    const scale = { "1D": 1, "1W": 2.2, "1M": 3.4, "3M": 5 }[range];
    const rand = seeded(c.symbol.charCodeAt(0) * 31 + c.symbol.length * 7 + points);
    const now = Date.now();
    const end = this.prices.get(c.symbol) ?? c.basePrice;
    const out: PricePoint[] = [{ t: now, price: round2(end) }];
    let p = end;
    for (let i = 1; i < points; i++) {
      p = p / (1 + (rand() - 0.47) * c.volatility * 6 * scale);
      out.push({ t: now - i * stepMs, price: round2(p) });
    }
    return out.reverse();
  }

  subscribe(listener: TickListener) {
    this.listeners.add(listener);
    if (!this.timer) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  private start() {
    this.timer = setInterval(() => {
      const snapshot: Record<string, number> = {};
      for (const [symbol, price] of this.prices) {
        const c = this.catalog.get(symbol)!;
        const next = price * (1 + gaussian() * c.volatility + 0.00008);
        this.prices.set(symbol, next);
        snapshot[symbol] = round2(next);
      }
      this.listeners.forEach((l) => l(snapshot));
    }, config.tickInterval);
  }

  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  demo = {
    setPrice: (symbol: string, price: number) => {
      this.prices.set(symbol.toUpperCase(), price);
      const snapshot = Object.fromEntries([...this.prices].map(([s, p]) => [s, round2(p)]));
      this.listeners.forEach((l) => l(snapshot));
    },
  };
}

let provider: MarketDataProvider | null = null;

export function getMarketDataProvider(): MarketDataProvider {
  if (!provider) provider = new MockMarketDataProvider();
  return provider;
}
