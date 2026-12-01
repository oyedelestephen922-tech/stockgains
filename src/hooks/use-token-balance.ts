"use client";
// The connected wallet's real balance of a stock token on Elysium.
import { useAccount, useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import { ERC20_ABI, chainTokenFor } from "@/lib/contracts/orderbook";
import { activeChain } from "@/lib/chains";

export function useTokenBalance(symbol?: string) {
  const { address } = useAccount();
  const token = symbol ? chainTokenFor(symbol) : null;
  const base = { address: token?.address, abi: ERC20_ABI, chainId: activeChain.id } as const;
  const { data, isLoading } = useReadContracts({
    contracts: [
      { ...base, functionName: "balanceOf", args: address ? [address] : undefined },
      { ...base, functionName: "decimals" },
    ],
    query: { enabled: Boolean(token && address), refetchInterval: 20_000 },
  });
  const raw = data?.[0]?.result as bigint | undefined;
  const decimals = Number((data?.[1]?.result as number | undefined) ?? token?.decimals ?? 18);
  return {
    token,
    connected: Boolean(address),
    loading: isLoading,
    /** Whole-token balance (shares), or null if unknown */
    shares: raw === undefined ? null : Number(formatUnits(raw, decimals)),
  };
}
