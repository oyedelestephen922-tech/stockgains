"use client";
// Live status of an order from the Stock Gains order book contract.
import { useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { ORDER_BOOK, ORDER_STATUS, USDG_DECIMALS } from "@/lib/contracts/orderbook";
import { activeChain } from "@/lib/chains";

type OnChainOrder = { status: number; amountOut: bigint; minAmountOut: bigint };

export function OnChainStatus({ id, contract }: { id: number; contract?: string | null }) {
  const inBook = Boolean(contract && ORDER_BOOK.address && contract.toLowerCase() === ORDER_BOOK.address.toLowerCase());
  const { data, isLoading } = useReadContract({
    address: ORDER_BOOK.address ?? undefined,
    abi: ORDER_BOOK.abi,
    functionName: "getOrder",
    args: [BigInt(id)],
    chainId: activeChain.id,
    query: { enabled: inBook, refetchInterval: 30_000 },
  });

  if (!contract) return <>Order #{id} in the previous vault</>;
  if (!inBook) return <>Order #{id}</>;
  if (isLoading || !data) return <>On-chain order #{id}</>;

  const o = data as unknown as OnChainOrder;
  const status = ORDER_STATUS[o.status] ?? "none";
  const usdg = (v: bigint) => Number(formatUnits(v, USDG_DECIMALS)).toLocaleString(undefined, { maximumFractionDigits: 2 });
  return (
    <>
      On-chain order #{id}:{" "}
      <span className="font-semibold text-fg">
        {status === "active" && `active, sells for at least ${usdg(o.minAmountOut)} USDG`}
        {status === "executed" && `sold, ${usdg(o.amountOut)} USDG sent to your wallet`}
        {status === "cancelled" && "cancelled, shares returned"}
        {status === "none" && "not found"}
      </span>
    </>
  );
}
