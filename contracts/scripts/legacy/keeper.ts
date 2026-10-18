import hre from "hardhat";
const { ethers } = hre;
import * as fs from "fs";
import * as path from "path";

async function main() {
  const rawKeeperKey = process.env.KEEPER_PRIVATE_KEY?.trim() || "";
  let keeper;
  if (rawKeeperKey) {
    const key = rawKeeperKey.startsWith("0x") ? rawKeeperKey : `0x${rawKeeperKey}`;
    keeper = new ethers.Wallet(key, ethers.provider);
  } else {
    const signers = await ethers.getSigners();
    keeper = signers[0];
  }
  const keeperAddress = await keeper.getAddress();

  console.log("==================================================");
  console.log("Starting Stock Gains Keeper Bot on Robinhood Chain");
  console.log("Keeper Address:", keeperAddress);
  const balance = await ethers.provider.getBalance(keeperAddress);
  console.log("Keeper Balance:", ethers.formatEther(balance), "ETH");
  if (balance === 0n) {
    console.warn("⚠️ Warning: Keeper wallet has 0 ETH for gas!");
    console.warn("Get testnet ETH: https://faucet.testnet.chain.robinhood.com");
  }
  console.log("==================================================");

  const deployedPath = path.resolve(__dirname, "../../../src/lib/contracts/deployed-addresses.json");
  if (!fs.existsSync(deployedPath)) {
    throw new Error("deployed-addresses.json not found. Run deployment first.");
  }
  const deployed = JSON.parse(fs.readFileSync(deployedPath, "utf-8"));

  const code = await ethers.provider.getCode(deployed.vault);
  if (code === "0x") {
    console.warn(`No contract deployed at ${deployed.vault} on this network. Please deploy first using deploy.ts.`);
    return;
  }

  const vault = await ethers.getContractAt("StockGainsVault", deployed.vault, keeper);
  const oracle = await ethers.getContractAt("IPriceOracle", deployed.oracle, keeper);

  const activeOrderIds: bigint[] = await vault.getActiveOrders();
  console.log(`Active Orders in Vault: ${activeOrderIds.length}`);

  for (const orderId of activeOrderIds) {
    try {
      const order = await vault.getOrder(orderId);
      const [currentPrice, updatedAt] = await oracle.getPrice(order.tokenIn);

      const targetPrice = order.targetPrice;
      const currentUSD = Number(currentPrice) / 1e8;
      const targetUSD = Number(targetPrice) / 1e8;

      console.log(`\nChecking Order #${orderId}:`);
      console.log(` - Current Price: $${currentUSD.toFixed(2)}`);
      console.log(` - Target Price:  $${targetUSD.toFixed(2)}`);

      if (currentPrice >= targetPrice) {
        console.log(`🎯 TARGET REACHED! Executing Order #${orderId}...`);
        const tx = await vault.executeOrder(orderId, 0);
        console.log(`Transaction sent: ${tx.hash}`);
        const receipt = await tx.wait();
        console.log(`✅ Order #${orderId} executed in block ${receipt?.blockNumber}!`);
      } else {
        const distance = ((targetUSD - currentUSD) / currentUSD) * 100;
        console.log(` - Still watching (${distance.toFixed(1)}% to target)`);
      }
    } catch (err) {
      console.error(`Error processing Order #${orderId}:`, err);
    }
  }

  console.log("\n==================================================");
  console.log("Keeper cycle complete.");
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
