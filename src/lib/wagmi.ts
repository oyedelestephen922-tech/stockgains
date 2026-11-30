// Wallet connection config. Browser wallets (MetaMask, Rabby, Coinbase Wallet
// extension, Brave…) are discovered automatically via EIP-6963. Mobile wallets
// connect through WalletConnect when NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is set.
import { createConfig, http } from "wagmi";
import { injected } from "@wagmi/core";
import { walletConnect } from "@gs/walletconnect-connector";
import { elysium } from "./chains";

const wcProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const walletConnectEnabled = Boolean(wcProjectId);

const chains = [elysium] as const;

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
          metadata: { name: "ElyGains", description: "Take-profit orders for tokenized stocks on Elysium.", url: siteUrl, icons: [`${siteUrl}/icon.svg`] },
        })]
      : []),
  ],
  transports: {
    [elysium.id]: http(),
  },
});

declare module "wagmi" {
  interface Register { config: typeof wagmiConfig }
}
