# StockGains

**Take-profit orders for tokenized stocks on Ink.** Pick a wrapped xStock you hold (like wNVDAx), set your target price, and StockGains sells it through Uniswap the moment the market pays your price, sending USDG (Paxos's Global Dollar) straight to your wallet.

Built with Next.js 14, React, TypeScript, Tailwind CSS, Framer Motion, Recharts, wagmi/viem and Supabase. Contracts in `contracts/` (Hardhat).

---

## 1. Run it on your computer

You need [Node.js 18.17 or newer](https://nodejs.org) (choose the "LTS" download).

```bash
# in the project folder
npm install
npm run dev
```

Open http://localhost:3000 and click **Start Gaining**, then **Connect wallet**. There is no sign-up: your wallet is your account. In demo mode each wallet gets a sample portfolio so you can try everything.

Demo mode saves everything in your browser, so no account or database is needed. To start fresh, go to **Settings → Reset demo data**.

## 2. Deploy to Vercel

1. Create a free account at [github.com](https://github.com) and make a new repository.
2. Upload this project folder to it (GitHub's "uploading an existing file" link works; drag the folder contents in, **without** `node_modules` or `.next`).
3. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import the repository.
4. Vercel detects Next.js automatically. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_DATA_MODE` = `mock`
5. Click **Deploy**. In about a minute you'll have a live link.

That's the full demo online. Step 3 below switches it to real accounts and a real database.

## 3. Connect Supabase (real accounts + database)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the contents of `supabase/migrations/0001_gain_stock_schema.sql`, and click **Run**. This creates all tables with security rules so each user only sees their own data.
3. In **Project Settings → API**, copy the **Project URL** and the **anon public** key.
4. In **Authentication → Sign In / Providers**, enable **Web3 Wallet** (Ethereum). In **Authentication → URL Configuration**, set **Site URL** to your Vercel link (e.g. `https://your-app.vercel.app`) and add it to **Redirect URLs**.
5. In Vercel → your project → **Settings → Environment Variables**, set:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_DATA_MODE` | `supabase` |
   | `NEXT_PUBLIC_SUPABASE_URL` | your Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your anon key |
   | `NEXT_PUBLIC_SITE_URL` | your Vercel link |

6. **Deployments → ⋯ → Redeploy.**

There are no emails or passwords. Connecting a wallet asks the user to sign a free "Sign in with Ethereum" message, which creates their account and keeps their data private through row-level security. If the Supabase keys are missing, the app safely falls back to demo mode.

For local development, copy `.env.example` to `.env.local` and fill in the same values.

---

## Live prices (no keys needed)

Live prices are read straight from each stock's Uniswap pool on Ink, the market orders actually sell into (`src/lib/server/ink-prices.ts`). Price history comes from Hyperliquid's public spot markets where the same xStock trades there (NVIDIA xStock is `@702`). The server routes `/api/market/quotes` and `/api/market/bars` do this, so there are no API keys to set up. If prices can't be reached, the app falls back to a clearly labelled simulated feed.

To add a stock, add it to `src/data/mock/stocks.ts` and to `contracts/scripts/lib/ink.ts`.

## Wallet connection (Ink)

The **Connect wallet** button works with any browser wallet: MetaMask, Rabby, Coinbase Wallet, Brave and others are detected automatically.

| Setting | Value |
|---|---|
| Network | Ink, chain ID 57073, gas paid in ETH |
| `NEXT_PUBLIC_INK_RPC_URL` | Optional. Defaults to `https://rpc-gel.inkonchain.com` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Optional. Lets phone wallets connect by QR code. Free ID at https://cloud.reown.com |

If your wallet doesn't know Ink yet, pressing **Switch to Ink** asks it to add it. Users need a little ETH on Ink for gas: https://support.kraken.com/articles/bridge-coins-on-ink

**On-chain gain orders:** once the order book is deployed (see `contracts/DEPLOY.md`), "Set gain" places a real order: your xStock tokens are held by the `StockGainsOrderBook` contract and sold through Uniswap only when you'd receive at least your target in USDG. The keeper (`npm run keeper` in `contracts`) executes them. Until it's deployed, orders are signed and watched in the app only.

## How the code is organised

```
src/
  app/                 Pages (routes). (app)/ shows the connect-wallet screen until a wallet is connected
  components/
    brand/             EG mark (SVG) and the rotating logo
    wallet/            Connect button, wallet menu, connect screen (WalletGate)
    gain/              Gain setter, 5-step order flow, orders table, trigger screen
    charts/            Recharts wrappers
    layout/            App shell (sidebar, top bar, mobile nav), theme toggle
    ui/                Buttons, cards, inputs, dialogs (shadcn/ui conventions)
  lib/
    chains.ts          Ink network definition
    wagmi.ts           Wallet connection config
    types.ts           Data models: Stock, GainOrder, Position, ...
    gain-math.ts       Target / gain / distance calculations
  services/            All business logic. Components never touch storage directly.
    stock-service, gain-order-service, portfolio-service,
    analytics-service, user-service, auth-service (wallet sign-in), activity-service
    wallet-service.ts  Order-signing message + friendly wallet errors
    providers/
      market-data.ts   Live (Hyperliquid) + simulated price feeds, picked automatically
      execution.ts     ← plug in a real brokerage here
    repositories/      Mock (browser) or Supabase storage, same interface
  store/               React state: auth, theme, toasts, gain store
  data/mock/           Demo-only catalog and seed data
supabase/
  migrations/          Database schema + security rules
  functions/gain-watcher/  Server-side trigger job for production
```

**Data flow:** page → `useGainStore()` → service → repository/provider. Swapping mock for real means changing the provider or repository, not the UI.

**Theme:** every colour is a CSS variable in `src/app/globals.css` (`:root` for light, `.dark` for dark). Change the palette there and the whole app follows.

**SG logo:** `components/brand/sg-mark.tsx` draws the mark; `sg-logo.tsx` handles the rotation. Each completed turn flips the tile red ↔ black.

## Going live (real money) checklist

These are required before any real trading. They're out of scope for this build.

1. **Market data:** implement `MarketDataProvider` in `services/providers/market-data.ts` with a licensed data vendor.
2. **Execution:** implement `ExecutionEngine` in `services/providers/execution.ts` with a regulated brokerage API (or your on-chain router for tokenized stocks).
3. **Server-side triggering:** in demo mode the browser watches prices, so orders only trigger while the app is open. Deploy `supabase/functions/gain-watcher` and schedule it (Supabase Cron, every minute), then remove the browser watcher in `store/gain-store.tsx`.
4. **Lock down writes:** let only the server create `transactions` and change order status to `triggered`.
5. **Legal/compliance:** offering automated trading to the public is regulated in most countries. Get proper advice for where you operate.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build (what Vercel runs) |
| `npm run start` | Serve the production build |
| `npm run lint` | Lint |
| `npm run typecheck` | TypeScript check |
