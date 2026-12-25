/**
 * Ink mainnet (Kraken's OP Stack L2, chain ID 57073, ETH for gas).
 *
 * Sources:
 *  - Chain: Ink docs (chain 57073, rpc-gel.inkonchain.com, explorer.inkonchain.com, Blockscout)
 *  - Uniswap v4 + UniversalRouter: developers.uniswap.org/docs/protocols/v4/deployments (Ink 57073)
 *  - Uniswap v3 factory: Uniswap governance "Official Uniswap v3 Deployments List" (Ink)
 *  - USDG: Paxos usdg-contract README (Ink proxy); USDC: Circle's USDC contract addresses
 *  - Wrapped xStocks: Ink explorer contract pages and public Ink integrations
 * The deploy script re-checks every address on-chain (code exists, symbol, decimals) before using it.
 */
export const INK = {
  chainId: 57073,
  name: "Ink",
  rpc: "https://rpc-gel.inkonchain.com",
  explorer: "https://explorer.inkonchain.com",
  gas: "ETH",
};

/** Uniswap on Ink. UniversalRouter v2.1.2 (v4 swaps use the layout with minHopPriceX36). */
export const UNISWAP = {
  universalRouter: "0x661E93cca42AfacB172121EF892830cA3b70F08d",
  v3Factory: "0x640887A9ba3A9C53Ed27D0F7e8246A4F933f3424",
  v4PoolManager: "0x360e68faccca8ca495c1b759fd9eee466db9fb32",
  v4StateView: "0x76fd297e2d437cd7f76d50f01afe6160f86e9990",
};

/** Wrapped ETH (OP Stack predeploy), the hub token for two-hop v3 routes. */
export const HUB_TOKEN = { symbol: "WETH", address: "0x4200000000000000000000000000000000000006" };

/**
 * What orders pay out in: USDG (Global Dollar, issued by Paxos). On Ink the stock
 * liquidity (the Ink Foundation's Uniswap pools) is quoted in USDG, not USDC.
 * Protocol fees are paid in this token too, so it's also what the $GAINS buyback spends.
 */
export const STABLE = {
  symbol: "USDG",
  name: "Global Dollar",
  address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D",
  decimals: 6,
};

/**
 * Tokenized stocks on Ink: Backed's wrapped xStocks (non-rebasing ERC-4626 wrappers),
 * which is where Ink's DEX liquidity is. `ticker` is the underlying stock; `symbol` is what
 * the token contract reports. A stock whose address doesn't check out on-chain is skipped.
 * Add new stocks here, plus any Uniswap v4 pool for them in scripts/v4-pools.json.
 */
export const STOCKS = [
  { ticker: "NVDA", symbol: "wNVDAx", name: "NVIDIA", address: "0xa8ddb5cd96b5222afe198316e9a57caa642850d5" },
  { ticker: "TSLA", symbol: "wTSLAx", name: "Tesla", address: "0xc3FdBe3A68EE5dE461D30415a8165cf9Aefe1171" },
  { ticker: "MSTR", symbol: "wMSTRx", name: "Strategy", address: "0x30987adF0B11dc698438a99BA04ec3a1AB2c7EaB" },
];
