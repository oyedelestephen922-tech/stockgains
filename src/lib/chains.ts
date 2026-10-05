// Robinhood Chain network definitions (Arbitrum Orbit L2, ETH for gas).
// Sources: docs.robinhood.com/chain and chainlist entries for 4663 / 46630.
import { defineChain } from "viem";

export const robinhoodChain = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
});

export const robinhoodChainTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.chain.robinhood.com/rpc"] } },
  blockExplorers: { default: { name: "Explorer", url: "https://explorer.testnet.chain.robinhood.com" } },
  testnet: true,
});

/** Which network the app targets. Defaults to testnet so nothing touches real funds by accident. */
export const activeChain =
  process.env.NEXT_PUBLIC_CHAIN === "mainnet" ? robinhoodChain : robinhoodChainTestnet;

export const TESTNET_FAUCET = "https://faucet.testnet.chain.robinhood.com";

export const shortAddress = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const explorerAddressUrl = (a: string) => `${activeChain.blockExplorers.default.url}/address/${a}`;
