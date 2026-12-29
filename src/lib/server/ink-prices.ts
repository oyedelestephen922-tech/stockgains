// Server-only: live xStock prices read straight from Uniswap v3 pools on Ink, the same
// market StockGains orders sell into. Price is in USDG (a 1:1 US-dollar stablecoin).
// Uses the public Ink RPC; no API key needed.
import "server-only";
import { createPublicClient, http, getAddress, type Address } from "viem";
import { ink } from "@/lib/chains";
import { MOCK_STOCK_CATALOG } from "@/data/mock/stocks";

const client = createPublicClient({ chain: ink, transport: http(process.env.INK_RPC_URL || undefined) });

// Uniswap v3 on Ink (official factory) and the tokens prices are quoted against.
const V3_FACTORY: Address = "0x640887A9ba3A9C53Ed27D0F7e8246A4F933f3424";
const USDG: Address = "0xe343167631d89B6Ffc58B88d6b7fB0228795491D";
const WETH: Address = "0x4200000000000000000000000000000000000006";
const FEES = [100, 500, 3000, 10000] as const;
const ZERO: Address = "0x0000000000000000000000000000000000000000";

const factoryAbi = [
  { type: "function", name: "getPool", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }, { type: "uint24" }], outputs: [{ type: "address" }] },
] as const;
const poolAbi = [
  { type: "function", name: "slot0", stateMutability: "view", inputs: [], outputs: [{ type: "uint160" }, { type: "int24" }, { type: "uint16" }, { type: "uint16" }, { type: "uint16" }, { type: "uint8" }, { type: "bool" }] },
  { type: "function", name: "liquidity", stateMutability: "view", inputs: [], outputs: [{ type: "uint128" }] },
  { type: "function", name: "token0", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
] as const;
const erc20Abi = [{ type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] }] as const;

const decimalsCache = new Map<string, number>();
async function decimals(token: Address) {
  const k = token.toLowerCase();
  if (!decimalsCache.has(k)) decimalsCache.set(k, Number(await client.readContract({ address: token, abi: erc20Abi, functionName: "decimals" })));
  return decimalsCache.get(k)!;
}

// Deepest pool for a pair, cached for 10 minutes (pools rarely change).
const poolCache = new Map<string, { pool: Address | null; at: number }>();
async function deepestPool(a: Address, b: Address): Promise<Address | null> {
  const k = [a.toLowerCase(), b.toLowerCase()].sort().join("|");
  const c = poolCache.get(k);
  if (c && Date.now() - c.at < 10 * 60_000) return c.pool;
  let best: { pool: Address; liq: bigint } | null = null;
  for (const fee of FEES) {
    const pool = await client.readContract({ address: V3_FACTORY, abi: factoryAbi, functionName: "getPool", args: [a, b, fee] }).catch((): Address => ZERO);
    if (!pool || pool === ZERO) continue;
    const liq = await client.readContract({ address: pool, abi: poolAbi, functionName: "liquidity" }).catch(() => 0n);
    if (liq > 0n && (!best || liq > best.liq)) best = { pool, liq };
  }
  poolCache.set(k, { pool: best?.pool ?? null, at: Date.now() });
  return best?.pool ?? null;
}

/** Price of 1 `base` in `quote` from a v3 pool, or null. */
async function poolPrice(base: Address, quote: Address): Promise<number | null> {
  const pool = await deepestPool(base, quote);
  if (!pool) return null;
  const [slot0, token0, db, dq] = await Promise.all([
    client.readContract({ address: pool, abi: poolAbi, functionName: "slot0" }),
    client.readContract({ address: pool, abi: poolAbi, functionName: "token0" }),
    decimals(base),
    decimals(quote),
  ]);
  const sqrt = Number(slot0[0]) / 2 ** 96;
  const raw = sqrt * sqrt; // token1 per token0, in raw units
  const baseIs0 = getAddress(token0) === getAddress(base);
  const price = baseIs0 ? raw * 10 ** (db - dq) : (1 / raw) * 10 ** (db - dq);
  return Number.isFinite(price) && price > 0 ? price : null;
}

/** Live on-chain price in USD (USDG) for a catalog symbol, or null when Ink has no usable pool. */
export async function inkPrice(symbol: string): Promise<number | null> {
  const c = MOCK_STOCK_CATALOG.find((s) => s.symbol === symbol);
  if (!c) return null;
  try {
    const direct = await poolPrice(c.address, USDG);
    if (direct) return direct;
    const [inWeth, wethUsd] = await Promise.all([poolPrice(c.address, WETH), poolPrice(WETH, USDG)]);
    return inWeth && wethUsd ? inWeth * wethUsd : null;
  } catch {
    return null;
  }
}
