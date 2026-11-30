// Stocks tradable on ElyGains: xStocks on Elysium (see contracts/scripts/lib/elysium.ts).
// basePrice/previousClose are only used by the labelled demo feed when live prices are unavailable.
import type { StockSector } from "@/lib/types";

export interface CatalogEntry {
  id: string;
  symbol: string;
  name: string;
  sector: StockSector;
  basePrice: number;
  previousClose: number;
  volatility: number; // per-tick std-dev used by the mock feed
  /** Elysium token symbol, e.g. wNVDAx */
  token: string;
  /** Hyperliquid spot market for the same xStock, used for live prices */
  hlCoin: string;
}

export const MOCK_STOCK_CATALOG: CatalogEntry[] = [
  { id: "stk_nvda", symbol: "NVDA", name: "NVIDIA xStock · wNVDAx", token: "wNVDAx", hlCoin: "@702", sector: "Semiconductors", basePrice: 185.0, previousClose: 183.2, volatility: 0.0022 },
  { id: "stk_ant", symbol: "ANT", name: "Anthropic xStock · wANTx", token: "wANTx", hlCoin: "@1192", sector: "Technology", basePrice: 320.0, previousClose: 316.5, volatility: 0.003 },
];
