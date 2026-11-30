/**
 * Elysium mainnet (Kinetiq's Hyperliquid L2, chain ID 99901, HYPE for gas).
 *
 * Sources:
 *  - Uniswap contracts: Uniswap's SDK (sdk-core addresses.ts / universal-router-sdk constants.ts, chain 99901)
 *  - Tokens and stock pools: elysium.kinetiq.xyz/tokens and public deployment records of live Elysium projects
 * The deploy script re-checks every address on-chain (code exists, symbol, decimals) before using it.
 */
export const ELYSIUM = {
  chainId: 99901,
  name: "Elysium",
  rpc: "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elyscan.live",
};

/** Uniswap on Elysium. UniversalRouter v2.1.2 (v4 swaps use the layout with minHopPriceX36). */
export const UNISWAP = {
  universalRouter: "0xA13f7611115752DEB2B13813BDDE16A5073e4b45",
  v3Factory: "0x1707327F626496A7b5b3872e7E4d2879Df7d7a9f",
  v4PoolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1",
  v4StateView: "0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE",
};

/** Wrapped HYPE, the hub token for two-hop v3 routes. */
export const WHYPE = { symbol: "WHYPE", address: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81" };

/** What orders pay out in. */
export const USDC = { symbol: "USDC", name: "USD Coin", address: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65" };

/**
 * Tokenized stocks on Elysium: xStocks bridged from HyperEVM and wrapped.
 * `ticker` is the underlying stock; `symbol` is what the token contract reports.
 * Add new stocks here when they launch on Elysium, plus their pool in scripts/v4-pools.json.
 */
export const STOCKS = [
  { ticker: "NVDA", symbol: "wNVDAx", name: "NVIDIA", address: "0x11265018bF2d5a99fb71EFaE73aD670203C1dF44" },
  { ticker: "ANT", symbol: "wANTx", name: "Anthropic", address: "0xd7d0288Cef796cCc5752B4352f80b74aD2929334" },
];
