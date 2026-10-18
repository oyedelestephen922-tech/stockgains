/**
 * Verify the order book on Blockscout using its own upload API (same as the website form).
 *   npm run verify:blockscout
 * Use this if `npm run verify:orderbook` fails with "Unexpected token '<'".
 */
import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";

const EXPLORER = "https://robinhoodchain.blockscout.com";
const NAME = "StockGainsOrderBook";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const d = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/lib/contracts/deployed-orderbook.json"), "utf8"));
  const address: string = d.orderBook;
  if (!address) throw new Error("No order book address in deployed-orderbook.json.");

  await hre.run("compile", { quiet: true });
  const buildInfo = await hre.artifacts.getBuildInfo(`contracts/${NAME}.sol:${NAME}`);
  if (!buildInfo) throw new Error("Build info not found. Run: npx hardhat compile");

  const already = await status(address);
  if (already) return console.log(`✔ Already verified: ${EXPLORER}/address/${address}?tab=contract`);

  const form = new FormData();
  form.append("compiler_version", `v${buildInfo.solcLongVersion}`);
  form.append("contract_name", NAME);
  form.append("license_type", "mit");
  form.append("autodetect_constructor_args", "true");
  form.append("files[0]", new Blob([JSON.stringify(buildInfo.input)], { type: "application/json" }), "standard-input.json");

  console.log(`Sending source to Blockscout (compiler v${buildInfo.solcLongVersion})…`);
  const res = await fetch(`${EXPLORER}/api/v2/smart-contracts/${address}/verification/via/standard-input`, {
    method: "POST",
    body: form,
  });
  const text = await res.text();
  console.log(`  Blockscout replied (${res.status}): ${text.slice(0, 300)}`);
  if (!res.ok) throw new Error("Blockscout didn't accept the request. Try again in a few minutes.");

  for (let i = 0; i < 12; i++) {
    await sleep(10_000);
    if (await status(address)) return console.log(`✔ Verified: ${EXPLORER}/address/${address}?tab=contract`);
    console.log("  …still processing");
  }
  console.log(`Not confirmed yet. Check ${EXPLORER}/address/${address}?tab=contract in a few minutes.`);
}

async function status(address: string): Promise<boolean> {
  try {
    const r = await fetch(`${EXPLORER}/api/v2/smart-contracts/${address}`);
    if (!r.ok) return false;
    const j = (await r.json()) as { is_verified?: boolean };
    return Boolean(j.is_verified);
  } catch {
    return false;
  }
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
