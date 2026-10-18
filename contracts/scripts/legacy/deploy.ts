import hre from "hardhat";
const { ethers } = hre;
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("==================================================");
  console.log("Deploying Stock Gains Protocol to Robinhood Chain");
  console.log("Deployer:", deployer.address);
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Balance:", ethers.formatEther(balance), "ETH");
  console.log("==================================================");

  const PRICE_PRECISION = 10n ** 8n; // 8 decimals

  // 1. Deploy Mock Tokens
  console.log("\n1. Deploying Mock Tokens...");
  const MockERC20 = await ethers.getContractFactory("MockERC20");

  const usdc = await MockERC20.deploy("USD Coin", "USDC", 6, ethers.parseUnits("10000000", 6));
  await usdc.waitForDeployment();
  const usdcAddress = await usdc.getAddress();
  console.log("USDC deployed at:", usdcAddress);

  const tokens: Record<string, { name: string; symbol: string; initialPrice: bigint; address?: string }> = {
    NVDA: { name: "NVIDIA Tokenized", symbol: "tNVDA", initialPrice: 125n * PRICE_PRECISION },
    AAPL: { name: "Apple Tokenized", symbol: "tAAPL", initialPrice: 228n * PRICE_PRECISION },
    TSLA: { name: "Tesla Tokenized", symbol: "tTSLA", initialPrice: 250n * PRICE_PRECISION },
    MSFT: { name: "Microsoft Tokenized", symbol: "tMSFT", initialPrice: 420n * PRICE_PRECISION },
    AMZN: { name: "Amazon Tokenized", symbol: "tAMZN", initialPrice: 185n * PRICE_PRECISION },
  };

  for (const key of Object.keys(tokens)) {
    const item = tokens[key];
    const contract = await MockERC20.deploy(item.name, item.symbol, 18, ethers.parseEther("1000000"));
    await contract.waitForDeployment();
    item.address = await contract.getAddress();
    console.log(`${item.symbol} deployed at:`, item.address);
  }

  // 2. Deploy Oracle
  console.log("\n2. Deploying Mock Price Oracle...");
  const MockPriceOracle = await ethers.getContractFactory("MockPriceOracle");
  const oracle = await MockPriceOracle.deploy();
  await oracle.waitForDeployment();
  const oracleAddress = await oracle.getAddress();
  console.log("MockPriceOracle deployed at:", oracleAddress);

  // Set prices
  console.log("Setting oracle prices...");
  await oracle.setPrice(usdcAddress, 1n * PRICE_PRECISION);
  for (const key of Object.keys(tokens)) {
    const item = tokens[key];
    if (item.address) {
      await oracle.setPrice(item.address, item.initialPrice);
      console.log(`Set price for ${item.symbol}: $${Number(item.initialPrice) / 1e8}`);
    }
  }

  // Authorize separate Keeper Wallet in Oracle if provided
  const rawKeeperKey = process.env.KEEPER_PRIVATE_KEY?.trim();
  let keeperAddress: string | null = null;
  if (rawKeeperKey) {
    const formattedKeeperKey = rawKeeperKey.startsWith("0x") ? rawKeeperKey : `0x${rawKeeperKey}`;
    const keeperWallet = new ethers.Wallet(formattedKeeperKey);
    keeperAddress = keeperWallet.address;
    console.log(`Authorizing separate Keeper Wallet in Oracle: ${keeperAddress}`);
    await oracle.setKeeper(keeperAddress, true);
  }

  // 3. Deploy Swap Router
  console.log("\n3. Deploying Mock Swap Router...");
  const MockSwapRouter = await ethers.getContractFactory("MockSwapRouter");
  const router = await MockSwapRouter.deploy(oracleAddress);
  await router.waitForDeployment();
  const routerAddress = await router.getAddress();
  console.log("MockSwapRouter deployed at:", routerAddress);

  // Fund router with 5M USDC for swap liquidity
  console.log("Funding Swap Router with 5,000,000 USDC liquidity...");
  await usdc.mint(routerAddress, ethers.parseUnits("5000000", 6));

  // 4. Deploy StockGainsVault
  console.log("\n4. Deploying StockGainsVault...");
  const StockGainsVault = await ethers.getContractFactory("StockGainsVault");
  const vault = await StockGainsVault.deploy(oracleAddress, routerAddress);
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("StockGainsVault deployed at:", vaultAddress);

  // 5. Export contract artifacts to Next.js frontend
  console.log("\n5. Exporting deployment manifests to Next.js frontend...");
  const frontendContractsDir = path.resolve(__dirname, "../../../src/lib/contracts");
  if (!fs.existsSync(frontendContractsDir)) {
    fs.mkdirSync(frontendContractsDir, { recursive: true });
  }

  const deployedConfig = {
    network: "Robinhood Chain Testnet",
    chainId: 46630,
    vault: vaultAddress,
    oracle: oracleAddress,
    router: routerAddress,
    usdc: usdcAddress,
    keeper: keeperAddress,
    tokens: Object.fromEntries(
      Object.entries(tokens).map(([k, v]) => [k, { symbol: v.symbol, name: v.name, address: v.address }])
    ),
    deployedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(frontendContractsDir, "deployed-addresses.json"),
    JSON.stringify(deployedConfig, null, 2)
  );

  // Extract ABIs
  const vaultArtifact = await import("../../artifacts/contracts/StockGainsVault.sol/StockGainsVault.json");
  const erc20Artifact = await import("../../artifacts/contracts/MockERC20.sol/MockERC20.json");
  const oracleArtifact = await import("../../artifacts/contracts/MockPriceOracle.sol/MockPriceOracle.json");
  const routerArtifact = await import("../../artifacts/contracts/MockSwapRouter.sol/MockSwapRouter.json");

  fs.writeFileSync(
    path.join(frontendContractsDir, "StockGainsVault.json"),
    JSON.stringify(vaultArtifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(frontendContractsDir, "MockERC20.json"),
    JSON.stringify(erc20Artifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(frontendContractsDir, "MockPriceOracle.json"),
    JSON.stringify(oracleArtifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(frontendContractsDir, "MockSwapRouter.json"),
    JSON.stringify(routerArtifact.abi, null, 2)
  );

  console.log("Successfully exported to:", frontendContractsDir);
  console.log("==================================================");
  console.log("Deployment Complete!");
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
