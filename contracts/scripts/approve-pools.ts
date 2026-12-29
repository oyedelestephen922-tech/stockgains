/**
 * Approve newly found Uniswap pools on the deployed order book (owner wallet).
 *   npm run pools
 * Once any order exists, new pools become usable 24 hours after this runs.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { approvePools } from "./lib/pools";

async function main() {
  const d = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/deployed-orderbook.json"), "utf8"));
  if (!d.orderBook) throw new Error("Deploy the order book first.");
  const [owner] = await hre.ethers.getSigners();
  const book = await hre.ethers.getContractAt("StockGainsOrderBook", d.orderBook, owner);
  console.log("Approving pools…");
  const stocks = Object.values(d.tokens as Record<string, { symbol: string; address: string }>);
  const { sellable } = await approvePools(hre.ethers, book as any, hre.ethers.provider, stocks, d.stable.address);
  for (const s of stocks) if (!sellable.has(s.address.toLowerCase())) console.warn(`  ⚠ ${s.symbol}: no usable pool yet`);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
