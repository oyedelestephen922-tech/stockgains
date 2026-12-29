/**
 * Create brand-new deployer and keeper wallets ON THIS COMPUTER and put them in contracts/.env.
 *
 *   npm run new-wallet        (or: npm run new wallet)
 *
 * - Private keys are written ONLY to contracts/.env (git-ignored). They are never printed.
 * - Recovery phrases go to contracts/.env.recovery (also git-ignored) so you can import the
 *   wallets into MetaMask/Rabby later. Keep that file private; never share it or paste it anywhere.
 * - If .env already has wallet keys, the old file is backed up first (contracts/.env.backup-<time>),
 *   so wallets that own earlier contracts are never lost.
 * Only the new PUBLIC addresses are shown, so you can send ETH on Ink to them for gas.
 */
const fs = require("fs");
const path = require("path");
const { Wallet } = require("ethers");

const dir = path.resolve(__dirname, "..");
const envFile = path.join(dir, ".env");
const exampleFile = path.join(dir, ".env.example");
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");

function setVar(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, "m");
  return re.test(text) ? text.replace(re, line) : text.replace(/\s*$/, "\n") + line + "\n";
}
const getVar = (text, key) => {
  const m = text.match(new RegExp(`^\\s*${key}\\s*=(.*)$`, "m"));
  return m ? m[1].trim() : "";
};

let text = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : fs.existsSync(exampleFile) ? fs.readFileSync(exampleFile, "utf8") : "";

const hadKeys = ["DEPLOYER_PRIVATE_KEY", "KEEPER_PRIVATE_KEY"].some((k) => getVar(text, k));
if (hadKeys && fs.existsSync(envFile)) {
  const backup = path.join(dir, `.env.backup-${stamp}`);
  fs.copyFileSync(envFile, backup);
  console.log(`\nYour old .env (with your previous wallets) was saved to: contracts\\${path.basename(backup)}`);
  console.log("Keep it: those wallets still own any contracts you deployed before.");
}

const deployer = Wallet.createRandom();
const keeper = Wallet.createRandom();

text = setVar(text, "DEPLOYER_PRIVATE_KEY", deployer.privateKey);
text = setVar(text, "KEEPER_ADDRESS", keeper.address);
text = setVar(text, "KEEPER_PRIVATE_KEY", keeper.privateKey);
// A fresh deploy with new wallets: start with the fee off (deploy:buyback sets it) and no $GAINS yet.
text = setVar(text, "FEE_BPS", "0");
text = setVar(text, "FEE_RECIPIENT", "");
text = setVar(text, "OWNER_ADDRESS", "");
fs.writeFileSync(envFile, text);

const recovery = path.join(dir, ".env.recovery");
const note =
  `# StockGains wallets created ${new Date().toISOString()} — PRIVATE. Never share or paste this anywhere.\n` +
  `# Import into a wallet app with the 12-word phrase if you ever need to.\n` +
  `DEPLOYER_ADDRESS=${deployer.address}\nDEPLOYER_PHRASE=${deployer.mnemonic.phrase}\n` +
  `KEEPER_ADDRESS=${keeper.address}\nKEEPER_PHRASE=${keeper.mnemonic.phrase}\n\n`;
fs.appendFileSync(recovery, note);

console.log("\n✔ New wallets created on this computer and saved in contracts\\.env");
console.log("  (12-word recovery phrases saved in contracts\\.env.recovery — keep it private)\n");
console.log("  Deployer (owner) address:", deployer.address);
console.log("  Keeper address:          ", keeper.address);
console.log("\nNext: send a little ETH on Ink to BOTH addresses for gas, then run:  npm run balance\n");
