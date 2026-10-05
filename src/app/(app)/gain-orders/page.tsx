"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { isOpen } from "@/services";
import { PageHeader, ListSkeleton } from "@/components/layout/page";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { buttonVariants } from "@/components/ui/button";
import { OrdersTable } from "@/components/gain/orders-table";
import { EmptyState } from "@/components/feedback/states";

type Filter = "active" | "triggered" | "cancelled" | "all";

export default function GainOrdersPage() {
  const { orders, ready } = useGainStore();
  const [filter, setFilter] = useState<Filter>("active");
  const counts = {
    active: orders.filter(isOpen).length,
    triggered: orders.filter((o) => o.status === "triggered").length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    all: orders.length,
  };
  const list = useMemo(() => {
    const l = filter === "all" ? orders : filter === "active" ? orders.filter(isOpen) : orders.filter((o) => o.status === filter);
    return [...l].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [orders, filter]);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Gain Orders"
        subtitle="Each order stays active until its target triggers or you cancel it."
        action={<Link href="/gain-orders/new" className={buttonVariants()}><Plus className="h-4 w-4" />Set a gain</Link>}
      />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "active", label: `Active ${counts.active}` },
          { value: "triggered", label: `Triggered ${counts.triggered}` },
          { value: "cancelled", label: `Cancelled ${counts.cancelled}` },
          { value: "all", label: "All" },
        ]}
      />
      <Card>
        {!ready ? <ListSkeleton /> : list.length === 0 ? (
          <EmptyState
            title={filter === "active" ? "No active gain orders" : "Nothing here yet"}
            body={filter === "active" ? "Choose a stock, set your target, and let it trigger." : "Orders will appear here as they change status."}
            action={{ label: "Set a gain", href: "/gain-orders/new" }}
          />
        ) : <OrdersTable orders={list} />}
      </Card>
    </div>
  );
}
