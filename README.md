# Stock Gains

**Stocks in. Gains out.** Pick a stock, set your target gain, and let the take-profit order trigger when the target is reached.

Built with Next.js 14, React, TypeScript, Tailwind CSS, shadcn/ui-style components, Framer Motion, Recharts and Supabase.

> **Important:** this build uses **simulated prices and simulated execution**. No real trades are placed. The places to plug in real services are clearly marked (see "Going live" below).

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

## Real stock prices (Alpaca, free)

Without keys the site uses a clearly labelled **simulated** price feed. To show **real prices**:

1. Sign up free at https://alpaca.markets (email only; works from any country). A "paper" account is all you need.
2. In the Alpaca dashboard, open **API Keys** (right side of the Home page) and click **Generate New Keys**. Copy the **Key ID** and **Secret Key** (the secret is shown only once).
3. Add them as environment variables:
   - **Locally:** create a file called `.env.local` in the project folder with
     ```
     ALPACA_API_KEY_ID=your-key-id
     ALPACA_API_SECRET_KEY=your-secret-key
     ```
     then restart `npm run dev`.
   - **On Vercel:** Settings → Environment Variables → add both, then Redeploy.

The keys are only used by the app's server routes (`/api/market/quotes`, `/api/market/bars`), never sent to the browser, and `.env.local` is ignored by Git. The free plan gives real-time prices from the IEX exchange (very close to the full market price) and refreshes every 15 seconds; prices only move while the US market is open.

## Real stock prices (Alpaca)

Prices come from **Alpaca Market Data** through this app's own server routes (`/api/market/quotes`, `/api/market/bars`), so your keys are never sent to visitors' browsers. Without keys, the app uses a clearly labelled simulated feed.

1. Sign up free at https://alpaca.markets with your email (a **Paper** account is enough and is available worldwide).
2. In the Alpaca dashboard, open **API Keys → Generate New Keys** and copy the **Key ID** and **Secret Key**.
3. **On your computer:** create a file named `.env.local` in the project folder containing:
   ```
   ALPACA_API_KEY_ID=your_key_id
   ALPACA_API_SECRET_KEY=your_secret_key
   ```
   then restart `npm run dev`. (`.env.local` is in `.gitignore`, so it never goes to GitHub.)
4. **On Vercel:** Settings → Environment Variables → add the same two names and values → Redeploy.

The free plan gives real-time prices from the IEX exchange (very close to the full-market price for big stocks like these) and refreshes every 15 seconds while the page is open. Prices only move while the market trades; the top bar shows whether the NYSE is open.

## Wallet connection (Robinhood Chain)

The **Connect wallet** button (top right of the dashboard) works with any browser wallet: MetaMask, Rabby, Coinbase Wallet, Brave and others are detected automatically. Each gain order is **signed by the connected wallet** before it activates. Signing is free and moves no funds.

| Setting | Value |
|---|---|
| `NEXT_PUBLIC_CHAIN=testnet` (default) | Robinhood Chain Testnet, chain ID 46630. Free test ETH: https://faucet.testnet.chain.robinhood.com |
| `NEXT_PUBLIC_CHAIN=mainnet` | Robinhood Chain, chain ID 4663 (real funds) |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Optional. Lets phone wallets connect by QR code. Free ID at https://cloud.reown.com |

If your wallet doesn't know the network yet, pressing **Switch to Robinhood Chain** asks it to add it.

**On-chain gain orders:** once the order book is deployed (see `contracts/DEPLOY.md`) and the site runs with `NEXT_PUBLIC_CHAIN=mainnet`, "Set gain" places a real order: your stock tokens are held by the `StockGainsOrderBook` contract and sold through Uniswap only when you'd receive at least your target in USDG. The keeper (`npm run keeper` in `contracts`) executes them. Until then, orders are signed and watched in the app only.

## How the code is organised

```
src/
  app/                 Pages (routes). (app)/ shows the connect-wallet screen until a wallet is connected
  components/
    brand/             SG mark (SVG) and the rotating SGLogo
    wallet/            Connect button, wallet menu, connect screen (WalletGate)
    gain/              Gain setter, 5-step order flow, orders table, trigger screen
    charts/            Recharts wrappers
    layout/            App shell (sidebar, top bar, mobile nav), theme toggle
    ui/                Buttons, cards, inputs, dialogs (shadcn/ui conventions)
  lib/
    chains.ts          Robinhood Chain mainnet/testnet definitions
    wagmi.ts           Wallet connection config
    types.ts           Data models: Stock, GainOrder, Position, ...
    gain-math.ts       Target / gain / distance calculations
  services/            All business logic. Components never touch storage directly.
    stock-service, gain-order-service, portfolio-service,
    analytics-service, user-service, auth-service (wallet sign-in), activity-service
    wallet-service.ts  Order-signing message + friendly wallet errors
    providers/
      market-data.ts   Live (Alpaca) + simulated price feeds, picked automatically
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
