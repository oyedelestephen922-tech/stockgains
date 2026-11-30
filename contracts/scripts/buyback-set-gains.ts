/**
 * Switch on the buyback once $GAINS is live on Elysium.
 *
 *   npm run buyback:gains
 *
 * Reads from contracts/.env:
 *   DEPLOYER_PRIVATE_KEY  the buyback owner
 *   GAINS_ADDRESS         the official $GAINS token on Elysium
 *   GAINS_V4_POOL         optional, if $GAINS trades in a Uniswap v4 pool:
 *                         "fee,tickSpacing,hooks" e.g. "3000,60,0x0000000000000000000000000000000000000000"
 *
 * Sets $GAINS (once, forever) and picks the buy route: a Uniswap v3 USDC/$GAINS pool,
 * else USDC → WHYPE → $GAINS, else the v4 pool from GAINS_V4_POOL. The pool must have liquidity.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { ELYSIUM, USDC, WHYPE } from "./lib/elysium";
import { V3_FACTORY, V3_FEES, sortKey, v4PoolLive } from "./lib/pools";

const { ethers } = hre;
const ZERO = ethers.ZeroAddress;
const KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (Number(chainId) !== ELYSIUM.chainId) fail(`Connected to chain ${chainId}, expected Elysium.`);

  const outDir = path.resolve(__dirname, "../../src/lib/contracts");
  const file = path.join(outDir, "deployed-buyback.json");
  if (!fs.existsSync(file)) fail("Deploy the buyback first (npm run deploy:buyback).");
  const d = JSON.parse(fs.readFileSync(file, "utf8"));

  const raw = (process.env.GAINS_ADDRESS || "").trim().toLowerCase();
  if (!ethers.isAddress(raw)) fail("Put the official $GAINS address on Elysium in contracts/.env as GAINS_ADDRESS.");
  const gainsAddr = ethers.getAddress(raw);
  if ((await ethers.provider.getCode(gainsAddr)) === "0x") fail(`No contract at ${gainsAddr} on Elysium.`);
  const token = new ethers.Contract(gainsAddr, ["function symbol() view returns (string)", "function decimals() view returns (uint8)"], ethers.provider);
  const [symbol, decimals] = await Promise.all([token.symbol(), token.decimals()]);
  console.log(`\n$GAINS token: ${gainsAddr}  symbol ${symbol}, ${decimals} decimals`);

  const [owner] = await ethers.getSigners();
  const { abi } = JSON.parse(fs.readFileSync(path.join(outDir, "GainsBuyback.json"), "utf8"));
  const bb = new ethers.Contract(d.address, abi, owner);

  const current: string = await bb.gains();
  if (current === ZERO) {
    console.log("Setting $GAINS (permanent)…");
    await (await bb.setGains(gainsAddr)).wait();
  } else if (current.toLowerCase() !== gainsAddr.toLowerCase()) {
    fail(`The buyback already uses ${current} as $GAINS; it can't be changed.`);
  }

  // Find a route with liquidity.
  const factory = new ethers.Contract(V3_FACTORY, ["function getPool(address,address,uint24) view returns (address)"], ethers.provider);
  const pool = async (a: string, b: string, fee: number) => {
    try { return (await factory.getPool(a, b, fee)) as string; } catch { return ZERO; }
  };
  let kind = -1;
  let route = "0x";
  for (const fee of V3_FEES) {
    if ((await pool(USDC.address, gainsAddr, fee)) !== ZERO) {
      kind = 0; route = ethers.solidityPacked(["address", "uint24", "address"], [USDC.address, fee, gainsAddr]);
      console.log(`Route: Uniswap v3 USDC/${symbol} ${fee / 10000}%`);
      break;
    }
  }
  if (kind < 0) {
    outer: for (const f1 of V3_FEES)
      if ((await pool(USDC.address, WHYPE.address, f1)) !== ZERO)
        for (const f2 of V3_FEES)
          if ((await pool(WHYPE.address, gainsAddr, f2)) !== ZERO) {
            kind = 0; route = ethers.solidityPacked(["address", "uint24", "address", "uint24", "address"], [USDC.address, f1, WHYPE.address, f2, gainsAddr]);
            console.log(`Route: Uniswap v3 USDC → WHYPE → ${symbol}`);
            break outer;
          }
  }
  if (kind < 0 && process.env.GAINS_V4_POOL) {
    const [fee, spacing, hooks] = process.env.GAINS_V4_POOL.split(",").map((s) => s.trim());
    const key = sortKey(USDC.address, gainsAddr, Number(fee), Number(spacing), hooks || ZERO);
    if (!(await v4PoolLive(ethers, ethers.provider, key))) fail("That v4 pool doesn't exist or has no liquidity.");
    kind = 2; route = ethers.AbiCoder.defaultAbiCoder().encode([KEY], [key]); // UniversalRouter v2.1.2 layout
    console.log(`Route: Uniswap v4 USDC/${symbol} fee ${fee} spacing ${spacing}`);
  }
  if (kind < 0) fail(`No Uniswap pool found for ${symbol} with USDC or WHYPE. Add liquidity, or set GAINS_V4_POOL.`);

  await (await bb.setRoute(kind, route)).wait();
  const pending: bigint = await bb.pendingFrom();
  console.log(pending > 0n
    ? `Route announced; it becomes usable at ${new Date(Number(pending) * 1000).toISOString()} (24h safety delay). Anyone can then call activateRoute().`
    : "✔ Route active.");

  d.gains = gainsAddr;
  fs.writeFileSync(file, JSON.stringify(d, null, 2) + "\n");
  console.log("\nSaved. Commit and push src/lib/contracts/deployed-buyback.json, then restart the keeper.");
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
