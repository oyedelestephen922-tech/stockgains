/**
 * Verify the deployed StockGains contracts on the Ink explorer (Blockscout, no API key needed).
 *   npm run verify
 * Uses the files written by the deploy scripts in src/lib/contracts/.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { INK } from "./lib/ink";

const dir = path.resolve(__dirname, "../../src/lib/contracts");
const read = (f: string) => (fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) : null);

const link = (address: string) => `${INK.explorer}/address/${address}?tab=contract`;

async function verify(label: string, contract: string, address: string, constructorArguments: unknown[]) {
  // 1) Sourcify (no key needed; the Ink explorer picks it up)
  try {
    await hre.run("verify:sourcify", { address, contract });
    console.log(`✔ ${label} verified on Sourcify: ${link(address)}`);
    return true;
  } catch (e: any) {
    const msg = String(e?.message || e);
    if (/already verified|already partially verified/i.test(msg)) {
      console.log(`✔ ${label} already verified: ${link(address)}`);
      return true;
    }
    console.warn(`  … Sourcify didn't take it (${msg.split("\n")[0]}). Trying the Ink explorer…`);
  }
  // 2) The Ink explorer's own API
  try {
    await hre.run("verify:verify", { address, contract, constructorArguments });
    console.log(`✔ ${label} verified on the Ink explorer: ${link(address)}`);
    return true;
  } catch (e: any) {
    const msg = String(e?.message || e);
    if (/already verified/i.test(msg)) {
      console.log(`✔ ${label} already verified: ${link(address)}`);
      return true;
    }
    console.warn(`⚠ ${label}: verification didn't work (${msg.split("\n")[0]}).`);
    return false;
  }
}

async function main() {
  const book = read("deployed-orderbook.json");
  if (!book?.orderBook) throw new Error("deployed-orderbook.json has no order book. Deploy first.");
  if (book.chainId !== INK.chainId) throw new Error(`deployed-orderbook.json is for chain ${book.chainId}, not Ink. Deploy first.`);
  await verify("StockGainsOrderBook", "contracts/StockGainsOrderBook.sol:StockGainsOrderBook", book.orderBook, book.constructorArgs);
  const bb = read("deployed-buyback.json");
  if (bb?.address && bb.chainId === INK.chainId)
    await verify("GainsBuyback", "contracts/GainsBuyback.sol:GainsBuyback", bb.address, bb.constructorArgs);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
