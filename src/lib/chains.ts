// Ink network definition: Kraken's Ethereum L2 (OP Stack, Optimism Superchain), ETH for gas.
// Sources: Ink docs (chain 57073, rpc-gel.inkonchain.com, explorer.inkonchain.com).
import { defineChain } from "viem";

export const ink = defineChain({
  id: 57073,
  name: "Ink",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_INK_RPC_URL || "https://rpc-gel.inkonchain.com"] } },
  blockExplorers: { default: { name: "Ink Explorer", url: "https://explorer.inkonchain.com" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

/** The network the app runs on. */
export const activeChain = ink;

export const shortAddress = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const explorerAddressUrl = (a: string) => `${activeChain.blockExplorers.default.url}/address/${a}`;
export const explorerTxUrl = (tx: string) => `${activeChain.blockExplorers.default.url}/tx/${tx}`;
