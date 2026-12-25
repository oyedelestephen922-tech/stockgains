/**
 * Finds the Uniswap pools for each stock and approves them on the order book.
 * v3 pools are discovered from the official v3 factory. v4 pools can't be discovered
 * that way, so they're listed in scripts/v4-pools.json; each one is checked on-chain
 * (it must exist and have liquidity) before it's approved.
 */
import { readRetry } from "./retry";
import * as fs from "fs";
import * as path from "path";
import type { Contract, Provider } from "ethers";
import { HUB_TOKEN, STABLE, UNISWAP } from "./ink";

export const HUB = HUB_TOKEN.address;
export const V3_FACTORY = UNISWAP.v3Factory;
export const V3_FEES = [100, 500, 3000, 10000];
const ZERO = "0x0000000000000000000000000000000000000000";
const KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";

export type V4Key = { currency0: string; currency1: string; fee: number; tickSpacing: number; hooks: string };
export type V4PoolEntry = { label?: string; tokenA: string; tokenB: string; fee: number; tickSpacing: number; hooks?: string };

export function sortKey(a: string, b: string, fee: number, tickSpacing: number, hooks = ZERO): V4Key {
  const [c0, c1] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return { currency0: c0, currency1: c1, fee, tickSpacing, hooks };
}

export function readV4Pools(): V4PoolEntry[] {
  const file = path.resolve(__dirname, "../v4-pools.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}

/** Uniswap's own v4 pool id, used to look the pool up on the StateView lens. */
export function uniswapPoolId(ethers: any, key: V4Key): string {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode([KEY], [key]));
}

/** True when the v4 pool is initialized and has liquidity. */
export async function v4PoolLive(ethers: any, provider: Provider, key: V4Key): Promise<boolean> {
  const lens = new ethers.Contract(
    UNISWAP.v4StateView,
    [
      "function getSlot0(bytes32) view returns (uint160 sqrtPriceX96,int24 tick,uint24 protocolFee,uint24 lpFee)",
      "function getLiquidity(bytes32) view returns (uint128)",
    ],
    provider
  );
  const id = uniswapPoolId(ethers, key);
  try {
    const [slot0, liquidity] = await Promise.all([lens.getSlot0(id), lens.getLiquidity(id)]);
    return slot0.sqrtPriceX96 > 0n && liquidity > 0n;
  } catch {
    return false;
  }
}

export async function approvePools(
  ethers: any,
  book: Contract,
  provider: Provider,
  stocks: { symbol: string; address: string }[],
  stable: string,
  log = console.log
) {
  const factory = new ethers.Contract(V3_FACTORY, ["function getPool(address,address,uint24) view returns (address)"], provider);
  const H = HUB_TOKEN.symbol, S = STABLE.symbol;
  const pairs: [string, string, string][] = [[`${H}/${S}`, HUB, stable]];
  for (const s of stocks) pairs.push([`${s.symbol}/${S}`, s.address, stable], [`${s.symbol}/${H}`, s.address, HUB]);

  let count = 0;
  const found = new Set<string>(); // "tokenA|tokenB" pairs with at least one approved pool
  const pairKey = (x: string, y: string) => [x.toLowerCase(), y.toLowerCase()].sort().join("|");
  for (const [label, a, b] of pairs) {
    for (const fee of V3_FEES) {
      let pool: string = ZERO;
      try {
        pool = await factory.getPool(a, b, fee);
      } catch {
        /* no v3 factory response: skip */
      }
      if (pool === ZERO) continue;
      found.add(pairKey(a, b));
      const id = await readRetry(() => book.v3PoolId(a, b, fee));
      if ((await readRetry(() => book.poolUsableFrom(id))) !== 0n) continue;
      await (await book.announceV3Pool(a, b, fee)).wait();
      log(`  ✔ v3 ${label} ${fee / 10000}% pool ${pool}`);
      count++;
    }
  }

  for (const p of readV4Pools()) {
    const key = sortKey(p.tokenA, p.tokenB, p.fee, p.tickSpacing, p.hooks ?? ZERO);
    const name = p.label ?? `${p.tokenA}/${p.tokenB}`;
    if (!(await v4PoolLive(ethers, provider, key))) {
      log(`  ⚠ v4 ${name}: pool not found or empty on-chain, skipped`);
      continue;
    }
    found.add(pairKey(key.currency0, key.currency1));
    const id = await readRetry(() => book.v4PoolId(key));
    if ((await readRetry(() => book.poolUsableFrom(id))) !== 0n) continue;
    await (await book.announceV4Pool(key)).wait();
    log(`  ✔ v4 ${name} fee ${p.fee} spacing ${p.tickSpacing}${key.hooks !== ZERO ? ` hooks ${key.hooks}` : ""}`);
    count++;
  }
  if (count === 0) log("  (no new pools found)");
  // A stock is sellable if it has a pool with the stablecoin, or with the hub token while the
  // hub has a pool with the stablecoin.
  const hubOk = found.has(pairKey(HUB, stable));
  const sellable = stocks
    .filter((s) => found.has(pairKey(s.address, stable)) || (hubOk && found.has(pairKey(s.address, HUB))))
    .map((s) => s.address.toLowerCase());
  return { count, sellable: new Set(sellable) };
}
