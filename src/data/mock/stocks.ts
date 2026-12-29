// Stocks tradable on StockGains: Backed's wrapped xStocks on Ink (see contracts/scripts/lib/ink.ts).
// Live prices come from the stock's Uniswap pool on Ink (the market orders sell into);
// hlCoin, where set, adds price history from the matching Hyperliquid spot market.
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
  /** Ink token symbol, e.g. wNVDAx */
  token: string;
  /** Ink token address (wrapped xStock) */
  address: `0x${string}`;
  /** Hyperliquid spot market for the same xStock (price history), "" if none */
  hlCoin: string;
}

export const MOCK_STOCK_CATALOG: CatalogEntry[] = [
  { id: "stk_nvda", symbol: "NVDA", name: "NVIDIA xStock · wNVDAx", token: "wNVDAx", address: "0xa8ddb5cd96b5222afe198316e9a57caa642850d5", hlCoin: "@702", sector: "Semiconductors", basePrice: 185.0, previousClose: 183.2, volatility: 0.0022 },
  { id: "stk_tsla", symbol: "TSLA", name: "Tesla xStock · wTSLAx", token: "wTSLAx", address: "0xc3FdBe3A68EE5dE461D30415a8165cf9Aefe1171", hlCoin: "", sector: "Automotive", basePrice: 430.0, previousClose: 426.0, volatility: 0.003 },
  { id: "stk_mstr", symbol: "MSTR", name: "Strategy xStock · wMSTRx", token: "wMSTRx", address: "0x30987adF0B11dc698438a99BA04ec3a1AB2c7EaB", hlCoin: "", sector: "Technology", basePrice: 330.0, previousClose: 326.0, volatility: 0.0035 },
];
