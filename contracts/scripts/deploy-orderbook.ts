/**
 * Deploy the ElyGains order book to Elysium with YOUR wallets.
 *
 *   npm run deploy:orderbook
 *
 * Reads from contracts/.env (never commit that file):
 *   DEPLOYER_PRIVATE_KEY  funded deployer wallet (pays gas in HYPE, becomes the owner)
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
import { ELYSIUM, STOCKS, UNISWAP, USDC } from "./lib/elysium";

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
  if (Number(chainId) !== ELYSIUM.chainId)
    fail(`Connected to chain ${chainId}, expected Elysium (${ELYSIUM.chainId}). Use: npm run deploy:orderbook`);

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
  console.log("\nElyGains order book deploy");
  console.log("  network      ", ELYSIUM.name, `(${chainId})`);
  console.log("  deployer     ", deployer.address, `${ethers.formatEther(balance)} HYPE`);
  console.log("  owner        ", owner);
  console.log("  keeper       ", keeper);
  console.log("  fee          ", `${feeBps / 100}% to ${feeRecipient}`);
  console.log("  swap router  ", UNISWAP.universalRouter, "(Uniswap UniversalRouter, fixed forever)");

  if (balance === 0n) fail("The deployer wallet has no HYPE for gas on Elysium.");
  if (keeper.toLowerCase() === deployer.address.toLowerCase())
    console.warn("\n⚠ The keeper is the same wallet as the deployer/owner. A separate keeper wallet is safer.");

  if ((await ethers.provider.getCode(UNISWAP.universalRouter)) === "0x") fail("No contract at the UniversalRouter address.");
  if ((await ethers.provider.getCode(UNISWAP.v4PoolManager)) === "0x") fail("No contract at the Uniswap v4 PoolManager address.");

  console.log("\nChecking tokens on-chain…");
  type T = { ticker: string; symbol: string; name: string; address: string; decimals: number };
  const tokens: T[] = [];
  for (const t of [{ ticker: "USDC", ...USDC }, ...STOCKS]) {
    if ((await ethers.provider.getCode(t.address)) === "0x") fail(`${t.symbol}: no contract at ${t.address}`);
    const c = new ethers.Contract(t.address, ERC20, ethers.provider);
    const [symbol, name, decimals] = await Promise.all([c.symbol(), c.name().catch(() => t.name), c.decimals()]);
    if (String(symbol).toLowerCase() !== t.symbol.toLowerCase())
      fail(`${t.address} reports symbol "${symbol}", expected ${t.symbol}. Check scripts/lib/elysium.ts.`);
    tokens.push({ ticker: t.ticker, symbol: String(symbol), name: t.name, address: ethers.getAddress(t.address), decimals: Number(decimals) });
    console.log(`  ✔ ${String(symbol).padEnd(7)} ${t.address}  ${decimals} decimals  (${name})`);
  }
  const usdc = tokens[0];
  const stocks = tokens.slice(1);

  // ---------------------------------------------------------------- deploy
  console.log("\nDeploying ElyGainsOrderBook…");
  const args = [deployer.address, UNISWAP.universalRouter, keeper, feeRecipient, feeBps] as const;
  const Book = await ethers.getContractFactory("ElyGainsOrderBook");
  const book = await Book.deploy(...args);
  const deployTx = book.deploymentTransaction()!;
  await book.waitForDeployment();
  const receipt = await deployTx.wait(1);
  const address = await book.getAddress();
  console.log(`  ✔ deployed at ${address}`);
  console.log(`    ${ELYSIUM.explorer}/address/${address}`);

  // Approve pools BEFORE allow-listing tokens: no order can exist yet, so they're usable at once.
  // (Pools added after the first order wait 24h.)
  console.log("\nApproving Uniswap pools…");
  const approved = await approvePools(ethers, book as any, ethers.provider, stocks, usdc.address);
  if (approved === 0)
    console.warn("  ⚠ No pools approved. Orders can't execute until you add pools (scripts/v4-pools.json) and run: npm run pools");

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
    network: ELYSIUM.name,
    chainId: Number(chainId),
    orderBook: address,
    swapRouter: UNISWAP.universalRouter,
    keeper: ethers.getAddress(keeper),
    owner: ethers.getAddress(owner),
    feeRecipient: ethers.getAddress(feeRecipient),
    feeBps,
    usdc: usdc.address,
    tokens: Object.fromEntries(stocks.map((s) => [s.ticker, s])),
    constructorArgs: [...args],
    deployBlock: receipt?.blockNumber ?? null,
    deployTx: deployTx.hash,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outDir, "deployed-orderbook.json"), JSON.stringify(deployment, null, 2) + "\n");
  const artifact = await hre.artifacts.readArtifact("ElyGainsOrderBook");
  fs.writeFileSync(path.join(outDir, "ElyGainsOrderBook.json"), JSON.stringify({ abi: artifact.abi }, null, 2) + "\n");
  console.log("\nSaved src/lib/contracts/deployed-orderbook.json for the website.");

  // Standard JSON input, for verifying by hand on the explorer if the automatic route fails.
  const buildInfo = await hre.artifacts.getBuildInfo("contracts/ElyGainsOrderBook.sol:ElyGainsOrderBook");
  if (buildInfo) {
    fs.writeFileSync(path.resolve(__dirname, "../standard-input.json"), JSON.stringify(buildInfo.input));
    console.log(`Saved contracts/standard-input.json (compiler v${buildInfo.solcLongVersion}) for manual verification.`);
  }

  // ---------------------------------------------------------------- verify
  if (process.env.VERIFY_SKIP === "1") {
    console.log("\nSkipped verification. Run later with:\n  npm run verify:orderbook");
  } else {
    console.log("\nVerifying source on the explorer…");
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await hre.run("verify:verify", { address, constructorArguments: [...args] });
        console.log(`  ✔ verified: ${ELYSIUM.explorer}/address/${address}`);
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
              "    Your contract is deployed and works. To verify by hand, see contracts/DEPLOY.md (\"Verify by hand\")."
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
