/**
 * StockGains keeper: executes gain orders once the market can pay their target.
 *
 *   npm run keeper
 *
 * Run this on the keeper's own machine. Reads from contracts/.env:
 *   KEEPER_PRIVATE_KEY  the keeper wallet (the address you deployed with as KEEPER_ADDRESS)
 *   INK_RPC_URL         optional, defaults to the public Ink RPC
 *   KEEPER_INTERVAL     optional seconds between scans, default 30
 *
 * How it decides: for every active order it simulates executeOrder on each route through
 * pools APPROVED on the order book (v3 direct, v3 via WETH, approved v4 pools). The contract itself refuses
 * to sell below the owner's target, so a simulation only succeeds when the market really
 * pays the target. The route that pays the owner most is sent.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { HUB, V3_FEES } from "./lib/pools";
import { HUB_TOKEN, INK } from "./lib/ink";

const { ethers } = hre;

const ZERO = ethers.ZeroAddress;
const KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";
const coder = ethers.AbiCoder.defaultAbiCoder();

type Route = { kind: 0 | 1 | 2; data: string; label: string };

function v3Path(parts: (string | number)[]) {
  return ethers.solidityPacked(parts.map((_, i) => (i % 2 === 0 ? "address" : "uint24")), parts);
}

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const key = (process.env.KEEPER_PRIVATE_KEY || "").trim();
  if (!key) throw new Error("KEEPER_PRIVATE_KEY is missing from contracts/.env");
  const wallet = new ethers.Wallet(key.startsWith("0x") ? key : `0x${key}`, ethers.provider);

  const d = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/deployed-orderbook.json"), "utf8"));
  const { chainId } = await ethers.provider.getNetwork();
  if (Number(chainId) !== INK.chainId) throw new Error(`Connected to chain ${chainId}, expected Ink (${INK.chainId}).`);
  if (!d.orderBook || d.chainId !== INK.chainId) throw new Error("No StockGains order book deployed on Ink yet (npm run deploy:orderbook).");
  const stable = d.stable as { symbol: string; decimals: number };
  const { abi } = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/StockGainsOrderBook.json"), "utf8"));
  const book = new ethers.Contract(d.orderBook, abi, wallet);

  const onChainKeeper: string = await book.keeper();
  if (onChainKeeper.toLowerCase() !== wallet.address.toLowerCase())
    throw new Error(`This wallet (${wallet.address}) is not the order book's keeper (${onChainKeeper}).`);

  // Only pools approved on the order book can be used; the contract rejects anything else.
  const usableCache = new Map<string, { ok: boolean; at: number }>();
  const usable = async (id: string) => {
    const c = usableCache.get(id);
    if (c && Date.now() - c.at < 10 * 60_000) return c.ok;
    let ok = false;
    try {
      ok = await book.isPoolUsable(id);
    } catch {
      return false;
    }
    usableCache.set(id, { ok, at: Date.now() });
    return ok;
  };
  const v3Ok = async (a: string, b: string, fee: number) => usable(await book.v3PoolId(a, b, fee));

  async function candidates(tokenIn: string, tokenOut: string): Promise<Route[]> {
    const out: Route[] = [];
    for (const f of V3_FEES)
      if (await v3Ok(tokenIn, tokenOut, f)) out.push({ kind: 0, data: v3Path([tokenIn, f, tokenOut]), label: `v3 ${f}` });
    for (const f1 of V3_FEES)
      if (await v3Ok(tokenIn, HUB, f1))
        for (const f2 of V3_FEES)
          if (await v3Ok(HUB, tokenOut, f2))
            out.push({ kind: 0, data: v3Path([tokenIn, f1, HUB, f2, tokenOut]), label: `v3 ${f1} via ${HUB_TOKEN.symbol} ${f2}` });
    const keys = await book.v4Pools();
    for (const k of keys) {
      const key = { currency0: k.currency0, currency1: k.currency1, fee: k.fee, tickSpacing: k.tickSpacing, hooks: k.hooks };
      const pair = [key.currency0.toLowerCase(), key.currency1.toLowerCase()];
      if (!pair.includes(tokenIn.toLowerCase()) || !pair.includes(tokenOut.toLowerCase())) continue;
      if (!(await usable(await book.v4PoolId(key)))) continue;
      const data = coder.encode([KEY], [key]);
      const label = `v4 ${key.fee}/${key.tickSpacing}${key.hooks !== ZERO ? " hooked" : ""}`;
      // Two parameter layouts exist across Uniswap v4 router releases; whichever the router
      // doesn't understand just fails simulation.
      out.push({ kind: 1, data, label }, { kind: 2, data, label: `${label} (latest)` });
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
        let best: { route: Route; paid: bigint } | null = null;
        for (const route of await candidates(o.tokenIn, o.tokenOut)) {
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

  // ---------------------------------------------------------------- $GAINS buyback & burn
  // If the buyback is deployed and this wallet is its operator, spend collected fees on $GAINS
  // every BUYBACK_INTERVAL minutes (default 60) once at least BUYBACK_MIN (default 5, in USDG) is there.
  const bbFile = path.resolve(__dirname, "../../src/lib/contracts/deployed-buyback.json");
  let buyback: any = null;
  if (fs.existsSync(bbFile)) {
    const bb = JSON.parse(fs.readFileSync(bbFile, "utf8"));
    if (bb.address && bb.chainId === INK.chainId) {
      const art = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/GainsBuyback.json"), "utf8"));
      const c = new ethers.Contract(bb.address, art.abi, wallet);
      if (((await c.operator()) as string).toLowerCase() === wallet.address.toLowerCase()) buyback = c;
      else log(`buyback ${bb.address}: this wallet isn't its operator, skipping buybacks`);
    }
  }
  const bbEvery = Math.max(5, Number(process.env.BUYBACK_INTERVAL || 60)) * 60_000;
  const bbMin = ethers.parseUnits(String(process.env.BUYBACK_MIN || process.env.BUYBACK_MIN_USDC || "5"), stable.decimals);
  const bbSlippageBps = BigInt(Math.min(500, Math.max(10, Number(process.env.BUYBACK_SLIPPAGE_BPS || 100))));
  let lastBuyback = 0;

  async function runBuyback() {
    if (!buyback || Date.now() - lastBuyback < bbEvery) return;
    lastBuyback = Date.now();
    if ((await buyback.gains()) === ZERO || (await buyback.route()) === "0x") return;
    const bal: bigint = await buyback.usdcBalance();
    if (bal < bbMin) return;
    const max: bigint = await buyback.maxPerBuy();
    const amount = bal < max ? bal : max;
    const quote: bigint = await buyback.buyAndBurn.staticCall(amount, 1n);
    const minOut = (quote * (10_000n - bbSlippageBps)) / 10_000n;
    if (minOut === 0n) return;
    log(`buyback: spending ${ethers.formatUnits(amount, stable.decimals)} ${stable.symbol} on $GAINS (expect ~${ethers.formatUnits(quote, 18)})…`);
    const tx = await buyback.buyAndBurn(amount, minOut);
    const rc = await tx.wait();
    log(`buyback: burned in ${rc?.hash}`);
  }

  const interval = Math.max(10, Number(process.env.KEEPER_INTERVAL || 30)) * 1000;
  log(`keeper ${wallet.address} watching order book ${d.orderBook} every ${interval / 1000}s`);
  for (;;) {
    try {
      await scan();
    } catch (e: any) {
      log("scan error:", e?.shortMessage || e?.message || e);
    }
    try {
      await runBuyback();
    } catch (e: any) {
      log("buyback skipped:", e?.shortMessage || e?.message || e);
    }
    await sleep(interval);
  }
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
