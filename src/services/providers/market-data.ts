// Market-data adapter. The app only talks to `MarketDataProvider`.
// Live prices come from Uniswap on Ink, history from Hyperliquid (see src/lib/server/hyperliquid.ts).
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
  /** Last known price (used e.g. to build the sample portfolio around real prices) */
  priceOf(symbol: string): number | undefined;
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

  priceOf(symbol: string) {
    return this.prices.get(symbol.toUpperCase());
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

// ---------------------------------------------------------------------------
// Live provider: real prices through this app's own API routes
// (/api/market/*), which read the xStocks' Uniswap pools on Ink (history: Hyperliquid).
// ---------------------------------------------------------------------------
class NotConfigured extends Error {}

class LiveMarketDataProvider implements MarketDataProvider {
  readonly name = "Uniswap on Ink (xStocks)";
  readonly simulated = false;
  private catalog = new Map(MOCK_STOCK_CATALOG.map((c) => [c.symbol, c]));
  private last = new Map<string, Quote>();
  private listeners = new Set<TickListener>();
  private timer: ReturnType<typeof setInterval> | null = null;

  priceOf(symbol: string) {
    return this.last.get(symbol.toUpperCase())?.price;
  }

  private async fetchQuotes(): Promise<Quote[]> {
    const symbols = [...this.catalog.keys()].join(",");
    const res = await fetch(`/api/market/quotes?symbols=${symbols}`, { cache: "no-store" });
    if (res.status === 503) throw new NotConfigured();
    if (!res.ok) throw new Error(`quotes ${res.status}`);
    const data = (await res.json()) as { quotes: { symbol: string; price: number; previousClose: number }[] };
    const out: Quote[] = [];
    for (const q of data.quotes) {
      const c = this.catalog.get(q.symbol);
      if (!c) continue;
      const change = round2(q.price - q.previousClose);
      const quote: Quote = {
        id: c.id, symbol: c.symbol, name: c.name, sector: c.sector,
        price: round2(q.price), previousClose: q.previousClose, change,
        changePercent: (change / q.previousClose) * 100,
      };
      this.last.set(c.symbol, quote);
      out.push(quote);
    }
    return out;
  }

  async listQuotes() {
    return this.fetchQuotes();
  }

  async getQuote(symbol: string) {
    return this.last.get(symbol.toUpperCase()) ?? null;
  }

  async getHistory(symbol: string, range: HistoryRange): Promise<PricePoint[]> {
    try {
      const res = await fetch(`/api/market/bars?symbol=${encodeURIComponent(symbol)}&range=${range}`);
      if (!res.ok) return [];
      const data = (await res.json()) as { points: PricePoint[] };
      return data.points;
    } catch {
      return [];
    }
  }

  subscribe(listener: TickListener) {
    this.listeners.add(listener);
    if (!this.timer) {
      this.timer = setInterval(async () => {
        if (typeof document !== "undefined" && document.hidden) return; // save calls in background tabs
        try {
          await this.fetchQuotes();
          const snap = Object.fromEntries([...this.last].map(([s, q]) => [s, q.price]));
          this.listeners.forEach((l) => l(snap));
        } catch {
          /* keep last prices; try again next tick */
        }
      }, config.liveRefreshInterval);
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer) { clearInterval(this.timer); this.timer = null; }
    };
  }
}

// ---------------------------------------------------------------------------
// Auto: real prices when the server has API keys, otherwise the labelled
// simulated feed. Decided once, on the first request.
// ---------------------------------------------------------------------------
class AutoMarketDataProvider implements MarketDataProvider {
  private live = new LiveMarketDataProvider();
  private mock = new MockMarketDataProvider();
  private useLive: boolean | null = null;
  private get active(): MarketDataProvider { return this.useLive === false ? this.mock : this.live; }

  get name() { return this.useLive === false ? this.mock.name : this.live.name; }
  get simulated() { return this.useLive !== true; }
  get demo() { return this.useLive === false ? this.mock.demo : undefined; }

  priceOf(symbol: string) { return this.active.priceOf(symbol); }

  async listQuotes() {
    if (this.useLive === false) return this.mock.listQuotes();
    try {
      const q = await this.live.listQuotes();
      if (!q.length) throw new Error("no live quotes");
      this.useLive = true;
      return q;
    } catch (e) {
      if (this.useLive === true && !(e instanceof NotConfigured)) throw e;
      if (!(e instanceof NotConfigured)) console.warn("Live prices unavailable, using simulated feed:", e);
      this.useLive = false;
      return this.mock.listQuotes();
    }
  }
  getQuote(symbol: string) { return this.active.getQuote(symbol); }
  getHistory(symbol: string, range: HistoryRange) { return this.active.getHistory(symbol, range); }
  subscribe(listener: TickListener) { return this.active.subscribe(listener); }
}

let provider: AutoMarketDataProvider | null = null;

export function getMarketDataProvider(): MarketDataProvider {
  if (!provider) provider = new AutoMarketDataProvider();
  return provider;
}
