import hre from "hardhat";
const { ethers } = hre;
import { expect } from "chai";
import { StockGainsVault, MockERC20, MockPriceOracle, MockSwapRouter } from "../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("StockGains Take-Profit Protocol", () => {
  let vault: StockGainsVault;
  let oracle: MockPriceOracle;
  let router: MockSwapRouter;
  let nvda: MockERC20;
  let usdc: MockERC20;

  let owner: HardhatEthersSigner;
  let user: HardhatEthersSigner;
  let keeper: HardhatEthersSigner;

  const PRICE_PRECISION = 10n ** 8n; // 8 decimals USD
  const INITIAL_NVDA_PRICE = 100n * PRICE_PRECISION; // $100.00
  const TARGET_NVDA_PRICE = 120n * PRICE_PRECISION;  // $120.00 (+20%)
  const USDC_PRICE = 1n * PRICE_PRECISION;           // $1.00

  beforeEach(async () => {
    [owner, user, keeper] = await ethers.getSigners();

    // 1. Deploy Mock Tokens
    const MockERC20Factory = await ethers.getContractFactory("MockERC20");
    nvda = await MockERC20Factory.deploy("NVIDIA Tokenized", "tNVDA", 18, ethers.parseEther("1000000"));
    usdc = await MockERC20Factory.deploy("USD Coin", "USDC", 6, ethers.parseUnits("1000000", 6));

    // 2. Deploy Oracle
    const OracleFactory = await ethers.getContractFactory("MockPriceOracle");
    oracle = await OracleFactory.deploy();
    await oracle.setPrice(await nvda.getAddress(), INITIAL_NVDA_PRICE);
    await oracle.setPrice(await usdc.getAddress(), USDC_PRICE);
    await oracle.setKeeper(keeper.address, true);

    // 3. Deploy Swap Router
    const RouterFactory = await ethers.getContractFactory("MockSwapRouter");
    router = await RouterFactory.deploy(await oracle.getAddress());

    // Fund router with USDC for liquidity
    await usdc.mint(await router.getAddress(), ethers.parseUnits("500000", 6));

    // 4. Deploy StockGainsVault
    const VaultFactory = await ethers.getContractFactory("StockGainsVault");
    vault = await VaultFactory.deploy(await oracle.getAddress(), await router.getAddress());

    // Give user 100 tNVDA
    await nvda.mint(user.address, ethers.parseEther("100"));
  });

  describe("Order Creation", () => {
    it("allows a user to deposit tokens and create a take-profit order", async () => {
      const amountIn = ethers.parseEther("10"); // 10 tNVDA
      const minAmountOut = ethers.parseUnits("1150", 6); // expecting ~$1200, min $1150

      await nvda.connect(user).approve(await vault.getAddress(), amountIn);

      await expect(
        vault.connect(user).createOrder(
          await nvda.getAddress(),
          await usdc.getAddress(),
          amountIn,
          TARGET_NVDA_PRICE,
          minAmountOut
        )
      )
        .to.emit(vault, "OrderCreated")
        .withArgs(1, user.address, await nvda.getAddress(), await usdc.getAddress(), amountIn, TARGET_NVDA_PRICE, minAmountOut);

      // Verify tokens transferred to vault
      expect(await nvda.balanceOf(await vault.getAddress())).to.equal(amountIn);
      expect(await nvda.balanceOf(user.address)).to.equal(ethers.parseEther("90"));

      // Verify order state
      const order = await vault.getOrder(1);
      expect(order.owner).to.equal(user.address);
      expect(order.amountIn).to.equal(amountIn);
      expect(order.targetPrice).to.equal(TARGET_NVDA_PRICE);
      expect(order.status).to.equal(0); // Active
      expect(await vault.activeOrderCount()).to.equal(1);
    });

    it("reverts if target price is not strictly greater than current price", async () => {
      const amountIn = ethers.parseEther("5");
      await nvda.connect(user).approve(await vault.getAddress(), amountIn);

      await expect(
        vault.connect(user).createOrder(
          await nvda.getAddress(),
          await usdc.getAddress(),
          amountIn,
          INITIAL_NVDA_PRICE, // equal to current price
          0
        )
      ).to.be.revertedWith("Target must exceed current price");
    });
  });

  describe("Order Cancellation", () => {
    it("allows the owner to cancel their order and refund tokens", async () => {
      const amountIn = ethers.parseEther("10");
      await nvda.connect(user).approve(await vault.getAddress(), amountIn);
      await vault.connect(user).createOrder(await nvda.getAddress(), await usdc.getAddress(), amountIn, TARGET_NVDA_PRICE, 0);

      expect(await nvda.balanceOf(user.address)).to.equal(ethers.parseEther("90"));

      await expect(vault.connect(user).cancelOrder(1))
        .to.emit(vault, "OrderCancelled")
        .withArgs(1, user.address);

      // User got refunded
      expect(await nvda.balanceOf(user.address)).to.equal(ethers.parseEther("100"));
      expect(await nvda.balanceOf(await vault.getAddress())).to.equal(0);

      const order = await vault.getOrder(1);
      expect(order.status).to.equal(2); // Cancelled
      expect(await vault.activeOrderCount()).to.equal(0);
    });

    it("prevents non-owners from cancelling an order", async () => {
      const amountIn = ethers.parseEther("10");
      await nvda.connect(user).approve(await vault.getAddress(), amountIn);
      await vault.connect(user).createOrder(await nvda.getAddress(), await usdc.getAddress(), amountIn, TARGET_NVDA_PRICE, 0);

      await expect(vault.connect(keeper).cancelOrder(1)).to.be.revertedWith("Not order owner");
    });
  });

  describe("Order Execution", () => {
    beforeEach(async () => {
      const amountIn = ethers.parseEther("10"); // 10 shares
      await nvda.connect(user).approve(await vault.getAddress(), amountIn);
      await vault.connect(user).createOrder(
        await nvda.getAddress(),
        await usdc.getAddress(),
        amountIn,
        TARGET_NVDA_PRICE, // $120
        ethers.parseUnits("1100", 6)
      );
    });

    it("fails to execute if oracle price has not reached target", async () => {
      // Current price is $100, target is $120
      await expect(vault.connect(keeper).executeOrder(1, 0)).to.be.revertedWith("Target price not reached");
    });

    it("executes the order when target price is hit and sends USDC to user", async () => {
      // 1. Keeper updates NVDA price to $125 (target $120 reached!)
      const NEW_PRICE = 125n * PRICE_PRECISION;
      await oracle.connect(keeper).setPrice(await nvda.getAddress(), NEW_PRICE);

      // Initial user USDC balance is 0
      expect(await usdc.balanceOf(user.address)).to.equal(0);

      // 2. Execute order
      await expect(vault.connect(keeper).executeOrder(1, 0))
        .to.emit(vault, "OrderExecuted")
        .withArgs(1, user.address, keeper.address, NEW_PRICE, ethers.parseEther("10"), ethers.parseUnits("1250", 6));

      // 3. User received 10 * $125 = 1250 USDC
      expect(await usdc.balanceOf(user.address)).to.equal(ethers.parseUnits("1250", 6));

      // 4. Order is marked Executed
      const order = await vault.getOrder(1);
      expect(order.status).to.equal(1); // Executed
      expect(order.fillPrice).to.equal(NEW_PRICE);
      expect(await vault.activeOrderCount()).to.equal(0);
    });

    it("respects slippage protection", async () => {
      // Price hits $120
      await oracle.connect(keeper).setPrice(await nvda.getAddress(), TARGET_NVDA_PRICE);

      // 10 shares @ $120 = $1200. If minAmountOut requested is $1300, it should revert
      const excessiveMinOut = ethers.parseUnits("1300", 6);
      await expect(vault.connect(keeper).executeOrder(1, excessiveMinOut)).to.be.revertedWith("Slippage exceeded");
    });
  });
});
