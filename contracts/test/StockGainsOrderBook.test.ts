import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
const { ethers } = hre;

const E18 = (n: string | number) => ethers.parseUnits(String(n), 18);
const E6 = (n: string | number) => ethers.parseUnits(String(n), 6);

// Uniswap v3 path: token(20) | fee(3) | token(20) ...
const path = (...parts: (string | number)[]) =>
  ethers.solidityPacked(
    parts.map((_, i) => (i % 2 === 0 ? "address" : "uint24")),
    parts
  );

describe("StockGainsOrderBook", () => {
  async function setup(feeBps = 0) {
    const [owner, keeper, alice, bob, feeTo, thief] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockERC20");
    const nvda = await Token.deploy("NVIDIA Tokenized", "NVDA", 18, 0);
    const usdg = await Token.deploy("Global Dollar", "USDG", 6, 0);
    const weth = await Token.deploy("Wrapped Ether", "WETH", 18, 0);
    const router = await (await ethers.getContractFactory("MockUniversalRouter")).deploy();
    const book = await (await ethers.getContractFactory("StockGainsOrderBook")).deploy(
      owner.address, await router.getAddress(), keeper.address, feeTo.address, feeBps
    );
    await book.setToken(nvda, true);
    await book.setToken(usdg, true);

    // Market: 1 NVDA = 210 USDG. Router holds plenty of USDG.
    await router.setRate(nvda, usdg, E6(210));
    await usdg.mint(await router.getAddress(), E6(10_000_000));
    await nvda.mint(alice.address, E18(100));
    await nvda.mint(bob.address, E18(100));
    await nvda.connect(alice).approve(book, ethers.MaxUint256);
    await nvda.connect(bob).approve(book, ethers.MaxUint256);

    const route = path(await nvda.getAddress(), 3000, await usdg.getAddress());
    return { owner, keeper, alice, bob, feeTo, thief, nvda, usdg, weth, router, book, route };
  }

  // Alice: 10 NVDA, target at least 2,000 USDG (=$200/share)
  const create = (c: Awaited<ReturnType<typeof setup>>, min = E6(2000), expiry = 0) =>
    c.book.connect(c.alice).createOrder(c.nvda, c.usdg, E18(10), min, expiry);

  describe("creating orders", () => {
    it("holds the stock tokens and records the order", async () => {
      const c = await setup();
      await expect(create(c)).to.emit(c.book, "OrderCreated");
      const o = await c.book.getOrder(1);
      expect(o.owner).to.equal(c.alice.address);
      expect(o.amountIn).to.equal(E18(10));
      expect(o.minAmountOut).to.equal(E6(2000));
      expect(o.status).to.equal(1);
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
      expect(await c.book.ordersOf(c.alice.address)).to.deep.equal([1n]);
      expect(await c.book.activeOrderCount()).to.equal(1n);
    });

    it("rejects tokens that aren't allow-listed, zero amounts and past expiries", async () => {
      const c = await setup();
      await expect(c.book.connect(c.alice).createOrder(c.weth, c.usdg, E18(1), E6(1), 0)).to.be.revertedWithCustomError(c.book, "TokenNotAllowed");
      await expect(c.book.connect(c.alice).createOrder(c.nvda, c.nvda, E18(1), E6(1), 0)).to.be.revertedWithCustomError(c.book, "TokenNotAllowed");
      await expect(c.book.connect(c.alice).createOrder(c.nvda, c.usdg, 0, E6(1), 0)).to.be.revertedWithCustomError(c.book, "InvalidAmount");
      await expect(c.book.connect(c.alice).createOrder(c.nvda, c.usdg, E18(1), 0, 0)).to.be.revertedWithCustomError(c.book, "InvalidAmount");
      const now = await time.latest();
      await expect(c.book.connect(c.alice).createOrder(c.nvda, c.usdg, E18(1), E6(1), now)).to.be.revertedWithCustomError(c.book, "InvalidExpiry");
    });

    it("rejects fee-on-transfer tokens so every order is fully backed", async () => {
      const c = await setup();
      const fee = await (await ethers.getContractFactory("MockFeeOnTransferToken")).deploy();
      await c.book.setToken(fee, true);
      await fee.approve(c.book, ethers.MaxUint256);
      await expect(c.book.createOrder(fee, c.usdg, E18(10), E6(1), 0)).to.be.revertedWithCustomError(c.book, "InvalidAmount");
    });
  });

  describe("executing orders", () => {
    it("sells through Uniswap and pays the owner the full market proceeds", async () => {
      const c = await setup();
      await create(c);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route))
        .to.emit(c.book, "OrderExecuted")
        .withArgs(1, c.alice.address, E18(10), E6(2100), 0, E6(2100));
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2100)); // market paid more than the 2,000 target
      expect(await c.nvda.balanceOf(c.book)).to.equal(0n);
      const o = await c.book.getOrder(1);
      expect(o.status).to.equal(2);
      expect(o.amountOut).to.equal(E6(2100));
      expect(await c.book.activeOrderCount()).to.equal(0n);
      expect(await c.nvda.allowance(c.book, c.router)).to.equal(0n);
    });

    it("does nothing if the market can't pay the target: the order stays active", async () => {
      const c = await setup();
      await create(c);
      await c.router.setRate(c.nvda, c.usdg, E6(199)); // 1,990 < 2,000
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWith("V3TooLittleReceived");
      expect((await c.book.getOrder(1)).status).to.equal(1);
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
    });

    it("takes the protocol fee and still guarantees the owner's minimum", async () => {
      const c = await setup(100); // 1%
      await create(c);
      // 2,010 gross - 1% = 1,989.90 < 2,000: the router must be asked for >= 2,020.21 and reverts
      await c.router.setRate(c.nvda, c.usdg, E6(201));
      expect(await c.book.grossMinimum(E6(2000))).to.equal(2020202021n);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWith("V3TooLittleReceived");
      // 2,100 gross: fee 21, owner 2,079
      await c.router.setRate(c.nvda, c.usdg, E6(210));
      await c.book.connect(c.keeper).executeOrder(1, 0, c.route);
      expect(await c.usdg.balanceOf(c.feeTo.address)).to.equal(E6(21));
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2079));
    });

    it("supports multi-hop routes (NVDA -> WETH -> USDG)", async () => {
      const c = await setup();
      await create(c);
      const route = path(await c.nvda.getAddress(), 3000, await c.weth.getAddress(), 500, await c.usdg.getAddress());
      await c.book.connect(c.keeper).executeOrder(1, 0, route);
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2100));
    });

    it("supports Uniswap v4 pools, with the payout and minimum written by the contract", async () => {
      const c = await setup(100);
      await create(c);
      const coder = ethers.AbiCoder.defaultAbiCoder();
      // the mock's stand-in for v4 ExactInputSingleParams
      const v4 = coder.encode(["address", "address", "uint256"], [await c.nvda.getAddress(), await c.usdg.getAddress(), E18(10)]);
      await c.book.connect(c.keeper).executeOrder(1, 1, v4);
      expect(await c.router.lastCommands()).to.equal("0x10");
      expect(await c.usdg.balanceOf(c.feeTo.address)).to.equal(E6(21));
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2079));
      expect(await c.nvda.balanceOf(c.router)).to.equal(0n);
    });

    it("v4: a route that doesn't swap exactly the order's tokens reverts", async () => {
      const c = await setup();
      await create(c);
      const coder = ethers.AbiCoder.defaultAbiCoder();
      const tooMuch = coder.encode(["address", "address", "uint256"], [await c.nvda.getAddress(), await c.usdg.getAddress(), E18(20)]);
      await expect(c.book.connect(c.keeper).executeOrder(1, 2, tooMuch)).to.be.revertedWith("CurrencyNotSettled");
      const wrongOut = coder.encode(["address", "address", "uint256"], [await c.nvda.getAddress(), await c.weth.getAddress(), E18(10)]);
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, wrongOut)).to.be.revertedWith("CurrencyNotSettled");
      expect((await c.book.getOrder(1)).status).to.equal(1);
    });

    it("v4: the market below target leaves the order untouched", async () => {
      const c = await setup();
      await create(c);
      await c.router.setRate(c.nvda, c.usdg, E6(150));
      const coder = ethers.AbiCoder.defaultAbiCoder();
      const v4 = coder.encode(["address", "address", "uint256"], [await c.nvda.getAddress(), await c.usdg.getAddress(), E18(10)]);
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, v4)).to.be.revertedWith("V3TooLittleReceived");
      await c.router.setMode(3, ethers.ZeroAddress); // IgnoreMinimum
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, v4)).to.be.revertedWithCustomError(c.book, "BelowMinimum");
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
    });

    it("rejects unknown route kinds", async () => {
      const c = await setup();
      await create(c);
      await expect(c.book.connect(c.keeper).executeOrder(1, 3, c.route)).to.be.revertedWithCustomError(c.book, "InvalidPath");
    });

    it("only the keeper can execute, not the owner or anyone else", async () => {
      const c = await setup();
      await create(c);
      for (const s of [c.owner, c.alice, c.bob]) {
        await expect(c.book.connect(s).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "NotKeeper");
      }
    });

    it("rejects routes that don't start at the order's token or end at its payout token", async () => {
      const c = await setup();
      await create(c);
      const wrongIn = path(await c.weth.getAddress(), 3000, await c.usdg.getAddress());
      const wrongOut = path(await c.nvda.getAddress(), 3000, await c.weth.getAddress());
      const malformed = ethers.concat([c.route, "0x00"]);
      for (const p of [wrongIn, wrongOut, malformed, "0x"]) {
        await expect(c.book.connect(c.keeper).executeOrder(1, 0, p)).to.be.revertedWithCustomError(c.book, "InvalidPath");
      }
    });

    it("can't execute cancelled, executed or expired orders", async () => {
      const c = await setup();
      const expiry = (await time.latest()) + 3600;
      await create(c, E6(2000), expiry);
      await time.increase(3601);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "Expired");
      await c.book.connect(c.alice).cancelOrder(1);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "NotActive");
      await expect(c.book.connect(c.keeper).executeOrder(99, 0, c.route)).to.be.revertedWithCustomError(c.book, "NotActive");
    });
  });

  describe("user funds are safe", () => {
    it("a router that sends the proceeds elsewhere can't take the tokens", async () => {
      const c = await setup();
      await create(c);
      await c.router.setMode(1, c.thief.address); // PayElsewhere
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "BelowMinimum");
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
      expect(await c.usdg.balanceOf(c.thief.address)).to.equal(0n);
    });

    it("a router that leaves tokens behind (for anyone to sweep) is rejected", async () => {
      const c = await setup();
      await create(c);
      await c.book.connect(c.bob).createOrder(c.nvda, c.usdg, E18(10), E6(1000), 0); // other user's tokens also held
      await c.router.setMode(2, ethers.ZeroAddress); // LeaveBehind
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "InvalidAmount");
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(20));
      expect(await c.nvda.balanceOf(c.router)).to.equal(0n);
    });

    it("never approves the router or Permit2 to pull tokens", async () => {
      const c = await setup();
      await create(c);
      await c.book.connect(c.keeper).executeOrder(1, 0, c.route);
      expect(await c.nvda.allowance(c.book, c.router)).to.equal(0n);
      expect(await c.nvda.allowance(c.book, "0x000000000022D473030F116dDEE9F6B43aC78BA3")).to.equal(0n);
    });

    it("a router that ignores the minimum still can't underpay the owner", async () => {
      const c = await setup();
      await create(c);
      await c.router.setRate(c.nvda, c.usdg, E6(150));
      await c.router.setMode(3, ethers.ZeroAddress); // IgnoreMinimum
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "BelowMinimum");
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
    });

    it("blocks re-entering the contract during a swap", async () => {
      const c = await setup();
      await create(c);
      await c.router.setMode(4, ethers.ZeroAddress); // Reenter
      await c.router.setReenter(c.book, c.book.interface.encodeFunctionData("cancelOrder", [1]));
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "ReentrancyGuardReentrantCall");
      expect(await c.nvda.balanceOf(c.book)).to.equal(E18(10));
    });

    it("the owner has no way to move users' tokens, and can't renounce ownership", async () => {
      const c = await setup();
      await create(c);
      const fns = c.book.interface.fragments
        .filter((f) => f.type === "function")
        .map((f) => (f as any).name as string);
      expect(fns.some((n) => /withdraw|rescue|sweep|skim|recover|setRouter|setSwapRouter/i.test(n))).to.equal(false);
      await expect(c.book.renounceOwnership()).to.be.revertedWith("Renounce disabled");
    });

    it("the swap router is fixed forever", async () => {
      const c = await setup();
      expect(await c.book.swapRouter()).to.equal(await c.router.getAddress());
      expect(c.book.interface.fragments.some((f) => f.type === "function" && /router/i.test((f as any).name) && (f as any).stateMutability !== "view")).to.equal(false);
    });
  });

  describe("cancelling and updating", () => {
    it("the owner of an order can cancel and gets every token back", async () => {
      const c = await setup();
      await create(c);
      await expect(c.book.connect(c.bob).cancelOrder(1)).to.be.revertedWithCustomError(c.book, "NotOrderOwner");
      await expect(c.book.connect(c.alice).cancelOrder(1)).to.emit(c.book, "OrderCancelled").withArgs(1, c.alice.address, E18(10));
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(E18(100));
      await expect(c.book.connect(c.alice).cancelOrder(1)).to.be.revertedWithCustomError(c.book, "NotActive");
    });

    it("when paused: no new orders or executions, but cancelling still works", async () => {
      const c = await setup();
      await create(c);
      await c.book.pause();
      await expect(create(c)).to.be.revertedWithCustomError(c.book, "EnforcedPause");
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "EnforcedPause");
      await c.book.connect(c.alice).cancelOrder(1);
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(E18(100));
    });

    it("cancelling still works after a token is removed from the allow-list", async () => {
      const c = await setup();
      await create(c);
      await c.book.setToken(c.nvda, false);
      await c.book.connect(c.alice).cancelOrder(1);
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(E18(100));
    });

    it("update: lower amount refunds, higher amount pulls, minimum changes", async () => {
      const c = await setup();
      await create(c);
      await c.book.connect(c.alice).updateOrder(1, E18(6), E6(1300));
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(E18(94));
      await c.book.connect(c.alice).updateOrder(1, E18(12), E6(2600));
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(E18(88));
      const o = await c.book.getOrder(1);
      expect(o.amountIn).to.equal(E18(12));
      expect(o.minAmountOut).to.equal(E6(2600));
      await expect(c.book.connect(c.bob).updateOrder(1, E18(1), E6(1))).to.be.revertedWithCustomError(c.book, "NotOrderOwner");
      await c.book.pause();
      await expect(c.book.connect(c.alice).updateOrder(1, E18(20), E6(1))).to.be.revertedWithCustomError(c.book, "EnforcedPause");
      await c.book.connect(c.alice).updateOrder(1, E18(5), E6(1)); // lowering still allowed while paused
    });
  });

  describe("admin", () => {
    it("only the owner can change settings; fee capped at 1%", async () => {
      const c = await setup();
      await expect(c.book.connect(c.alice).setKeeper(c.alice.address)).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      await expect(c.book.connect(c.keeper).setToken(c.weth, true)).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      await expect(c.book.connect(c.keeper).pause()).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      await expect(c.book.setFee(c.feeTo.address, 101)).to.be.revertedWithCustomError(c.book, "FeeTooHigh");
      await expect(c.book.setKeeper(ethers.ZeroAddress)).to.be.revertedWithCustomError(c.book, "ZeroAddress");
    });

    it("ownership moves in two steps", async () => {
      const c = await setup();
      await c.book.transferOwnership(c.bob.address);
      expect(await c.book.owner()).to.equal(c.owner.address);
      await c.book.connect(c.bob).acceptOwnership();
      expect(await c.book.owner()).to.equal(c.bob.address);
    });

    it("a new keeper takes over and the old one is locked out", async () => {
      const c = await setup();
      await create(c);
      await c.book.setKeeper(c.bob.address);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "NotKeeper");
      await c.book.connect(c.bob).executeOrder(1, 0, c.route);
    });

    it("pages through active orders correctly as orders close", async () => {
      const c = await setup();
      for (let i = 0; i < 5; i++) await c.book.connect(c.alice).createOrder(c.nvda, c.usdg, E18(1), E6(100), 0);
      await c.book.connect(c.alice).cancelOrder(2);
      await c.book.connect(c.keeper).executeOrder(4, 0, c.route);
      const all = await c.book.activeOrders(0, 100);
      expect([...all].map(Number).sort()).to.deep.equal([1, 3, 5]);
      expect((await c.book.activeOrders(1, 1)).length).to.equal(1);
      expect((await c.book.activeOrders(10, 5)).length).to.equal(0);
    });
  });
});
