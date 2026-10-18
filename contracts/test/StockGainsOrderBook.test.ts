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

const ZERO = "0x0000000000000000000000000000000000000000";
const poolKey = (a: string, b: string, fee: number, tickSpacing: number, hooks = ZERO) => {
  const [c0, c1] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return { currency0: c0, currency1: c1, fee, tickSpacing, hooks };
};
const KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";
const encodeKey = (k: ReturnType<typeof poolKey>) => ethers.AbiCoder.defaultAbiCoder().encode([KEY], [k]);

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

    // Approved pools (instant, because no order exists yet).
    await book.announceV3Pool(nvda, usdg, 3000);
    await book.announceV3Pool(nvda, weth, 3000);
    await book.announceV3Pool(weth, usdg, 500);
    const v4Key = poolKey(await nvda.getAddress(), await usdg.getAddress(), 3000, 60);
    await book.announceV4Pool(v4Key);

    const route = path(await nvda.getAddress(), 3000, await usdg.getAddress());
    const v4Route = encodeKey(v4Key);
    return { owner, keeper, alice, bob, feeTo, thief, nvda, usdg, weth, router, book, route, v4Key, v4Route };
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
      await c.book.connect(c.keeper).executeOrder(1, 1, c.v4Route);
      expect(await c.router.lastCommands()).to.equal("0x10");
      expect(await c.usdg.balanceOf(c.feeTo.address)).to.equal(E6(21));
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2079));
      expect(await c.nvda.balanceOf(c.router)).to.equal(0n);
    });

    it("v4: works with the newer router parameter layout too", async () => {
      const c = await setup();
      await create(c);
      await c.router.setLatestLayout(true);
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, c.v4Route)).to.be.revertedWith("mock: layout");
      await c.book.connect(c.keeper).executeOrder(1, 2, c.v4Route);
      expect(await c.usdg.balanceOf(c.alice.address)).to.equal(E6(2100));
    });

    it("v4: a pool that isn't for this order's tokens is rejected", async () => {
      const c = await setup();
      await create(c);
      const other = poolKey(await c.nvda.getAddress(), await c.weth.getAddress(), 3000, 60);
      await c.book.announceV4Pool(other);
      await time.increase(86400);
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, encodeKey(other))).to.be.revertedWithCustomError(c.book, "InvalidPath");
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, c.v4Route + "00")).to.be.revertedWithCustomError(c.book, "InvalidPath");
    });

    it("v4: the market below target leaves the order untouched", async () => {
      const c = await setup();
      await create(c);
      await c.router.setRate(c.nvda, c.usdg, E6(150));
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, c.v4Route)).to.be.revertedWith("V3TooLittleReceived");
      await c.router.setMode(3, ethers.ZeroAddress); // IgnoreMinimum
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, c.v4Route)).to.be.revertedWithCustomError(c.book, "BelowMinimum");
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

  describe("approved pools", () => {
    it("the keeper can't use a pool that isn't approved (v3 hop or v4 key, e.g. one an attacker built)", async () => {
      const c = await setup();
      await create(c);
      const unapprovedFee = path(await c.nvda.getAddress(), 10000, await c.usdg.getAddress());
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, unapprovedFee)).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
      const fake = await (await ethers.getContractFactory("MockERC20")).deploy("Fake", "FAKE", 18, 0);
      const viaFake = path(await c.nvda.getAddress(), 3000, await fake.getAddress(), 3000, await c.usdg.getAddress());
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, viaFake)).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
      const hooked = poolKey(await c.nvda.getAddress(), await c.usdg.getAddress(), 3000, 60, c.thief.address);
      await expect(c.book.connect(c.keeper).executeOrder(1, 1, encodeKey(hooked))).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
    });

    it("once orders exist, a new pool only works after a public 24h delay", async () => {
      const c = await setup();
      await create(c);
      await expect(c.book.announceV3Pool(c.nvda, c.usdg, 10000)).to.emit(c.book, "V3PoolAnnounced");
      const r = path(await c.nvda.getAddress(), 10000, await c.usdg.getAddress());
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, r)).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
      await time.increase(86400 - 10);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, r)).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
      await time.increase(20);
      await c.book.connect(c.keeper).executeOrder(1, 0, r);
    });

    it("re-announcing an approved pool can't skip the delay, and disabling is immediate", async () => {
      const c = await setup();
      await create(c);
      const id = await c.book.v3PoolId(c.nvda, c.usdg, 3000);
      await c.book.disablePool(id);
      await expect(c.book.connect(c.keeper).executeOrder(1, 0, c.route)).to.be.revertedWithCustomError(c.book, "PoolNotApproved");
      await c.book.announceV3Pool(c.nvda, c.usdg, 3000);
      expect(await c.book.isPoolUsable(id)).to.equal(false);
      await time.increase(86401);
      expect(await c.book.isPoolUsable(id)).to.equal(true);
    });

    it("only the owner manages pools, and the keeper can list v4 pools", async () => {
      const c = await setup();
      await expect(c.book.connect(c.keeper).announceV3Pool(c.nvda, c.usdg, 500)).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      await expect(c.book.connect(c.keeper).announceV4Pool(c.v4Key)).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      await expect(c.book.connect(c.keeper).disablePool(ethers.ZeroHash)).to.be.revertedWithCustomError(c.book, "OwnableUnauthorizedAccount");
      const pools = await c.book.v4Pools();
      expect(pools.length).to.equal(1);
      expect(pools[0].fee).to.equal(3000n);
    });
  });

  describe("cancelling and updating", () => {
    it("anyone can close an expired order, and the tokens go back to its owner", async () => {
      const c = await setup();
      const expiry = (await time.latest()) + 3600;
      await create(c, E6(2000), expiry);
      await expect(c.book.connect(c.bob).cancelExpired(1)).to.be.revertedWithCustomError(c.book, "NotExpired");
      await time.increase(3601);
      const before = await c.nvda.balanceOf(c.alice.address);
      await c.book.connect(c.bob).cancelExpired(1);
      expect(await c.nvda.balanceOf(c.alice.address)).to.equal(before + E18(10));
      expect(await c.book.activeOrderCount()).to.equal(0n);
    });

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

    it("paging with a huge limit doesn't overflow", async () => {
      const c = await setup();
      await create(c);
      expect(await c.book.activeOrders(0, ethers.MaxUint256)).to.deep.equal([1n]);
      expect(await c.book.activeOrders(5, ethers.MaxUint256)).to.deep.equal([]);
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
