/**
 * Re-run Blockscout verification for the deployed order book.
 *   npm run verify:orderbook
 * Uses src/lib/contracts/deployed-orderbook.json written by the deploy script.
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const file = path.resolve(__dirname, "../../src/lib/contracts/deployed-orderbook.json");
  if (!fs.existsSync(file)) throw new Error("deployed-orderbook.json not found. Deploy first.");
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  try {
    await hre.run("verify:verify", { address: d.orderBook, constructorArguments: d.constructorArgs });
  } catch (e: any) {
    if (!/already verified/i.test(String(e?.message))) throw e;
  }
  console.log("Verified:", d.orderBook);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
