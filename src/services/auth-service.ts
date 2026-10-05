// Wallet-based identity. Connecting a wallet IS signing in.
//  - Mock mode: the wallet address is the account id; data lives in this browser.
//  - Supabase mode: "Sign in with Ethereum" (supabase.auth.signInWithWeb3) proves
//    the user owns the wallet and creates/reuses an account for it, so the
//    database's row-level security keeps every wallet's data private.
import type { EthereumWeb3Credentials } from "@supabase/supabase-js";
import type { User } from "@/lib/types";
import { config } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";
import { shortAddress } from "@/lib/chains";

/** Minimal EIP-1193 provider shape (what wallets expose) */
export type WalletProvider = { request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown> };

export interface AuthService {
  /** Returns the account for this wallet, signing in first if needed. */
  sessionFor(address: string, wallet?: WalletProvider): Promise<User>;
  signOut(): Promise<void>;
}

const fromAddress = (address: string, id = address.toLowerCase(), createdAt = new Date().toISOString()): User => ({
  id,
  walletAddress: address,
  displayName: shortAddress(address),
  createdAt,
});

const mockService: AuthService = {
  async sessionFor(address) {
    const key = `gs:wallet-since:${address.toLowerCase()}`;
    let since = localStorage.getItem(key);
    if (!since) { since = new Date().toISOString(); localStorage.setItem(key, since); }
    return fromAddress(address, address.toLowerCase(), since);
  },
  async signOut() {},
};

const supabaseService: AuthService = {
  async sessionFor(address, wallet) {
    const sb = getSupabase();
    // Reuse an existing session if it belongs to this same wallet
    const { data: existing } = await sb.auth.getUser();
    const linked = (existing.user?.user_metadata?.wallet_address as string | undefined)
      ?? (existing.user?.identities?.[0]?.identity_data?.address as string | undefined);
    if (existing.user && linked?.toLowerCase() === address.toLowerCase()) {
      return fromAddress(address, existing.user.id, existing.user.created_at);
    }
    if (existing.user) await sb.auth.signOut();

    const { data, error } = await sb.auth.signInWithWeb3({
      chain: "ethereum",
      // The connected wallet's EIP-1193 provider (MetaMask, Rabby, WalletConnect, ...)
      wallet: wallet as unknown as Extract<EthereumWeb3Credentials, { wallet?: unknown }>["wallet"],
      statement: "Sign in to Stock Gains with your wallet. This is free and does not move funds.",
    });
    if (error || !data.user) throw new Error(error?.message ?? "Wallet sign-in failed.");
    await sb.auth.updateUser({ data: { wallet_address: address } }).catch(() => {});
    return fromAddress(address, data.user.id, data.user.created_at);
  },
  async signOut() {
    await getSupabase().auth.signOut();
  },
};

export const authService: AuthService = config.dataMode === "supabase" ? supabaseService : mockService;
