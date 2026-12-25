"use client";
// Live $GAINS buyback & burn numbers, read straight from the GainsBuyback contract.
import { useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import { Flame } from "lucide-react";
import Artifact from "@/lib/contracts/GainsBuyback.json";
import deployment from "@/lib/contracts/deployed-buyback.json";
import { activeChain, explorerAddressUrl } from "@/lib/chains";
import { GAINS_TOKEN } from "./gains-contract";
import { STABLE_DECIMALS } from "@/lib/contracts/orderbook";

type Address = `0x${string}`;
const isAddress = (a: unknown): a is Address => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

export const BUYBACK = {
  address: isAddress(deployment.address) ? deployment.address : null,
  gains: isAddress(deployment.gains) ? deployment.gains : null,
  feeBps: deployment.feeBps,
};

const fmt = (v: unknown, d: number) =>
  typeof v === "bigint" ? Number(formatUnits(v, d)).toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—";

export function BuybackStats() {
  const address = BUYBACK.address;
  const c = { address: address ?? undefined, abi: Artifact.abi, chainId: activeChain.id } as const;
  const { data } = useReadContracts({
    contracts: [
      { ...c, functionName: "totalGainsBurned" },
      { ...c, functionName: "totalUsdcSpent" },
      { ...c, functionName: "usdcBalance" },
    ],
    query: { enabled: Boolean(address), refetchInterval: 60_000 },
  });
  if (!address) return null;
  const [burned, spent, pending] = (data ?? []).map((r) => r.result);

  return (
    <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-primary/30 bg-primary/5 p-6">
      <div className="flex items-center gap-2 text-sm font-semibold text-primary">
        <Flame className="h-4 w-4" />
        {BUYBACK.gains ? "Buyback & burn is live" : "Buyback & burn: collecting fees"}
      </div>
      <p className="mt-2 text-sm text-muted">
        {BUYBACK.gains
          ? `${BUYBACK.feeBps / 100}% of every executed order goes to the buyback contract, which buys $GAINS on Uniswap and sends all of it to the burn address. Nobody can withdraw those fees.`
          : `${BUYBACK.feeBps / 100}% of every executed order is collected in the buyback contract. ${GAINS_TOKEN ? "Buying and burning $GAINS switches on shortly." : "Once $GAINS launches on Ink, it will buy $GAINS and burn it."} Nobody can withdraw those fees.`}
      </p>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div><p className="text-xs text-muted">$GAINS burned</p><p className="font-display text-xl font-bold tabular">{fmt(burned, 18)}</p></div>
        <div><p className="text-xs text-muted">USDG spent</p><p className="font-display text-xl font-bold tabular">{fmt(spent, STABLE_DECIMALS)}</p></div>
        <div><p className="text-xs text-muted">USDG waiting</p><p className="font-display text-xl font-bold tabular">{fmt(pending, STABLE_DECIMALS)}</p></div>
      </div>
      <a href={explorerAddressUrl(address)} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs text-primary underline">
        Check it on Ink Explorer
      </a>
    </div>
  );
}
