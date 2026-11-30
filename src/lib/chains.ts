// Elysium network definition: Kinetiq's Hyperliquid L2 (Arbitrum Orbit rollup), HYPE for gas.
// Sources: Uniswap SDK chain 99901, ethereum-lists/chains, Kinetiq's Elysium docs.
import { defineChain } from "viem";

export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elyscan", url: "https://elyscan.live" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

/** The network the app runs on. */
export const activeChain = elysium;

export const shortAddress = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const explorerAddressUrl = (a: string) => `${activeChain.blockExplorers.default.url}/address/${a}`;
export const explorerTxUrl = (tx: string) => `${activeChain.blockExplorers.default.url}/tx/${tx}`;
