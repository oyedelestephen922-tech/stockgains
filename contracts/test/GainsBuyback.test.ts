import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
const { ethers } = hre;

const E18 = (n: string | number) => ethers.parseUnits(String(n), 18);
const E6 = (n: string | number) => ethers.parseUnits(String(n), 6);
const DEAD = "0x000000000000000000000000000000000000dEaD";
const ZERO = "0x0000000000000000000000000000000000000000";

const path = (...parts: (string | number)[]) =>
  ethers.solidityPacked(parts.map((_, i) => (i % 2 === 0 ? "address" : "uint24")), parts);
const KEY = "tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks)";
const encodeKey = (a: string, b: string, fee = 3000, spacing = 60, hooks = ZERO) => {
  const [c0, c1] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return ethers.AbiCoder.defaultAbiCoder().encode([KEY], [{ currency0: c0, currency1: c1, fee, tickSpacing: spacing, hooks }]);
};

describe("GainsBuyback", () => {
  async function setup({ withGains = true, withRoute = true } = {}) {
    const [owner, operator, alice, thief] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockERC20");
    const usdc = await Token.deploy("USD Coin", "USDC", 6, 0);
    const gains = await Token.deploy("Gains", "GAINS", 18, 0);
    const other = await Token.deploy("Other", "OTHER", 18, 0);
    const router = await (await ethers.getContractFactory("MockUniversalRouter")).deploy();
    const bb = await (await ethers.getContractFactory("GainsBuyback")).deploy(
      owner.address, await router.getAddress(), await usdc.getAddress(), operator.address, E6(1000)
    );
    // Market: 1 USDC buys 50 GAINS. Router holds plenty of GAINS. Buyback holds 1,500 USDC of fees.
    await router.setRate(usdc, gains, E18(50) * 10n ** 12n);
    await gains.mint(await router.getAddress(), E18(100_000_000));
    await usdc.mint(await bb.getAddress(), E6(1500));
    const v3 = path(await usdc.getAddress(), 3000, await gains.getAddress());
    if (withGains) await bb.setGains(gains);
    if (withGains && withRoute) await bb.setRoute(0, v3);
    return { owner, operator, alice, thief, usdc, gains, other, router, bb, v3 };
  }

  it("buys $GAINS with fee USDC and burns all of it in the same transaction", async () => {
    const c = await setup();
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(100), E18(4900)))
      .to.emit(c.bb, "BoughtAndBurned")
      .withArgs(E6(100), E18(5000));
    expect(await c.gains.balanceOf(DEAD)).to.equal(E18(5000));
    expect(await c.gains.balanceOf(c.bb)).to.equal(0n);
    expect(await c.usdc.balanceOf(c.bb)).to.equal(E6(1400));
    expect(await c.bb.totalUsdcSpent()).to.equal(E6(100));
    expect(await c.bb.totalGainsBurned()).to.equal(E18(5000));
  });

  it("also burns $GAINS that was sent to the contract directly", async () => {
    const c = await setup();
    await c.gains.mint(c.bb, E18(7));
    await c.bb.connect(c.operator).buyAndBurn(E6(100), E18(1));
    expect(await c.gains.balanceOf(DEAD)).to.equal(E18(5007));
  });

  it("works through a Uniswap v4 pool (newer router layout)", async () => {
    const c = await setup({ withRoute: false });
    await c.router.setLatestLayout(true);
    await c.bb.setRoute(2, encodeKey(await c.usdc.getAddress(), await c.gains.getAddress()));
    await c.bb.connect(c.operator).buyAndBurn(E6(10), E18(1));
    expect(await c.gains.balanceOf(DEAD)).to.equal(E18(500));
    expect(await c.router.lastCommands()).to.equal("0x10");
  });

  it("refuses a buy below the minimum, even from a router that ignores it", async () => {
    const c = await setup();
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(100), E18(5001))).to.be.revertedWith("V3TooLittleReceived");
    await c.router.setMode(3, ZERO); // IgnoreMinimum
    await c.router.setRate(c.usdc, c.gains, E18(1) * 10n ** 12n);
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(100), E18(5000))).to.be.revertedWithCustomError(c.bb, "BelowMinimum");
    expect(await c.usdc.balanceOf(c.bb)).to.equal(E6(1500));
  });

  it("refuses when the router leaves USDC behind or pays someone else", async () => {
    const c = await setup();
    await c.router.setMode(2, ZERO); // LeaveBehind
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(100), E18(1))).to.be.revertedWithCustomError(c.bb, "InvalidAmount");
    await c.router.setMode(1, c.thief.address); // PayElsewhere
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(100), E18(1))).to.be.revertedWithCustomError(c.bb, "BelowMinimum");
    expect(await c.usdc.balanceOf(c.bb)).to.equal(E6(1500));
  });

  it("only the operator can buy, within the cap and the balance, with a minimum", async () => {
    const c = await setup();
    await expect(c.bb.connect(c.alice).buyAndBurn(E6(10), E18(1))).to.be.revertedWithCustomError(c.bb, "NotOperator");
    await expect(c.bb.connect(c.owner).buyAndBurn(E6(10), E18(1))).to.be.revertedWithCustomError(c.bb, "NotOperator");
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(1001), E18(1))).to.be.revertedWithCustomError(c.bb, "InvalidAmount");
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(10), 0)).to.be.revertedWithCustomError(c.bb, "InvalidAmount");
    await c.bb.setMaxPerBuy(E6(5000));
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(1501), E18(1))).to.be.revertedWithCustomError(c.bb, "InvalidAmount");
  });

  it("does nothing until $GAINS and a route are set", async () => {
    const c = await setup({ withGains: false });
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(10), E18(1))).to.be.revertedWithCustomError(c.bb, "GainsNotSet");
    await expect(c.bb.setRoute(0, c.v3)).to.be.revertedWithCustomError(c.bb, "GainsNotSet");
    await c.bb.setGains(c.gains);
    await expect(c.bb.connect(c.operator).buyAndBurn(E6(10), E18(1))).to.be.revertedWithCustomError(c.bb, "NoRoute");
  });

  it("$GAINS can be set only once", async () => {
    const c = await setup();
    await expect(c.bb.setGains(c.other)).to.be.revertedWithCustomError(c.bb, "GainsAlreadySet");
  });

  it("rejects routes that don't go from USDC to $GAINS", async () => {
    const c = await setup({ withRoute: false });
    const u = await c.usdc.getAddress(), g = await c.gains.getAddress(), o = await c.other.getAddress();
    await expect(c.bb.setRoute(0, path(u, 3000, o))).to.be.revertedWithCustomError(c.bb, "InvalidRoute");
    await expect(c.bb.setRoute(0, path(g, 3000, u))).to.be.revertedWithCustomError(c.bb, "InvalidRoute");
    await expect(c.bb.setRoute(1, encodeKey(u, o))).to.be.revertedWithCustomError(c.bb, "InvalidRoute");
    await expect(c.bb.setRoute(5, c.v3)).to.be.revertedWithCustomError(c.bb, "InvalidRoute");
    await c.bb.setRoute(0, path(u, 3000, o, 500, g)); // multi-hop ending in $GAINS is fine
  });

  it("a new route only takes effect 24 hours after it's announced", async () => {
    const c = await setup();
    const u = await c.usdc.getAddress(), g = await c.gains.getAddress();
    await expect(c.bb.setRoute(0, path(u, 10000, g))).to.emit(c.bb, "RouteAnnounced");
    expect(await c.bb.route()).to.equal(c.v3);
    await expect(c.bb.connect(c.alice).activateRoute()).to.be.revertedWithCustomError(c.bb, "TooEarly");
    await time.increase(86400);
    await c.bb.connect(c.alice).activateRoute(); // anyone can activate after the delay
    expect(await c.bb.route()).to.equal(path(u, 10000, g));
    await expect(c.bb.activateRoute()).to.be.revertedWithCustomError(c.bb, "TooEarly");
  });

  it("USDC and $GAINS can never be taken out; other tokens sent by mistake can", async () => {
    const c = await setup();
    await expect(c.bb.rescueToken(c.usdc, c.owner.address)).to.be.revertedWithCustomError(c.bb, "CannotRescue");
    await expect(c.bb.rescueToken(c.gains, c.owner.address)).to.be.revertedWithCustomError(c.bb, "CannotRescue");
    await c.other.mint(c.bb, E18(3));
    await c.bb.rescueToken(c.other, c.owner.address);
    expect(await c.other.balanceOf(c.owner.address)).to.equal(E18(3));
    await expect(c.bb.connect(c.alice).rescueToken(c.other, c.alice.address)).to.be.revertedWithCustomError(c.bb, "OwnableUnauthorizedAccount");
  });

  it("admin functions are owner-only and ownership can't be renounced", async () => {
    const c = await setup();
    for (const call of [
      c.bb.connect(c.alice).setOperator(c.alice.address),
      c.bb.connect(c.alice).setMaxPerBuy(1),
      c.bb.connect(c.alice).setRoute(0, c.v3),
    ]) await expect(call).to.be.revertedWithCustomError(c.bb, "OwnableUnauthorizedAccount");
    await expect(c.bb.renounceOwnership()).to.be.revertedWith("Renounce disabled");
    await c.bb.setOperator(c.alice.address);
    await c.bb.connect(c.alice).buyAndBurn(E6(1), E18(1));
  });

  it("end to end: an executed order's fee lands here and becomes burned $GAINS", async () => {
    const c = await setup();
    const [, , alice] = await ethers.getSigners();
    const keeper = c.operator;
    const nvda = await (await ethers.getContractFactory("MockERC20")).deploy("NVDA", "wNVDAx", 18, 0);
    const book = await (await ethers.getContractFactory("StockGainsOrderBook")).deploy(
      c.owner.address, await c.router.getAddress(), keeper.address, await c.bb.getAddress(), 100 // 1% fee to buyback
    );
    await book.setToken(nvda, true);
    await book.setToken(c.usdc, true);
    await book.announceV3Pool(nvda, c.usdc, 3000);
    await c.router.setRate(nvda, c.usdc, E6(200));
    await c.usdc.mint(await c.router.getAddress(), E6(1_000_000));
    await nvda.mint(alice.address, E18(10));
    await nvda.connect(alice).approve(book, E18(10));
    await book.connect(alice).createOrder(nvda, c.usdc, E18(10), E6(1900), 0);
    await book.connect(keeper).executeOrder(1, 0, path(await nvda.getAddress(), 3000, await c.usdc.getAddress()));
    expect(await c.usdc.balanceOf(c.bb)).to.equal(E6(1500) + E6(20)); // 1% of 2,000
    await c.bb.connect(keeper).buyAndBurn(E6(20), E18(1));
    expect(await c.gains.balanceOf(DEAD)).to.equal(E18(1000));
  });
});
