/**
 * Stock Gains keeper: executes gain orders once the market can pay their target.
 *
 *   npm run keeper
 *
 * Run this on the keeper's own machine. Reads from contracts/.env:
 *   KEEPER_PRIVATE_KEY  the keeper wallet (the address you deployed with as KEEPER_ADDRESS)
 *   RPC_URL             optional, defaults to the public Robinhood Chain RPC
 *   KEEPER_INTERVAL     optional seconds between scans, default 30
 *   ROUTES_FILE         optional JSON of extra routes, see scripts/routes.example.json
 *
 * How it decides: for every active order it simulates executeOrder on each candidate
 * Uniswap route (v3 direct, v3 via WETH, v4 standard pools). The contract itself refuses
 * to sell below the owner's target, so a simulation only succeeds when the market really
 * pays the target. The route that pays the owner most is sent.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";

const { ethers } = hre;

const WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73";
const V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
const V3_FEES = [100, 500, 3000, 10000];
const V4_POOLS = [
  { fee: 100, tickSpacing: 1 },
  { fee: 500, tickSpacing: 10 },
  { fee: 3000, tickSpacing: 60 },
  { fee: 10000, tickSpacing: 200 },
];
const ZERO = ethers.ZeroAddress;
const coder = ethers.AbiCoder.defaultAbiCoder();

type Route = { kind: 0 | 1 | 2; data: string; label: string };
type ExtraRoute =
  | { token: string; type: "v3"; path: (string | number)[] }
  | { token: string; type: "v4"; fee: number; tickSpacing: number; hooks?: string };

const POOL_KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";
// v4-periphery 1.x layout, and the newer layout with a per-hop price limit. The keeper tries both;
// whichever the deployed router doesn't understand simply fails simulation.
const V4_SINGLE_V1 = `tuple(${POOL_KEY} poolKey,bool zeroForOne,uint128 amountIn,uint128 amountOutMinimum,bytes hookData)`;
const V4_SINGLE_V2 = `tuple(${POOL_KEY} poolKey,bool zeroForOne,uint128 amountIn,uint128 amountOutMinimum,uint256 minHopPriceX36,bytes hookData)`;

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function v3Path(parts: (string | number)[]) {
  return ethers.solidityPacked(parts.map((_, i) => (i % 2 === 0 ? "address" : "uint24")), parts);
}

function v4Routes(tokenIn: string, tokenOut: string, amountIn: bigint, minOut: bigint, fee: number, tickSpacing: number, hooks = ZERO): Route[] {
  const [c0, c1] = BigInt(tokenIn) < BigInt(tokenOut) ? [tokenIn, tokenOut] : [tokenOut, tokenIn];
  const key = [c0, c1, fee, tickSpacing, hooks];
  const zeroForOne = c0.toLowerCase() === tokenIn.toLowerCase();
  return [
    { kind: 1, data: coder.encode([V4_SINGLE_V1], [[key, zeroForOne, amountIn, minOut, "0x"]]), label: `v4 ${fee}/${tickSpacing}` },
    { kind: 1, data: coder.encode([V4_SINGLE_V2], [[key, zeroForOne, amountIn, minOut, 0, "0x"]]), label: `v4 ${fee}/${tickSpacing} (new)` },
  ];
}

async function main() {
  const key = (process.env.KEEPER_PRIVATE_KEY || "").trim();
  if (!key) throw new Error("KEEPER_PRIVATE_KEY is missing from contracts/.env");
  const wallet = new ethers.Wallet(key.startsWith("0x") ? key : `0x${key}`, ethers.provider);

  const d = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/deployed-orderbook.json"), "utf8"));
  const { abi } = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/StockGainsOrderBook.json"), "utf8"));
  const book = new ethers.Contract(d.orderBook, abi, wallet);

  const onChainKeeper: string = await book.keeper();
  if (onChainKeeper.toLowerCase() !== wallet.address.toLowerCase())
    throw new Error(`This wallet (${wallet.address}) is not the order book's keeper (${onChainKeeper}).`);

  const extra: ExtraRoute[] = process.env.ROUTES_FILE ? JSON.parse(fs.readFileSync(process.env.ROUTES_FILE, "utf8")) : [];
  const factory = new ethers.Contract(V3_FACTORY, ["function getPool(address,address,uint24) view returns (address)"], ethers.provider);
  const v3Cache = new Map<string, boolean>();
  const v3Exists = async (a: string, b: string, fee: number) => {
    const k = `${a}-${b}-${fee}`.toLowerCase();
    if (!v3Cache.has(k)) {
      try {
        v3Cache.set(k, (await factory.getPool(a, b, fee)) !== ZERO);
      } catch {
        return false; // RPC hiccup: try again next scan
      }
    }
    return v3Cache.get(k)!;
  };

  async function candidates(tokenIn: string, tokenOut: string, amountIn: bigint, grossMin: bigint): Promise<Route[]> {
    const out: Route[] = [];
    for (const f of V3_FEES)
      if (await v3Exists(tokenIn, tokenOut, f)) out.push({ kind: 0, data: v3Path([tokenIn, f, tokenOut]), label: `v3 ${f}` });
    for (const f1 of V3_FEES)
      if (await v3Exists(tokenIn, WETH, f1))
        for (const f2 of V3_FEES)
          if (await v3Exists(WETH, tokenOut, f2))
            out.push({ kind: 0, data: v3Path([tokenIn, f1, WETH, f2, tokenOut]), label: `v3 ${f1} via WETH ${f2}` });
    for (const p of V4_POOLS) out.push(...v4Routes(tokenIn, tokenOut, amountIn, grossMin, p.fee, p.tickSpacing));
    for (const r of extra) {
      if (r.token.toLowerCase() !== tokenIn.toLowerCase()) continue;
      if (r.type === "v3") out.push({ kind: 0, data: v3Path(r.path), label: "custom v3" });
      else out.push(...v4Routes(tokenIn, tokenOut, amountIn, grossMin, r.fee, r.tickSpacing, r.hooks ?? ZERO));
    }
    return out;
  }

  const symbolOf = (addr: string) =>
    Object.values(d.tokens as Record<string, { symbol: string; address: string }>).find(
      (t) => t.address.toLowerCase() === addr.toLowerCase()
    )?.symbol ?? addr;

  async function scan() {
    const n = Number(await book.activeOrderCount());
    if (n === 0) return;
    for (let offset = 0; offset < n; offset += 100) {
      const ids: bigint[] = await book.activeOrders(offset, 100);
      for (const id of ids) {
        const o = await book.getOrder(id);
        if (o.expiry !== 0n && BigInt(Math.floor(Date.now() / 1000)) > o.expiry) continue;
        const grossMin: bigint = await book.grossMinimum(o.minAmountOut);
        let best: { route: Route; paid: bigint } | null = null;
        for (const route of await candidates(o.tokenIn, o.tokenOut, o.amountIn, grossMin)) {
          try {
            const paid: bigint = await book.executeOrder.staticCall(id, route.kind, route.data);
            if (!best || paid > best.paid) best = { route, paid };
          } catch {
            // market below target on this route, or route not available
          }
        }
        if (!best) continue;
        log(`order #${id} ${symbolOf(o.tokenIn)}: target met via ${best.route.label}, owner gets ${best.paid}. Executing…`);
        try {
          const gas = await book.executeOrder.estimateGas(id, best.route.kind, best.route.data);
          const tx = await book.executeOrder(id, best.route.kind, best.route.data, { gasLimit: (gas * 13n) / 10n });
          const rc = await tx.wait();
          log(`order #${id} executed in ${rc?.hash}`);
        } catch (e: any) {
          log(`order #${id} not executed this round: ${e?.shortMessage || e?.message}`);
        }
      }
    }
  }

  const interval = Math.max(10, Number(process.env.KEEPER_INTERVAL || 30)) * 1000;
  log(`keeper ${wallet.address} watching order book ${d.orderBook} every ${interval / 1000}s`);
  for (;;) {
    try {
      await scan();
    } catch (e: any) {
      log("scan error:", e?.shortMessage || e?.message || e);
    }
    await sleep(interval);
  }
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
