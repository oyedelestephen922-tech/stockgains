import hre from "hardhat";
const { ethers } = hre;
import * as fs from "fs";
import * as path from "path";

// Canonical Robinhood Chain Mainnet Registry (Chain ID: 4663)
const CANONICAL = {
  USDG: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", // Paxos Global Dollar (6 decimals)
  WETH: "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73", // Wrapped Ether
  UNISWAP_V3_FACTORY: "0x1f7d7550b1b028f7571e69a784071f0205fd2efa",
  UNISWAP_V3_QUOTER: "0x33e885ed0ec9bf04ecfb19341582aadcb4c8a9e7",
  TOKENS: {
    TSLA: { name: "Tesla Tokenized", symbol: "TSLA", address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d", basePrice: 248_60000000n },
    NVDA: { name: "NVIDIA Tokenized", symbol: "NVDA", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC", basePrice: 132_10000000n },
    AAPL: { name: "Apple Tokenized", symbol: "AAPL", address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9", basePrice: 228_40000000n },
    PLTR: { name: "Palantir Tokenized", symbol: "PLTR", address: "0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A", basePrice: 42_50000000n },
    META: { name: "Meta Tokenized", symbol: "META", address: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35", basePrice: 572_30000000n },
    GOOGL: { name: "Alphabet Tokenized", symbol: "GOOGL", address: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3", basePrice: 165_80000000n },
    SPY: { name: "SPDR S&P 500 Tokenized", symbol: "SPY", address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C", basePrice: 575_00000000n },
  },
};

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("==================================================");
  console.log("Deploying Stock Gains Protocol to Robinhood Chain Mainnet");
  console.log("Network:", network.name, "| Chain ID:", Number(network.chainId));
  console.log("Deployer:", deployer.address);
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Deployer Balance:", ethers.formatEther(balance), "ETH");
  console.log("==================================================");

  // 1. Deploy Production StockOracle
  console.log("\n1. Deploying StockOracle (Chainlink + 26h Staleness Guard)...");
  const StockOracleFactory = await ethers.getContractFactory("StockOracle");
  const oracle = await StockOracleFactory.deploy();
  await oracle.waitForDeployment();
  const oracleAddress = await oracle.getAddress();
  console.log("StockOracle deployed at:", oracleAddress);

  // Configure USDG baseline price ($1.00 = 1e8)
  await oracle.setManualPrice(CANONICAL.USDG, 1_00000000n);
  console.log("Configured USDG price: $1.00");

  // Authorize separate Keeper Wallet if provided (by Address or derived from Key)
  const rawKeeperAddress = process.env.KEEPER_ADDRESS?.trim();
  const rawKeeperKey = process.env.KEEPER_PRIVATE_KEY?.trim();
  let keeperAddress: string | null = null;

  if (rawKeeperAddress && ethers.isAddress(rawKeeperAddress)) {
    keeperAddress = rawKeeperAddress;
  } else if (rawKeeperKey) {
    const formattedKey = rawKeeperKey.startsWith("0x") ? rawKeeperKey : `0x${rawKeeperKey}`;
    const keeperWallet = new ethers.Wallet(formattedKey);
    keeperAddress = keeperWallet.address;
  }

  if (keeperAddress) {
    console.log(`Authorizing Keeper Wallet in Oracle: ${keeperAddress}`);
    await oracle.setKeeper(keeperAddress, true);
  } else {
    console.warn("⚠️ No KEEPER_ADDRESS or KEEPER_PRIVATE_KEY provided in .env");
  }

  // Set baseline prices for the 7 canonical stock tokens
  console.log("\nSetting initial equity prices on StockOracle...");
  for (const key of Object.keys(CANONICAL.TOKENS)) {
    const token = CANONICAL.TOKENS[key as keyof typeof CANONICAL.TOKENS];
    await oracle.setManualPrice(token.address, token.basePrice);
    console.log(` - ${token.symbol} (${token.address}): $${Number(token.basePrice) / 1e8}`);
  }

  // 2. Deploy Uniswap v3 Execution Router
  console.log("\n2. Deploying StockGainsUniswapRouter...");
  const RouterFactory = await ethers.getContractFactory("StockGainsUniswapRouter");
  const router = await RouterFactory.deploy(
    CANONICAL.UNISWAP_V3_FACTORY,
    ethers.ZeroAddress, // Direct pool execution / SwapRouter
    oracleAddress
  );
  await router.waitForDeployment();
  const routerAddress = await router.getAddress();
  console.log("StockGainsUniswapRouter deployed at:", routerAddress);

  // 3. Deploy StockGainsVault
  console.log("\n3. Deploying StockGainsVault (Core Take-Profit Escrow)...");
  const VaultFactory = await ethers.getContractFactory("StockGainsVault");
  const vault = await VaultFactory.deploy(oracleAddress, routerAddress);
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("StockGainsVault deployed at:", vaultAddress);

  // 4. Export artifacts and configuration to frontend
  console.log("\n4. Exporting deployment manifests to Next.js frontend...");
  const frontendContractsDir = path.resolve(__dirname, "../../../src/lib/contracts");
  if (!fs.existsSync(frontendContractsDir)) {
    fs.mkdirSync(frontendContractsDir, { recursive: true });
  }

  const deployedConfig = {
    network: "Robinhood Chain Mainnet",
    chainId: 4663,
    vault: vaultAddress,
    oracle: oracleAddress,
    router: routerAddress,
    usdc: CANONICAL.USDG, // Settlement stablecoin
    keeper: keeperAddress,
    tokens: Object.fromEntries(
      Object.entries(CANONICAL.TOKENS).map(([k, v]) => [k, { symbol: v.symbol, name: v.name, address: v.address }])
    ),
    deployedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(frontendContractsDir, "deployed-addresses.json"),
    JSON.stringify(deployedConfig, null, 2)
  );

  const vaultArtifact = await import("../../artifacts/contracts/StockGainsVault.sol/StockGainsVault.json");
  const oracleArtifact = await import("../../artifacts/contracts/StockOracle.sol/StockOracle.json");
  const routerArtifact = await import("../../artifacts/contracts/StockGainsUniswapRouter.sol/StockGainsUniswapRouter.json");

  fs.writeFileSync(path.join(frontendContractsDir, "StockGainsVault.json"), JSON.stringify(vaultArtifact.abi, null, 2));
  fs.writeFileSync(path.join(frontendContractsDir, "StockOracle.json"), JSON.stringify(oracleArtifact.abi, null, 2));
  fs.writeFileSync(path.join(frontendContractsDir, "StockGainsUniswapRouter.json"), JSON.stringify(routerArtifact.abi, null, 2));

  console.log("Exported successfully to:", frontendContractsDir);
  console.log("==================================================");
  console.log("MAINNET DEPLOYMENT COMPLETE!");
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
