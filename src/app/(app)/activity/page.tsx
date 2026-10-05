"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useGainStore } from "@/store/gain-store";
import type { ActivityKind } from "@/lib/types";
import { PageHeader } from "@/components/layout/page";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/feedback/states";
import { cn, formatDateTime } from "@/lib/utils";

const GROUPS: Record<string, ActivityKind[] | null> = {
  all: null,
  gains: ["gain_triggered", "target_near"],
  orders: ["order_created", "order_updated", "order_cancelled", "position_opened"],
};

export default function ActivityPage() {
  const { activity } = useGainStore();
  const [group, setGroup] = useState<"all" | "gains" | "orders">("all");
  const list = useMemo(() => (GROUPS[group] ? activity.filter((a) => GROUPS[group]!.includes(a.kind)) : activity), [activity, group]);

  const byDay = useMemo(() => {
    const m = new Map<string, typeof list>();
    list.forEach((a) => {
      const k = new Date(a.createdAt).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
      m.set(k, [...(m.get(k) ?? []), a]);
    });
    return [...m.entries()];
  }, [list]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Activity" subtitle="Everything that happened to your orders." />
      <Segmented className="mb-4" value={group} onChange={setGroup} options={[{ value: "all", label: "All" }, { value: "gains", label: "Gains" }, { value: "orders", label: "Orders" }]} />
      {byDay.length === 0 ? <Card><EmptyState title="No activity yet" body="Set your first gain and it'll show up here." action={{ label: "Set a gain", href: "/gain-orders/new" }} /></Card> : (
        <div className="space-y-6">
          {byDay.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 font-sans text-sm font-semibold text-muted">{day}</h2>
              <Card>
                <ul className="divide-y divide-border/60">
                  {items.map((a) => (
                    <li key={a.id}>
                      <Link href={a.orderId ? `/gain-orders/${a.orderId}` : "#"} className="flex gap-3 px-5 py-3.5 hover:bg-surface-2/50">
                        <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", a.kind === "gain_triggered" ? "bg-primary" : a.kind === "target_near" ? "bg-primary/50" : "bg-muted/50")} />
                        <span className="flex-1 text-sm">{a.message}</span>
                        <span className="whitespace-nowrap text-xs text-muted">{formatDateTime(a.createdAt).split(", ").pop()}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
