"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Copy, ExternalLink, LogOut, Wallet, AlertTriangle, Droplets } from "lucide-react";
import { useAccount, useBalance, useConnect, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { formatUnits } from "viem";
import { activeChain, explorerAddressUrl, shortAddress, TESTNET_FAUCET } from "@/lib/chains";
import { walletConnectEnabled } from "@/lib/wagmi";
import { walletService } from "@/services/wallet-service";
import { useToast } from "@/store/toast-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Avoids hydration mismatches: wallet state only exists in the browser. */
function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function useWalletStatus() {
  const { address, isConnected, chainId } = useAccount();
  const mounted = useMounted();
  return {
    mounted,
    address,
    isConnected: mounted && isConnected,
    wrongNetwork: mounted && isConnected && chainId !== activeChain.id,
  };
}

export function ConnectWalletButton({ compact = false }: { compact?: boolean }) {
  const { mounted, address, isConnected, wrongNetwork } = useWalletStatus();
  const [modal, setModal] = useState(false);
  const [menu, setMenu] = useState(false);

  if (!mounted) return <div className="h-10 w-10 rounded-full border border-border sm:w-36" aria-hidden />;

  if (!isConnected) {
    return (
      <>
        <Button size="sm" onClick={() => setModal(true)} className={cn(compact && "w-10 px-0")} aria-label="Connect wallet">
          <Wallet className="h-4 w-4" />
          <span className={cn(compact ? "sr-only" : "hidden sm:inline")}>Connect wallet</span>
        </Button>
        <ConnectWalletModal open={modal} onClose={() => setModal(false)} />
      </>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setMenu(!menu)}
        className={cn("flex h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold hover:bg-surface",
          wrongNetwork ? "border-primary text-primary" : "border-border")}
        aria-label="Wallet menu"
      >
        {wrongNetwork ? <AlertTriangle className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-primary" />}
        <span className="hidden sm:inline tabular">{wrongNetwork ? "Wrong network" : shortAddress(address)}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>
      <AnimatePresence>{menu && <WalletMenu onClose={() => setMenu(false)} />}</AnimatePresence>
    </div>
  );
}

function WalletMenu({ onClose }: { onClose: () => void }) {
  const { address, connector } = useAccount();
  const { wrongNetwork } = useWalletStatus();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending } = useSwitchChain();
  const { data: balance } = useBalance({ address, chainId: activeChain.id });
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  if (!address) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
        className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-bg shadow-lift">
        <div className="border-b border-border p-4">
          <p className="text-xs text-muted">Connected with {connector?.name ?? "wallet"}</p>
          <p className="mt-1 font-display text-lg font-semibold tabular">{shortAddress(address)}</p>
          <p className="mt-1 text-sm text-muted tabular">
            {balance ? `${Number(formatUnits(balance.value, balance.decimals)).toFixed(4)} ${balance.symbol}` : "Loading balance…"} on {activeChain.name}
          </p>
        </div>
        {wrongNetwork && (
          <div className="border-b border-border bg-primary/10 p-4">
            <p className="text-sm font-semibold text-primary">Your wallet is on a different network</p>
            <Button size="sm" className="mt-3 w-full" loading={isPending}
              onClick={() => switchChain({ chainId: activeChain.id }, {
                onError: (e) => toast({ title: "Couldn't switch network", body: walletService.describeError(e), kind: "error" }),
              })}>
              Switch to {activeChain.name}
            </Button>
          </div>
        )}
        <div className="py-1 text-sm">
          <button className="flex w-full items-center gap-2 px-4 py-2.5 hover:bg-surface"
            onClick={async () => { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy address"}
          </button>
          <a href={explorerAddressUrl(address)} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2.5 hover:bg-surface">
            <ExternalLink className="h-4 w-4" />View on explorer
          </a>
          {activeChain.testnet && (
            <a href={TESTNET_FAUCET} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2.5 hover:bg-surface">
              <Droplets className="h-4 w-4" />Get testnet ETH
            </a>
          )}
          <button className="flex w-full items-center gap-2 px-4 py-2.5 hover:bg-surface" onClick={() => { disconnect(); onClose(); toast({ title: "Wallet disconnected" }); }}>
            <LogOut className="h-4 w-4" />Disconnect
          </button>
        </div>
      </motion.div>
    </>
  );
}

export function ConnectWalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connectors, connect, isPending, variables } = useConnect();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  // EIP-6963 gives each installed wallet its own entry; hide the generic
  // "Injected" fallback when a named wallet is already listed.
  const named = connectors.filter((c) => c.id !== "injected");
  const list: readonly Connector[] = named.some((c) => c.type === "injected") ? named : connectors;
  const pendingId = isPending ? (variables?.connector as Connector | undefined)?.uid : undefined;

  const choose = (c: Connector) => {
    setError(null);
    connect({ connector: c, chainId: activeChain.id }, {
      onSuccess: () => { toast({ title: "Wallet connected", body: `Using ${c.name} on ${activeChain.name}.` }); onClose(); },
      onError: (e) => setError(walletService.describeError(e)),
    });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Connect wallet">
      <p className="mb-4 text-sm text-muted">Choose a wallet to use on {activeChain.name}.</p>
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.uid}>
            <button onClick={() => choose(c)} disabled={isPending}
              className="flex w-full items-center gap-3 rounded-2xl border border-border px-4 py-3 text-left transition-colors hover:border-primary disabled:opacity-60">
              {c.icon
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={c.icon} alt="" className="h-8 w-8 rounded-lg" />
                : <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2"><Wallet className="h-4 w-4" /></span>}
              <span className="flex-1 font-semibold">{c.id === "injected" ? "Browser wallet" : c.name}</span>
              {pendingId === c.uid && <span className="text-xs text-muted">Check your wallet…</span>}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="text-sm text-muted">No wallets found.</li>}
      </ul>
      {error && <p className="mt-4 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{error}</p>}
      <p className="mt-5 text-xs leading-relaxed text-muted">
        No wallet yet? Install <a className="font-semibold text-fg underline" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a> or <a className="font-semibold text-fg underline" href="https://rabby.io" target="_blank" rel="noreferrer">Rabby</a>.
        {!walletConnectEnabled && " On a phone, open this site inside your wallet app's built-in browser."}
        {" "}Stock Gains never asks for your seed phrase.
      </p>
    </Dialog>
  );
}
