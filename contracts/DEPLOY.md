# Deploying the ElyGains order book on Elysium

You deploy with **your own wallets**. Private keys only ever live in `contracts\.env` on your
computer. That file is git-ignored. Never paste a key in chat, on GitHub, or in Vercel.

You need:
- **Deployer wallet**: has a little **HYPE on Elysium** for gas. Becomes the contract owner.
- **Keeper wallet**: a separate wallet that executes orders. Also needs a little HYPE on Elysium.
  For the deploy you only need its **address**.

Your Robinhood Chain wallets work on Elysium too (same addresses, same keys). They just need HYPE
on Elysium. To get HYPE there, bridge it from HyperEVM:
https://elysium.kinetiq.xyz/docs/token-bridging-on-elysium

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

## 3. Fill in your .env

If you already have a `contracts\.env` from Robinhood Chain, keep it. The deployer key and
keeper address can stay the same. Just delete any line starting with `RPC_URL=`.

Otherwise:

```
copy .env.example .env
```
```
notepad .env
```

Set:

```
DEPLOYER_PRIVATE_KEY=your deployer private key
KEEPER_ADDRESS=0x...your keeper wallet ADDRESS
FEE_BPS=0
```

`FEE_BPS` is the protocol fee in basis points: `0` = no fee, `25` = 0.25%, max `100` (1%).

Check the deployer is set up:

```
npm run balance
```

It should show **Chain ID: 99901** and a HYPE balance above 0.

## 4. Deploy

```
npm run deploy:orderbook
```

The script:
1. Refuses to run without your key, on the wrong chain, or with no HYPE for gas.
2. Checks USDC, wNVDAx and wANTx on-chain (address, symbol, decimals).
3. Deploys `ElyGainsOrderBook` with the Uniswap UniversalRouter fixed forever.
4. Checks the Uniswap v4 stock pools in `scripts\v4-pools.json` exist and have liquidity, then
   approves them (plus any Uniswap v3 pools it finds for the stocks).
5. Allow-lists USDC, wNVDAx and wANTx.
6. Saves `src\lib\contracts\deployed-orderbook.json` for the website.
7. Tries to verify the source on the explorer automatically.

### Verify by hand (if step 7 didn't work)

The deploy also saves `contracts\standard-input.json`. On the explorer
(https://elyscan.live), open your contract's page, choose **Verify & Publish** and use:
- Method: **Solidity (Standard JSON input)**
- Compiler: **v0.8.20+commit.a1b79de6**
- Contract name: **ElyGainsOrderBook**
- License: **MIT**
- File: `contracts\standard-input.json`

## 5. Put it live on the website

From the project folder (one level up from `contracts`):

```
cd ..
```
```
git add src/lib/contracts/deployed-orderbook.json
```
```
git commit -m "ElyGains order book deployed"
```
```
git push
```

Vercel rebuilds automatically.

## 6. Start the keeper

On the machine that runs the keeper, put this in `contracts\.env`:

```
KEEPER_PRIVATE_KEY=your keeper private key
```

Then, in a new Command Prompt window:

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

## Adding more stocks

When a new xStock launches on Elysium:
1. Add it to `STOCKS` in `scripts\lib\elysium.ts` and to `src\data\mock\stocks.ts`.
2. Add its Uniswap v4 pool to `scripts\v4-pools.json`.
3. From the owner wallet call `setToken(tokenAddress, true)` on the explorer, then run `npm run pools`.

## Uniswap pools

Orders can only be sold through pools the order book has approved. This stops anyone with the
keeper key from routing orders through a pool they built to skim users' gains.

- Pools approved during the deploy work straight away.
- Pools added later only work **24 hours** after you add them (anyone can see the announcement
  on-chain and cancel their orders if they don't trust it).

To stop using a pool immediately, call `disablePool(poolId)` from the owner wallet.

## Owner controls (deployer wallet)

The owner can: change the keeper, change the fee (max 1%), add/remove tokens for new orders,
approve pools (24h delay once orders exist) or disable them, pause new orders and executions.
The owner **cannot** move, withdraw or freeze anyone's tokens, and cannot change the swap router.
Cancelling always works, even when paused.

## What users should know

- Like any limit order, an order is guaranteed **at least** its target, not the best price.
- The xStock issuer can pause its own tokens. While a token is paused, no contract can move it,
  so cancelling waits until it's unpaused.

## Not audited

This contract has tests and an internal review but no professional audit yet. Start with small
amounts.
