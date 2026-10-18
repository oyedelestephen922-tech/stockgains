import { parseUnits } from "viem";
import OrderBookArtifact from "./StockGainsOrderBook.json";
import LegacyVaultArtifact from "./StockGainsVault.json";
import deployment from "./deployed-orderbook.json";
import legacy from "./deployed-addresses.json";

type Address = `0x${string}`;

export interface ChainToken {
  symbol: string;
  name: string;
  address: Address;
  decimals: number;
}

const isAddress = (a: unknown): a is Address => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

/** The Stock Gains order book, written by contracts/scripts/deploy-orderbook.ts. Empty until deployed. */
export const ORDER_BOOK = {
  address: (isAddress(deployment.orderBook) ? deployment.orderBook : null) as Address | null,
  chainId: deployment.chainId,
  usdg: deployment.usdg as Address,
  feeBps: deployment.feeBps,
  tokens: deployment.tokens as Record<string, ChainToken>,
  abi: OrderBookArtifact.abi,
};

/** The previous vault. Only used so people can cancel orders they placed there. */
export const LEGACY_VAULT = {
  address: (isAddress(legacy.vault) ? legacy.vault : null) as Address | null,
  abi: LegacyVaultArtifact,
};

export const ERC20_ABI = [
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
] as const;

export const USDG_DECIMALS = 6;

/** Stock symbols in the app may be shown as e.g. "NVDA" or "tNVDA". */
export function chainTokenFor(symbol: string): ChainToken | null {
  const s = symbol.toUpperCase();
  return ORDER_BOOK.tokens[s] ?? ORDER_BOOK.tokens[s.replace(/^T/, "")] ?? null;
}

/** Share count to token units, without floating point surprises. */
export function sharesToUnits(shares: number, decimals: number): bigint {
  const str = shares.toFixed(Math.min(decimals, 8)).replace(/\.?0+$/, "");
  return parseUnits(str || "0", decimals);
}

/**
 * The minimum USDG the owner must receive: shares × target price, rounded UP,
 * so the order can never fill below the target the person chose.
 */
export function minimumOut(amountIn: bigint, tokenDecimals: number, targetPriceUSD: number, outDecimals = USDG_DECIMALS): bigint {
  const targetMicro = BigInt(Math.round(targetPriceUSD * 1e6)); // $ with 6 decimals
  const num = amountIn * targetMicro * 10n ** BigInt(outDecimals);
  const den = 10n ** BigInt(tokenDecimals) * 1_000_000n;
  return (num + den - 1n) / den;
}

export const ORDER_STATUS = ["none", "active", "executed", "cancelled"] as const;
