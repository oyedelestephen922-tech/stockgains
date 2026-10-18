/**
 * Deploy the Stock Gains order book to Robinhood Chain with YOUR wallets.
 *
 *   npm run deploy:orderbook
 *
 * Reads from contracts/.env (never commit that file):
 *   DEPLOYER_PRIVATE_KEY  funded deployer wallet (pays gas, becomes the owner)
 *   KEEPER_ADDRESS        keeper wallet ADDRESS only (its key stays on the keeper machine)
 *   FEE_RECIPIENT         optional, defaults to the deployer
 *   FEE_BPS               optional protocol fee in basis points, 0-100 (max 1%), default 0
 *   OWNER_ADDRESS         optional, owner if not the deployer (e.g. a hardware wallet or Safe)
 *   BLOCKSCOUT_SKIP=1     optional, skip explorer verification
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { approvePools } from "./lib/pools";

const { ethers } = hre;

const CHAINS: Record<number, { name: string; explorer: string }> = {
  4663: { name: "Robinhood Chain", explorer: "https://robinhoodchain.blockscout.com" },
  46630: { name: "Robinhood Chain Testnet", explorer: "https://explorer.testnet.chain.robinhood.com" },
};

// Uniswap UniversalRouter on Robinhood Chain (developers.uniswap.org deployments page).
const UNIVERSAL_ROUTER = "0x8876789976decbfcbbbe364623c63652db8c0904";

// Canonical Robinhood stock tokens (checked against api.robinhood.com/rhj prices/assets)
// and Paxos USDG (docs.robinhood.com/chain/contracts). Tokens with the same ticker at
// other addresses are NOT Robinhood stock tokens.
const USDG = { symbol: "USDG", address: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" };
const STOCKS = [
  { symbol: "TSLA", name: "Tesla", address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d" },
  { symbol: "NVDA", name: "NVIDIA", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC" },
  { symbol: "AAPL", name: "Apple", address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9" },
  { symbol: "PLTR", name: "Palantir", address: "0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A" },
  { symbol: "META", name: "Meta", address: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35" },
  { symbol: "GOOGL", name: "Alphabet", address: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF", address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C" },
];

const ERC20 = ["function symbol() view returns (string)", "function decimals() view returns (uint8)"];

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
  const chain = CHAINS[Number(chainId)];
  if (!chain) fail(`Connected to chain ${chainId}. Use --network robinhoodMainnet (4663) or robinhoodTestnet (46630).`);
  const mainnet = Number(chainId) === 4663;

  const [deployer] = await ethers.getSigners();
  const keeper = (process.env.KEEPER_ADDRESS || "").trim();
  if (!ethers.isAddress(keeper)) fail("KEEPER_ADDRESS is missing or not a valid address.");
  const owner = (process.env.OWNER_ADDRESS || "").trim() || deployer.address;
  if (!ethers.isAddress(owner)) fail("OWNER_ADDRESS is not a valid address.");
  const feeRecipient = (process.env.FEE_RECIPIENT || "").trim() || deployer.address;
  if (!ethers.isAddress(feeRecipient)) fail("FEE_RECIPIENT is not a valid address.");
  const feeBps = Number(process.env.FEE_BPS ?? 0);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 100) fail("FEE_BPS must be a whole number from 0 to 100.");

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("\nStock Gains order book deploy");
  console.log("  network      ", chain.name, `(${chainId})`);
  console.log("  deployer     ", deployer.address, `${ethers.formatEther(balance)} ETH`);
  console.log("  owner        ", owner);
  console.log("  keeper       ", keeper);
  console.log("  fee          ", `${feeBps / 100}% to ${feeRecipient}`);
  console.log("  swap router  ", UNIVERSAL_ROUTER, "(Uniswap UniversalRouter, fixed forever)");

  if (balance === 0n) fail("The deployer wallet has no ETH for gas on this network.");
  if (keeper.toLowerCase() === deployer.address.toLowerCase())
    console.warn("\n⚠ The keeper is the same wallet as the deployer/owner. A separate keeper wallet is safer.");

  if (!mainnet) fail("Testnet has no canonical stock tokens or Uniswap router. Deploy to mainnet, or adapt this script with testnet addresses.");

  if ((await ethers.provider.getCode(UNIVERSAL_ROUTER)) === "0x") fail("No contract at the UniversalRouter address.");

  console.log("\nChecking tokens on-chain…");
  const tokens: Record<string, { symbol: string; name: string; address: string; decimals: number }> = {};
  for (const t of [{ ...USDG, name: "Global Dollar" }, ...STOCKS]) {
    if ((await ethers.provider.getCode(t.address)) === "0x") fail(`${t.symbol}: no contract at ${t.address}`);
    const c = new ethers.Contract(t.address, ERC20, ethers.provider);
    const [symbol, decimals] = await Promise.all([c.symbol(), c.decimals()]);
    if (String(symbol).toUpperCase() !== t.symbol) fail(`${t.address} reports symbol ${symbol}, expected ${t.symbol}.`);
    tokens[t.symbol] = { symbol: t.symbol, name: t.name, address: ethers.getAddress(t.address), decimals: Number(decimals) };
    console.log(`  ✔ ${t.symbol.padEnd(5)} ${t.address}  ${decimals} decimals`);
  }

  // ---------------------------------------------------------------- deploy
  console.log("\nDeploying StockGainsOrderBook…");
  const args = [deployer.address, UNIVERSAL_ROUTER, keeper, feeRecipient, feeBps] as const;
  const Book = await ethers.getContractFactory("StockGainsOrderBook");
  const book = await Book.deploy(...args);
  const deployTx = book.deploymentTransaction()!;
  await book.waitForDeployment();
  const receipt = await deployTx.wait(1);
  const address = await book.getAddress();
  console.log(`  ✔ deployed at ${address}`);
  console.log(`    ${chain.explorer}/address/${address}`);

  // Approve pools BEFORE allow-listing tokens: no order can exist yet, so they're usable at once.
  // (Pools added after the first order wait 24h.)
  console.log("\nApproving Uniswap pools…");
  const approved = await approvePools(ethers, book as any, ethers.provider, STOCKS, USDG.address);
  if (approved === 0)
    console.warn("  ⚠ No pools approved. Orders can't execute until you add pools (scripts/v4-pools.json) and run: npm run pools");

  console.log("\nAllow-listing tokens…");
  for (const t of Object.values(tokens)) {
    const tx = await book.setToken(t.address, true);
    await tx.wait();
    console.log(`  ✔ ${t.symbol}`);
  }

  if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
    const tx = await book.transferOwnership(owner);
    await tx.wait();
    console.log(`\nOwnership offered to ${owner}. That wallet must call acceptOwnership() to take over.`);
  }

  // ---------------------------------------------------------------- export for the website
  const outDir = path.resolve(__dirname, "../../src/lib/contracts");
  const deployment = {
    network: chain.name,
    chainId: Number(chainId),
    orderBook: address,
    swapRouter: UNIVERSAL_ROUTER,
    keeper: ethers.getAddress(keeper),
    owner: ethers.getAddress(owner),
    feeRecipient: ethers.getAddress(feeRecipient),
    feeBps,
    usdg: tokens.USDG.address,
    tokens: Object.fromEntries(STOCKS.map((s) => [s.symbol, tokens[s.symbol]])),
    constructorArgs: [...args],
    deployBlock: receipt?.blockNumber ?? null,
    deployTx: deployTx.hash,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outDir, "deployed-orderbook.json"), JSON.stringify(deployment, null, 2) + "\n");
  const artifact = await hre.artifacts.readArtifact("StockGainsOrderBook");
  fs.writeFileSync(path.join(outDir, "StockGainsOrderBook.json"), JSON.stringify({ abi: artifact.abi }, null, 2) + "\n");
  console.log("\nSaved src/lib/contracts/deployed-orderbook.json for the website.");

  // ---------------------------------------------------------------- verify
  if (process.env.BLOCKSCOUT_SKIP === "1") {
    console.log("\nSkipped verification. Run later with:\n  npm run verify:orderbook");
    return;
  }
  console.log("\nVerifying source on Blockscout…");
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await hre.run("verify:verify", { address, constructorArguments: [...args] });
      console.log(`  ✔ verified: ${chain.explorer}/address/${address}?tab=contract`);
      break;
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (/already verified/i.test(msg)) {
        console.log("  ✔ already verified");
        break;
      }
      if (attempt === 5) {
        console.warn(`  ⚠ verification failed: ${msg}\n    Retry later with: npm run verify:orderbook`);
        break;
      }
      console.log(`  …explorer not ready (attempt ${attempt}/5), retrying in 20s`);
      await sleep(20_000);
    }
  }

  console.log("\nDone. Next: commit src/lib/contracts/deployed-orderbook.json and push, then start the keeper.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
