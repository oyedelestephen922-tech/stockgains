"use client";
import { useAuth } from "@/store/auth-provider";
import { GainStoreProvider } from "@/store/gain-store";
import { AppShell } from "@/components/layout/app-shell";
import { GainTriggeredOverlay } from "@/components/gain/gain-triggered-overlay";
import { FullScreenLoader } from "@/components/feedback/states";
import { WalletPromptProvider } from "@/components/wallet/wallet-prompt";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { loading } = useAuth();
  // Brief: only while a previously connected wallet reconnects on page load.
  if (loading) return <FullScreenLoader label="Loading Stock Gains" />;
  return (
    <GainStoreProvider>
      <WalletPromptProvider>
        <AppShell>{children}</AppShell>
        <GainTriggeredOverlay />
      </WalletPromptProvider>
    </GainStoreProvider>
  );
}
