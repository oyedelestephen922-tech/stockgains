/**
 * Finds the Uniswap pools for each stock and approves them on the order book.
 * v3 pools are discovered from the official v3 factory. v4 pools can't be discovered
 * this way, so list them in scripts/v4-pools.json (see v4-pools.example.json).
 */
import * as fs from "fs";
import * as path from "path";
import type { Contract, Provider } from "ethers";

export const WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73";
export const V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
export const V3_FEES = [100, 500, 3000, 10000];
const ZERO = "0x0000000000000000000000000000000000000000";

export type V4Key = { currency0: string; currency1: string; fee: number; tickSpacing: number; hooks: string };

export function sortKey(a: string, b: string, fee: number, tickSpacing: number, hooks = ZERO): V4Key {
  const [c0, c1] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return { currency0: c0, currency1: c1, fee, tickSpacing, hooks };
}

export async function approvePools(
  ethers: any,
  book: Contract,
  provider: Provider,
  stocks: { symbol: string; address: string }[],
  usdg: string,
  log = console.log
) {
  const factory = new ethers.Contract(V3_FACTORY, ["function getPool(address,address,uint24) view returns (address)"], provider);
  const pairs: [string, string, string][] = [["WETH", WETH, usdg]];
  for (const s of stocks) pairs.push([s.symbol, s.address, usdg], [`${s.symbol}/WETH`, s.address, WETH]);

  let count = 0;
  for (const [label, a, b] of pairs) {
    for (const fee of V3_FEES) {
      const pool: string = await factory.getPool(a, b, fee);
      if (pool === ZERO) continue;
      const id = await book.v3PoolId(a, b, fee);
      if ((await book.poolUsableFrom(id)) !== 0n) continue;
      await (await book.announceV3Pool(a, b, fee)).wait();
      log(`  ✔ v3 ${label.includes("/") ? label : `${label}/USDG`} ${fee / 10000}% pool ${pool}`);
      count++;
    }
  }

  const file = path.resolve(__dirname, "../v4-pools.json");
  if (fs.existsSync(file)) {
    const list: { label?: string; tokenA: string; tokenB: string; fee: number; tickSpacing: number; hooks?: string }[] = JSON.parse(
      fs.readFileSync(file, "utf8")
    );
    for (const p of list) {
      const key = sortKey(p.tokenA, p.tokenB, p.fee, p.tickSpacing, p.hooks ?? ZERO);
      const id = await book.v4PoolId(key);
      if ((await book.poolUsableFrom(id)) !== 0n) continue;
      await (await book.announceV4Pool(key)).wait();
      log(`  ✔ v4 ${p.label ?? `${p.tokenA}/${p.tokenB}`} fee ${p.fee} spacing ${p.tickSpacing}${key.hooks !== ZERO ? ` hooks ${key.hooks}` : ""}`);
      count++;
    }
  }
  if (count === 0) log("  (no new pools found)");
  return count;
}
