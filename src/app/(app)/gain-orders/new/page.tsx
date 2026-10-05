"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useGainStore } from "@/store/gain-store";
import { GainOrderFlow } from "@/components/gain/gain-order-flow";
import { FullScreenLoader } from "@/components/feedback/states";

function Flow() {
  const params = useSearchParams();
  const { ready, stocks } = useGainStore();
  if (!ready && stocks.length === 0) return <FullScreenLoader label="Loading stocks" />;
  return <GainOrderFlow initialSymbol={params.get("symbol") ?? undefined} />;
}

export default function NewGainOrderPage() {
  return (
    <div className="py-2">
      <Suspense fallback={<FullScreenLoader />}><Flow /></Suspense>
    </div>
  );
}
