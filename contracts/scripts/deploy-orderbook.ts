/**
 * Deploy the StockGains order book to Ink with YOUR wallets.
 *
 *   npm run deploy:orderbook
 *
 * Reads from contracts/.env (never commit that file):
 *   DEPLOYER_PRIVATE_KEY  funded deployer wallet (pays gas in ETH on Ink, becomes the owner)
 *   KEEPER_ADDRESS        keeper wallet ADDRESS only (its key stays on the keeper machine)
 *   FEE_RECIPIENT         optional, defaults to the deployer
 *   FEE_BPS               optional protocol fee in basis points, 0-100 (max 1%), default 0
 *   OWNER_ADDRESS         optional, owner if not the deployer (e.g. a hardware wallet or Safe)
 *   VERIFY_SKIP=1         optional, skip explorer verification
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { approvePools } from "./lib/pools";
import { INK, STABLE, STOCKS, UNISWAP } from "./lib/ink";
import { readRetry, waitUntilLive } from "./lib/retry";

const { ethers } = hre;

const ERC20 = [
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "function decimals() view returns (uint8)",
];

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // ---------------------------------------------------------------- checks
  const key = (process.env.DEPLOYER_PRIVATE_KEY || "").trim();
  if (!key || /^(0x)?0*1$/.test(key)) fail("DEPLOYER_PRIVATE_KEY is missing from contracts/.env.");

  const { chainId } = await ethers.provider.getNetwork();
  if (Number(chainId) !== INK.chainId)
    fail(`Connected to chain ${chainId}, expected Ink (${INK.chainId}). Use: npm run deploy:orderbook`);

  const [deployer] = await ethers.getSigners();
  const keeper = (process.env.KEEPER_ADDRESS || "").trim();
  if (!ethers.isAddress(keeper)) fail("KEEPER_ADDRESS is missing or not a valid address.");
  const owner = (process.env.OWNER_ADDRESS || "").trim() || deployer.address;
  if (!ethers.isAddress(owner)) fail("OWNER_ADDRESS is not a valid address.");
  const feeRecipient = (process.env.FEE_RECIPIENT || "").trim() || deployer.address;
  if (!ethers.isAddress(feeRecipient)) fail("FEE_RECIPIENT is not a valid address.");
  const feeBps = Number(process.env.FEE_BPS || 0);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 100) fail("FEE_BPS must be a whole number from 0 to 100.");

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("\nStockGains order book deploy");
  console.log("  network      ", INK.name, `(${chainId})`);
  console.log("  deployer     ", deployer.address, `${ethers.formatEther(balance)} ${INK.gas}`);
  console.log("  owner        ", owner);
  console.log("  keeper       ", keeper);
  console.log("  fee          ", `${feeBps / 100}% to ${feeRecipient}`);
  console.log("  swap router  ", UNISWAP.universalRouter, "(Uniswap UniversalRouter, fixed forever)");

  if (balance === 0n) fail(`The deployer wallet has no ${INK.gas} for gas on Ink.`);
  if (keeper.toLowerCase() === deployer.address.toLowerCase())
    console.warn("\n⚠ The keeper is the same wallet as the deployer/owner. A separate keeper wallet is safer.");

  if ((await ethers.provider.getCode(UNISWAP.universalRouter)) === "0x") fail("No contract at the UniversalRouter address.");
  if ((await ethers.provider.getCode(UNISWAP.v4PoolManager)) === "0x") fail("No contract at the Uniswap v4 PoolManager address.");
  if ((await ethers.provider.getCode(UNISWAP.v3Factory)) === "0x") fail("No contract at the Uniswap v3 factory address.");

  console.log("\nChecking tokens on-chain…");
  type T = { ticker: string; symbol: string; name: string; address: string; decimals: number };
  async function check(t: { ticker: string; symbol: string; name: string; address: string }): Promise<T | string> {
    if (!ethers.isAddress(t.address) || (await ethers.provider.getCode(t.address)) === "0x") return `no contract at ${t.address}`;
    const c = new ethers.Contract(t.address, ERC20, ethers.provider);
    const [symbol, decimals] = await Promise.all([c.symbol(), c.decimals()]).catch(() => ["", -1]);
    if (String(symbol).toLowerCase() !== t.symbol.toLowerCase()) return `${t.address} reports symbol "${symbol}", expected ${t.symbol}`;
    return { ticker: t.ticker, symbol: String(symbol), name: t.name, address: ethers.getAddress(t.address), decimals: Number(decimals) };
  }
  const st = await check({ ticker: STABLE.symbol, ...STABLE });
  if (typeof st === "string") fail(`${STABLE.symbol}: ${st}. Check scripts/lib/ink.ts.`);
  if (st.decimals !== STABLE.decimals) fail(`${STABLE.symbol} has ${st.decimals} decimals on-chain, expected ${STABLE.decimals}.`);
  const stable = st;
  console.log(`  ✔ ${stable.symbol.padEnd(7)} ${stable.address}  ${stable.decimals} decimals  (${STABLE.name}, what orders pay out in)`);
  const stocks: T[] = [];
  for (const s of STOCKS) {
    const r = await check(s);
    if (typeof r === "string") {
      console.warn(`  ⚠ ${s.symbol}: ${r}. Skipped (fix its address in scripts/lib/ink.ts to add it).`);
      continue;
    }
    stocks.push(r);
    console.log(`  ✔ ${r.symbol.padEnd(7)} ${r.address}  ${r.decimals} decimals  (${s.name})`);
  }
  if (stocks.length === 0) fail("None of the stock tokens checked out on-chain. Check scripts/lib/ink.ts.");
  const tokens: T[] = [stable, ...stocks];

  // ---------------------------------------------------------------- deploy
  // RESUME_ORDERBOOK=0x... continues setting up an order book that was already deployed
  // (e.g. if a previous run stopped after the deploy), instead of deploying a second one.
  const resume = (process.env.RESUME_ORDERBOOK || "").trim();
  let book: any;
  let args: readonly [string, string, string, string, number];
  let deployTxHash = "";
  let deployBlock: number | null = null;
  if (resume) {
    if (!ethers.isAddress(resume)) fail("RESUME_ORDERBOOK isn't a valid address.");
    console.log(`\nContinuing setup of the order book already deployed at ${resume}…`);
    book = await ethers.getContractAt("StockGainsOrderBook", resume);
    await waitUntilLive(ethers.provider, resume, () => book.owner());
    const [o, r, k, fr, fb] = await Promise.all([
      readRetry(() => book.owner()), readRetry(() => book.swapRouter()), readRetry(() => book.keeper()),
      readRetry(() => book.feeRecipient()), readRetry(() => book.feeBps()),
    ]);
    if (String(o).toLowerCase() !== deployer.address.toLowerCase()) fail(`That order book is owned by ${o}, not this deployer (${deployer.address}).`);
    if (String(r).toLowerCase() !== UNISWAP.universalRouter.toLowerCase()) fail(`That order book uses router ${r}, not the Ink UniversalRouter.`);
    if (String(k).toLowerCase() !== keeper.toLowerCase()) fail(`That order book's keeper is ${k}, but KEEPER_ADDRESS is ${keeper}.`);
    if (Number(await readRetry(() => book.activeOrderCount())) !== 0) fail("That order book already has orders; set it up with npm run pools instead.");
    args = [String(o), String(r), String(k), String(fr), Number(fb)] as const;
    deployTxHash = (process.env.RESUME_DEPLOY_TX || "").trim();
  } else {
    console.log("\nDeploying StockGainsOrderBook…");
    args = [deployer.address, UNISWAP.universalRouter, keeper, feeRecipient, feeBps] as const;
    const Book = await ethers.getContractFactory("StockGainsOrderBook");
    book = await Book.deploy(...args);
    const deployTx = book.deploymentTransaction()!;
    await book.waitForDeployment();
    const receipt = await deployTx.wait(2);
    deployTxHash = deployTx.hash;
    deployBlock = receipt?.blockNumber ?? null;
    console.log(`  ✔ deployed at ${await book.getAddress()}`);
    // The public RPC can lag a few seconds behind a new contract: wait until it answers.
    await waitUntilLive(ethers.provider, await book.getAddress(), () => book.owner());
  }
  const address = await book.getAddress();
  console.log(`    ${INK.explorer}/address/${address}`);

  // Approve pools BEFORE allow-listing tokens: no order can exist yet, so they're usable at once.
  // (Pools added after the first order wait 24h.)
  console.log("\nApproving Uniswap pools…");
  const { count: approved, sellable } = await approvePools(ethers, book as any, ethers.provider, stocks, stable.address);
  if (approved === 0)
    console.warn("  ⚠ No pools approved. Orders can't execute until you add pools (scripts/v4-pools.json) and run: npm run pools");
  // Only list stocks that can actually be sold, so nobody locks tokens in an order that can't fill.
  for (const s of stocks.filter((t) => !sellable.has(t.address.toLowerCase())))
    console.warn(`  ⚠ ${s.symbol}: no Uniswap pool to ${stable.symbol} found, not listed. Add a pool later, then: npm run pools`);
  const listed = stocks.filter((t) => sellable.has(t.address.toLowerCase()));
  if (listed.length === 0) fail("No stock has a usable Uniswap pool, so nothing could be sold. Nothing was allow-listed.");
  tokens.splice(1, tokens.length - 1, ...listed);

  console.log("\nAllow-listing tokens…");
  for (const t of tokens) {
    await (await book.setToken(t.address, true)).wait();
    console.log(`  ✔ ${t.symbol}`);
  }

  if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
    await (await book.transferOwnership(owner)).wait();
    console.log(`\nOwnership offered to ${owner}. That wallet must call acceptOwnership() to take over.`);
  }

  // ---------------------------------------------------------------- export for the website
  const outDir = path.resolve(__dirname, "../../src/lib/contracts");
  const deployment = {
    network: INK.name,
    chainId: Number(chainId),
    orderBook: address,
    swapRouter: UNISWAP.universalRouter,
    keeper: ethers.getAddress(keeper),
    owner: ethers.getAddress(owner),
    feeRecipient: ethers.getAddress(feeRecipient),
    feeBps,
    stable: { symbol: stable.symbol, name: STABLE.name, address: stable.address, decimals: stable.decimals },
    tokens: Object.fromEntries(listed.map((s) => [s.ticker, s])),
    constructorArgs: [...args],
    deployBlock,
    deployTx: deployTxHash,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outDir, "deployed-orderbook.json"), JSON.stringify(deployment, null, 2) + "\n");
  const artifact = await hre.artifacts.readArtifact("StockGainsOrderBook");
  fs.writeFileSync(path.join(outDir, "StockGainsOrderBook.json"), JSON.stringify({ abi: artifact.abi }, null, 2) + "\n");
  console.log("\nSaved src/lib/contracts/deployed-orderbook.json for the website.");

  // Standard JSON input, for verifying by hand on the explorer if the automatic route fails.
  const buildInfo = await hre.artifacts.getBuildInfo("contracts/StockGainsOrderBook.sol:StockGainsOrderBook");
  if (buildInfo) {
    fs.writeFileSync(path.resolve(__dirname, "../standard-input.json"), JSON.stringify(buildInfo.input));
    console.log(`Saved contracts/standard-input.json (compiler v${buildInfo.solcLongVersion}) for manual verification.`);
  }

  // ---------------------------------------------------------------- verify
  if (process.env.VERIFY_SKIP === "1") {
    console.log("\nSkipped verification. Run later with:\n  npm run verify");
  } else {
    console.log("\nVerifying source on the explorer…");
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await hre.run("verify:verify", { address, contract: "contracts/StockGainsOrderBook.sol:StockGainsOrderBook", constructorArguments: [...args] });
        console.log(`  ✔ verified: ${INK.explorer}/address/${address}?tab=contract`);
        break;
      } catch (e: any) {
        const msg = String(e?.message || e);
        if (/already verified/i.test(msg)) {
          console.log("  ✔ already verified");
          break;
        }
        if (attempt === 3) {
          console.warn(
            `  ⚠ automatic verification didn't work (${msg.split("\n")[0]}).\n` +
              "    Your contract is deployed and works. Verify it later with: npm run verify"
          );
          break;
        }
        console.log(`  …explorer not ready (attempt ${attempt}/3), retrying in 20s`);
        await sleep(20_000);
      }
    }
  }

  console.log("\nDone. Next: commit src/lib/contracts/deployed-orderbook.json and push, then start the keeper.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
