# Deploying the Stock Gains order book

You deploy with **your own wallets**. Private keys only ever live in `contracts\.env` on your
computer. That file is git-ignored. Never paste a key in chat, on GitHub, or in Vercel.

You need:
- **Deployer wallet**: has a little ETH on Robinhood Chain for gas. Becomes the contract owner.
- **Keeper wallet**: a separate wallet that executes orders. Needs a little ETH for gas.
  For the deploy you only need its **address**.

## 1. Get the code (Command Prompt)

Open Command Prompt in your `stockgains` folder (the one with `package.json`), then:

```bat
git checkout main
git pull
cd contracts
npm install
```

## 2. Run the tests

```bat
npm test
```

All tests should pass.

## 3. Fill in your .env

```bat
copy .env.example .env
notepad .env
```

Set:

```
DEPLOYER_PRIVATE_KEY=your deployer key
KEEPER_ADDRESS=0x...your keeper ADDRESS (not its key)
FEE_BPS=0
```

`FEE_BPS` is the protocol fee in basis points: `0` = no fee, `25` = 0.25%, max `100` (1%).
Fees go to `FEE_RECIPIENT` (defaults to the deployer).

Check the deployer has gas:

```bat
npm run balance
```

## 4. Deploy and verify

```bat
npm run deploy:orderbook
```

The script:
1. Refuses to run without your key, on the wrong chain, or with no gas.
2. Checks every stock token and USDG on-chain (address, symbol, decimals).
3. Deploys `StockGainsOrderBook` with the Uniswap UniversalRouter fixed forever.
4. Allow-lists TSLA, NVDA, AAPL, PLTR, META, GOOGL, SPY and USDG.
5. Saves `src\lib\contracts\deployed-orderbook.json` for the website.
6. Verifies the source on Blockscout (retries if the explorer is slow).

If verification fails, run it again later: `npm run verify:orderbook`

Open the Blockscout link it prints and check the **Contract** tab shows a green "verified" tick.

## 5. Put it live on the website

```bat
cd ..
git checkout -b orderbook-deployed
git add src/lib/contracts/deployed-orderbook.json
git commit -m "Order book deployed"
git push -u origin orderbook-deployed
```

Open a pull request on GitHub and merge it. Vercel redeploys; the "Set gain" flow now places
real on-chain orders.

## 6. Start the keeper (on the keeper machine)

The keeper's machine needs this repo, `npm install` in `contracts`, and a `contracts\.env` with:

```
KEEPER_PRIVATE_KEY=your keeper key
```

Then:

```bat
cd contracts
npm run keeper
```

It checks every 30 seconds. For each order it simulates selling through Uniswap (v3 pools, v3 via
WETH, and standard v4 pools). The contract refuses any sale below the owner's target, so it only
executes when the market really pays. Leave it running (a small always-on PC or VPS).

If a stock trades in a pool the keeper doesn't find automatically (e.g. a v4 pool with hooks),
copy `scripts\routes.example.json` to `scripts\routes.json`, add the pool, and set
`ROUTES_FILE=scripts/routes.json` in the keeper's `.env`.

## Owner controls (deployer wallet)

The owner can: change the keeper, change the fee (max 1%), add/remove tokens for new orders,
pause new orders and executions. The owner **cannot** move, withdraw or freeze anyone's tokens,
and cannot change the swap router. Cancelling always works, even when paused.

To change the keeper later, call `setKeeper(newAddress)` from the owner wallet on Blockscout
("Contract" tab → "Write contract").

## Not audited

This contract has tests but no professional audit yet. Start with small amounts.
