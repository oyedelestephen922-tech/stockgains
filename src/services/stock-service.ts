import type { GainOrder, Position, PricePoint, Stock } from "@/lib/types";
import { getMarketDataProvider, type HistoryRange, type Quote } from "./providers/market-data";

const provider = () => getMarketDataProvider();

export const stockService = {
  get source() {
    return { name: provider().name, simulated: provider().simulated };
  },
  listQuotes: (): Promise<Quote[]> => provider().listQuotes(),
  getQuote: (symbol: string) => provider().getQuote(symbol),
  getHistory: (symbol: string, range: HistoryRange): Promise<PricePoint[]> => provider().getHistory(symbol, range),
  subscribe: (fn: (prices: Record<string, number>) => void) => provider().subscribe(fn),
  demoSetPrice: (symbol: string, price: number) => provider().demo?.setPrice(symbol, price),
  canSimulate: () => Boolean(provider().demo),

  /** Joins market quotes with the user's positions and open orders. */
  enrich(quotes: Quote[], positions: Position[], orders: GainOrder[]): Stock[] {
    return quotes.map((q) => ({
      ...q,
      position: positions.find((p) => p.stockId === q.id) ?? null,
      activeOrder: orders.find((o) => o.stockId === q.id && isOpen(o)) ?? null,
    }));
  },

  search(stocks: Stock[], query: string) {
    const q = query.trim().toLowerCase();
    if (!q) return stocks;
    return stocks.filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  },
};

export const isOpen = (o: GainOrder) => o.status === "watching" || o.status === "target_near";
