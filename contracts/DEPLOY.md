# Deploying StockGains on Ink

You deploy with **your own wallets**. Private keys only ever live in `contracts\.env` on your
computer. That file is git-ignored. Never paste a key in chat, on GitHub, or in Vercel.

You need two wallets, which `npm run new-wallet` creates for you (step 3):
- **Deployer wallet**: becomes the contract owner. Needs a little **ETH on Ink** for gas.
- **Keeper wallet**: executes orders and buybacks. Also needs a little ETH on Ink.

To get ETH on Ink, bridge it from Ethereum or another L2 (for example with the official
bridge linked from inkonchain.com, or Relay).

Type only the lines inside the grey boxes, one at a time, pressing Enter after each.

## 1. Get the code

Open Command Prompt in your project folder (the one with `package.json`), then:

```
git checkout main
```
```
git pull
```
```
cd contracts
```
```
npm install
```

## 2. Run the tests

```
set HARDHAT_DISABLE_TELEMETRY_PROMPT=true
```
```
npm test
```

All tests should pass.

## 3. Create your NEW wallets (on this computer)

```
npm run new-wallet
```

This creates a new **deployer** wallet and a new **keeper** wallet right here on your computer
and writes their keys into `contracts\.env` (never shown on screen, never uploaded). It prints
only the two public addresses. If `.env` already had wallets, it's backed up first as
`contracts\.env.backup-<date>` so you never lose access to older contracts. The 12-word recovery
phrases are saved in `contracts\.env.recovery`: keep that file private.

Send a little **ETH on Ink** to **both** printed addresses (about $5–10 each is plenty for gas).

Check the deployer is set up:

```
npm run balance
```

It should show **Chain ID: 57073** and an ETH balance above 0.

## 4. Deploy the order book

```
npm run deploy:orderbook
```

The script:
1. Refuses to run without your key, on the wrong chain, or with no ETH for gas.
2. Checks USDG and the stock tokens on-chain (address, symbol, decimals). A stock that doesn't
   check out is skipped, never guessed.
3. Deploys `StockGainsOrderBook` with the Uniswap UniversalRouter fixed forever.
4. Finds the Uniswap v3 pools for each stock (with USDG, or via WETH) and approves them.
5. Allow-lists the tokens and saves `src\lib\contracts\deployed-orderbook.json` for the website.
6. Verifies the source on the Ink explorer.

## 5. Deploy the $GAINS buyback

```
npm run deploy:buyback
```

It deploys `GainsBuyback`, makes the keeper its operator, and sets the order book fee
(0.25%, from `BUYBACK_FEE_BPS`) to go to it. Fees collect there until $GAINS is set.

## 6. Verify (if step 4 or 5 said verification didn't work)

```
npm run verify
```

Both contracts then show their code on https://explorer.inkonchain.com.

## 7. Put it live on the website

```
cd ..
```
```
git add src/lib/contracts
```
```
git commit -m "StockGains contracts deployed on Ink"
```
```
git push
```

Vercel rebuilds automatically.

## 8. Start the keeper

In a new Command Prompt window:

```
cd contracts
```
```
set HARDHAT_DISABLE_TELEMETRY_PROMPT=true
```
```
npm run keeper
```

It checks every 30 seconds. For each order it simulates selling through every **approved** pool.
The contract refuses any sale below the owner's target, so it only executes when the market
really pays, and it picks the route that pays the owner most. Leave it running.

## Switch on $GAINS burns (only once $GAINS is live on Ink)

Put the official $GAINS address in `contracts\.env`:

```
GAINS_ADDRESS=0x...
```

```
npm run buyback:gains
```

This sets $GAINS **permanently** and finds its Uniswap pool. If $GAINS trades in a Uniswap v4
pool, also add `GAINS_V4_POOL=fee,tickSpacing,hooks`. Push the updated file and restart the
keeper; it buys and burns every hour once at least 5 USDG has collected.

## Orders pay out in USDG

On Ink, the tokenized-stock liquidity (the Ink Foundation's Uniswap pools) is quoted in
**USDG** (Global Dollar, issued by Paxos), so StockGains orders sell into USDG. USDG is a regular
1:1 US-dollar stablecoin and can be swapped to USDC on Ink.

## Adding more stocks

When a new wrapped xStock has a Uniswap pool on Ink:
1. Add it to `STOCKS` in `scripts\lib\ink.ts` and to `src\data\mock\stocks.ts`.
2. If its pool is Uniswap v4, add it to `scripts\v4-pools.json`.
3. From the owner wallet call `setToken(tokenAddress, true)` on the explorer, then run `npm run pools`.

## Uniswap pools

Orders can only be sold through pools the order book has approved. This stops anyone with the
keeper key from routing orders through a pool they built to skim users' gains.

- Pools approved during the deploy work straight away.
- Pools added later only work **24 hours** after you add them.

To stop using a pool immediately, call `disablePool(poolId)` from the owner wallet.

## Owner controls (deployer wallet)

The owner can: change the keeper, change the fee (max 1%), add/remove tokens for new orders,
approve pools (24h delay once orders exist) or disable them, pause new orders and executions.
The owner **cannot** move, withdraw or freeze anyone's tokens, and cannot change the swap router.
Cancelling always works, even when paused.

## What users should know

- Like any limit order, an order is guaranteed **at least** its target, not the best price.
- xStocks are issued by Backed, which can pause its own tokens. While a token is paused, no
  contract can move it, so cancelling waits until it's unpaused.

## Not audited

This contract has tests and an internal review but no professional audit yet. Start with small
amounts.
