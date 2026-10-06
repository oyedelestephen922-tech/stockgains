// DEMO CATALOG — illustrative reference prices only, not live market data.
// Replace by connecting a real provider in services/providers/market-data.ts.
import type { StockSector } from "@/lib/types";

export interface CatalogEntry {
  id: string;
  symbol: string;
  name: string;
  sector: StockSector;
  basePrice: number;
  previousClose: number;
  volatility: number; // per-tick std-dev used by the mock feed
}

export const MOCK_STOCK_CATALOG: CatalogEntry[] = [
  { id: "stk_aapl", symbol: "AAPL", name: "Apple Inc.", sector: "Technology", basePrice: 228.4, previousClose: 226.9, volatility: 0.0012 },
  { id: "stk_nvda", symbol: "NVDA", name: "NVIDIA Corporation", sector: "Semiconductors", basePrice: 132.1, previousClose: 129.8, volatility: 0.0022 },
  { id: "stk_tsla", symbol: "TSLA", name: "Tesla, Inc.", sector: "Automotive", basePrice: 248.6, previousClose: 251.3, volatility: 0.0026 },
  { id: "stk_msft", symbol: "MSFT", name: "Microsoft Corporation", sector: "Technology", basePrice: 418.2, previousClose: 416.0, volatility: 0.001 },
  { id: "stk_amzn", symbol: "AMZN", name: "Amazon.com, Inc.", sector: "Consumer", basePrice: 186.5, previousClose: 185.2, volatility: 0.0014 },
  { id: "stk_meta", symbol: "META", name: "Meta Platforms, Inc.", sector: "Communication", basePrice: 572.3, previousClose: 566.7, volatility: 0.0016 },
  { id: "stk_googl", symbol: "GOOGL", name: "Alphabet Inc.", sector: "Communication", basePrice: 165.8, previousClose: 166.4, volatility: 0.0013 },
  { id: "stk_pltr", symbol: "PLTR", name: "Palantir Technologies", sector: "Technology", basePrice: 42.5, previousClose: 41.8, volatility: 0.0028 },
  { id: "stk_spy", symbol: "SPY", name: "SPDR S&P 500 ETF", sector: "Financials", basePrice: 575.0, previousClose: 573.5, volatility: 0.0008 },
  { id: "stk_coin", symbol: "COIN", name: "Coinbase Global, Inc.", sector: "Financials", basePrice: 198.7, previousClose: 194.1, volatility: 0.003 },
];
