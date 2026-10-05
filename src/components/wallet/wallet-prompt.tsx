"use client";
// Lets any button ask for a wallet only at the moment it's needed.
import { createContext, useCallback, useContext, useState } from "react";
import { useAuth } from "@/store/auth-provider";
import { ConnectWalletModal } from "./connect-wallet";

const Ctx = createContext<{ requireWallet: () => boolean; openConnect: () => void } | null>(null);

export function WalletPromptProvider({ children }: { children: React.ReactNode }) {
  const { isGuest } = useAuth();
  const [open, setOpen] = useState(false);
  const requireWallet = useCallback(() => {
    if (!isGuest) return true;
    setOpen(true);
    return false;
  }, [isGuest]);
  return (
    <Ctx.Provider value={{ requireWallet, openConnect: () => setOpen(true) }}>
      {children}
      <ConnectWalletModal open={open} onClose={() => setOpen(false)} />
    </Ctx.Provider>
  );
}

export function useWalletPrompt() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useWalletPrompt must be used inside WalletPromptProvider");
  return ctx;
}
