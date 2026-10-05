// Wallet connection config. Browser wallets (MetaMask, Rabby, Coinbase Wallet
// extension, Brave…) are discovered automatically via EIP-6963. Mobile wallets
// connect through WalletConnect when NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is set.
import { createConfig, http } from "wagmi";
import { injected } from "@wagmi/core";
import { walletConnect } from "@gs/walletconnect-connector";
import { activeChain, robinhoodChain, robinhoodChainTestnet } from "./chains";

const wcProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const walletConnectEnabled = Boolean(wcProjectId);

// The active chain is listed first so wallets default to it.
const chains = activeChain.id === robinhoodChain.id
  ? ([robinhoodChain, robinhoodChainTestnet] as const)
  : ([robinhoodChainTestnet, robinhoodChain] as const);

export const wagmiConfig = createConfig({
  chains,
  ssr: true,
  multiInjectedProviderDiscovery: true,
  connectors: [
    injected({ shimDisconnect: true }),
    ...(wcProjectId
      ? [walletConnect({
          projectId: wcProjectId,
          showQrModal: true,
          metadata: { name: "Stock Gains", description: "Set your gain. Take profit automatically.", url: siteUrl, icons: [`${siteUrl}/icon.svg`] },
        })]
      : []),
  ],
  transports: {
    [robinhoodChain.id]: http(),
    [robinhoodChainTestnet.id]: http(),
  },
});

declare module "wagmi" {
  interface Register { config: typeof wagmiConfig }
}
