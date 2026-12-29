/**
 * Deploy the $GAINS buyback & burn contract and send the order book's fees to it.
 *
 *   npm run deploy:buyback
 *
 * Reads from contracts/.env:
 *   DEPLOYER_PRIVATE_KEY   the order book owner (it must change the fee settings)
 *   BUYBACK_FEE_BPS        protocol fee for the buyback, 1-100 (0.01%-1%). Required.
 *   BUYBACK_MAX_PER_BUY    optional, most USDG spent in one buy, default 100
 *
 * The keeper wallet (the order book's keeper) becomes the buyback operator.
 * $GAINS isn't set here: run `npm run buyback:gains` once $GAINS is live on Ink.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { INK, UNISWAP } from "./lib/ink";

const { ethers } = hre;

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (Number(chainId) !== INK.chainId) fail(`Connected to chain ${chainId}, expected Ink (${INK.chainId}).`);

  const outDir = path.resolve(__dirname, "../../src/lib/contracts");
  const bookFile = path.join(outDir, "deployed-orderbook.json");
  const d = JSON.parse(fs.readFileSync(bookFile, "utf8"));
  if (!d.orderBook || d.chainId !== INK.chainId) fail("Deploy the order book on Ink first (npm run deploy:orderbook).");
  const stable = d.stable as { symbol: string; address: string; decimals: number };

  const feeBps = Number(process.env.BUYBACK_FEE_BPS);
  if (!Number.isInteger(feeBps) || feeBps < 1 || feeBps > 100)
    fail("Set BUYBACK_FEE_BPS in contracts/.env to a whole number from 1 to 100 (25 = 0.25%).");
  const maxPerBuy = ethers.parseUnits(String(process.env.BUYBACK_MAX_PER_BUY || "100"), stable.decimals);

  const [deployer] = await ethers.getSigners();
  const { abi: bookAbi } = JSON.parse(fs.readFileSync(path.join(outDir, "StockGainsOrderBook.json"), "utf8"));
  const book = new ethers.Contract(d.orderBook, bookAbi, deployer);
  const owner: string = await book.owner();
  if (owner.toLowerCase() !== deployer.address.toLowerCase())
    fail(`This wallet (${deployer.address}) isn't the order book owner (${owner}).`);
  const keeper: string = await book.keeper();

  console.log("\n$GAINS buyback deploy");
  console.log("  network      ", INK.name, `(${chainId})`);
  console.log("  owner        ", deployer.address, `${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ${INK.gas}`);
  console.log("  operator     ", keeper, "(the order book keeper)");
  console.log("  order book   ", d.orderBook);
  console.log("  fee          ", `${feeBps / 100}% of each executed order → buyback`);
  console.log("  fee token    ", stable.symbol, stable.address);
  console.log("  max per buy  ", `${ethers.formatUnits(maxPerBuy, stable.decimals)} ${stable.symbol}`);

  console.log("\nDeploying GainsBuyback…");
  const args = [deployer.address, UNISWAP.universalRouter, stable.address, keeper, maxPerBuy] as const;
  const bb = await (await ethers.getContractFactory("GainsBuyback")).deploy(...args);
  const tx = bb.deploymentTransaction()!;
  await bb.waitForDeployment();
  await tx.wait(1);
  const address = await bb.getAddress();
  console.log(`  ✔ deployed at ${address}`);
  console.log(`    ${INK.explorer}/address/${address}`);

  console.log("\nSending order book fees to the buyback…");
  await (await book.setFee(address, feeBps)).wait();
  console.log(`  ✔ order book fee: ${feeBps / 100}% → ${address}`);

  const art = await hre.artifacts.readArtifact("GainsBuyback");
  fs.writeFileSync(path.join(outDir, "GainsBuyback.json"), JSON.stringify({ abi: art.abi }, null, 2) + "\n");
  fs.writeFileSync(
    path.join(outDir, "deployed-buyback.json"),
    JSON.stringify(
      { network: INK.name, chainId: Number(chainId), address, operator: keeper, feeBps, maxPerBuy: maxPerBuy.toString(),
        gains: "", constructorArgs: args.map((a) => (typeof a === "bigint" ? a.toString() : a)), deployTx: tx.hash, deployedAt: new Date().toISOString() },
      null, 2
    ) + "\n"
  );
  d.feeBps = feeBps;
  d.feeRecipient = address;
  fs.writeFileSync(bookFile, JSON.stringify(d, null, 2) + "\n");
  console.log("\nSaved src/lib/contracts/deployed-buyback.json and updated the order book fee for the website.");

  const buildInfo = await hre.artifacts.getBuildInfo("contracts/GainsBuyback.sol:GainsBuyback");
  if (buildInfo) {
    fs.writeFileSync(path.resolve(__dirname, "../standard-input-buyback.json"), JSON.stringify(buildInfo.input));
    console.log("Saved contracts/standard-input-buyback.json for verification.");
  }

  console.log("\nVerifying source on the explorer…");
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await hre.run("verify:verify", { address, contract: "contracts/GainsBuyback.sol:GainsBuyback", constructorArguments: [...args] });
      console.log("  ✔ verified");
      break;
    } catch (e: any) {
      if (/already verified/i.test(String(e?.message))) break;
      if (attempt === 2) console.warn("  ⚠ automatic verification didn't work. The contract is live; verify it later with: npm run verify");
      else await sleep(20_000);
    }
  }

  console.log("\nDone. Next: commit and push src/lib/contracts, then restart the keeper.");
  console.log("When $GAINS is live on Ink: put GAINS_ADDRESS in .env and run npm run buyback:gains");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
