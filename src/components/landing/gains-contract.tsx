"use client";
// The official $GAINS contract address, with copy and explorer links.
import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import token from "@/lib/contracts/gains-token.json";
import { explorerAddressUrl } from "@/lib/chains";

export const GAINS_TOKEN = /^0x[0-9a-fA-F]{40}$/.test(token.address) ? token : null;

export function GainsContract() {
  const [copied, setCopied] = useState(false);
  if (!GAINS_TOKEN) return null;
  const ca = GAINS_TOKEN.address;

  return (
    <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-fg">
          Official ${GAINS_TOKEN.symbol} contract address
        </p>
        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
          Live on Ink
        </span>
      </div>
      <button
        type="button"
        onClick={async () => {
          try { await navigator.clipboard.writeText(ca); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
        }}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-bg px-4 py-3 text-left transition-colors hover:border-fg/30"
        aria-label="Copy $GAINS contract address"
      >
        <span className="break-all font-mono text-sm text-fg">{ca}</span>
        {copied ? <Check className="h-4 w-4 shrink-0 text-emerald-400" /> : <Copy className="h-4 w-4 shrink-0 text-muted" />}
      </button>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {GAINS_TOKEN.launchpad && (
          <a href={GAINS_TOKEN.launchpad} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            Buy $GAINS <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <a href={explorerAddressUrl(ca)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          View on Ink Explorer <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
