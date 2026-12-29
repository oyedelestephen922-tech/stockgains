import { parseUnits } from "viem";
import OrderBookArtifact from "./StockGainsOrderBook.json";
import deployment from "./deployed-orderbook.json";

type Address = `0x${string}`;

export interface ChainToken {
  /** Underlying stock ticker, e.g. NVDA */
  ticker: string;
  /** Token symbol on Ink, e.g. wNVDAx */
  symbol: string;
  name: string;
  address: Address;
  decimals: number;
}

const isAddress = (a: unknown): a is Address => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

/** The StockGains order book, written by contracts/scripts/deploy-orderbook.ts. Empty until deployed. */
export const ORDER_BOOK = {
  address: (isAddress(deployment.orderBook) ? deployment.orderBook : null) as Address | null,
  chainId: deployment.chainId,
  /** What orders pay out in (USDG on Ink). */
  stable: deployment.stable as { symbol: string; name: string; address: Address; decimals: number },
  feeBps: deployment.feeBps,
  tokens: deployment.tokens as Record<string, ChainToken>,
  abi: OrderBookArtifact.abi,
};

export const ERC20_ABI = [
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
] as const;

/** Decimals of the payout stablecoin (USDG: 6). */
export const STABLE_DECIMALS = deployment.stable.decimals;
export const STABLE_SYMBOL = deployment.stable.symbol;

/** Looks up the Ink token for a stock ticker (NVDA) or token symbol (wNVDAx). */
export function chainTokenFor(symbol: string): ChainToken | null {
  const s = symbol.toUpperCase();
  return (
    ORDER_BOOK.tokens[s] ??
    Object.values(ORDER_BOOK.tokens).find((t) => t.symbol.toUpperCase() === s) ??
    null
  );
}

/** Share count to token units, without floating point surprises. */
export function sharesToUnits(shares: number, decimals: number): bigint {
  const str = shares.toFixed(Math.min(decimals, 8)).replace(/\.?0+$/, "");
  return parseUnits(str || "0", decimals);
}

/**
 * The minimum stablecoin (USDG) the owner must receive: shares × target price, rounded UP,
 * so the order can never fill below the target the person chose.
 */
export function minimumOut(amountIn: bigint, tokenDecimals: number, targetPriceUSD: number, outDecimals = STABLE_DECIMALS): bigint {
  const targetMicro = BigInt(Math.round(targetPriceUSD * 1e6)); // $ with 6 decimals
  const num = amountIn * targetMicro * 10n ** BigInt(outDecimals);
  const den = 10n ** BigInt(tokenDecimals) * 1_000_000n;
  return (num + den - 1n) / den;
}

export const ORDER_STATUS = ["none", "active", "executed", "cancelled"] as const;
