"use client";
// The user comes from the connected wallet. Without a wallet, visitors browse
// as a guest and see the whole app; a wallet is only needed to act.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAccount, useDisconnect } from "wagmi";
import type { User } from "@/lib/types";
import { authService, type WalletProvider } from "@/services/auth-service";
import { walletService } from "@/services/wallet-service";

export const GUEST_USER: User = {
  id: "guest",
  walletAddress: "",
  displayName: "Guest",
  createdAt: new Date(0).toISOString(),
  isGuest: true,
};

interface AuthState {
  /** Always set: the wallet user, or the guest preview user */
  user: User;
  isGuest: boolean;
  /** True only while the app restores a previous wallet session on first load */
  loading: boolean;
  /** True while a wallet sign-in is in progress */
  signingIn: boolean;
  error: string | null;
  retry: () => void;
  signOut: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { address, status, connector } = useAccount();
  const { disconnect } = useDisconnect();
  const [walletUser, setWalletUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mounted, setMounted] = useState(false);
  const current = useRef<string | null>(null);
  const connectorRef = useRef(connector);
  connectorRef.current = connector;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (status !== "connected" || !address) {
      if (status === "disconnected") {
        if (current.current) void authService.signOut();
        current.current = null;
        setWalletUser(null);
        setSigningIn(false);
      }
      return;
    }
    const key = `${address.toLowerCase()}:${attempt}`;
    if (current.current === key) return;
    current.current = key;
    setSigningIn(true);
    setError(null);
    (async () => {
      try {
        const provider = (await connectorRef.current?.getProvider()) as WalletProvider | undefined;
        const u = await authService.sessionFor(address, provider);
        if (current.current === key) setWalletUser(u);
      } catch (e) {
        if (current.current === key) { setWalletUser(null); setError(walletService.describeError(e)); }
      } finally {
        if (current.current === key) setSigningIn(false);
      }
    })();
  }, [address, status, attempt]);

  const user = walletUser ?? GUEST_USER;

  return (
    <AuthCtx.Provider
      value={{
        user,
        isGuest: !walletUser,
        loading: !mounted || status === "reconnecting",
        signingIn,
        error,
        retry: () => setAttempt((a) => a + 1),
        signOut: async () => { disconnect(); await authService.signOut(); setWalletUser(null); },
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
