import { ArrowDownRight, ArrowUpRight, Check, RotateCcw } from "lucide-react";
import type { GainOrderStatus, Stock } from "@/lib/types";
import { cn, formatPercent } from "@/lib/utils";

export function StockAvatar({ stock, size = 40 }: { stock: Pick<Stock, "symbol" | "image">; size?: number }) {
  if (stock.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={stock.image} alt="" width={size} height={size} className="rounded-xl" />;
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-border bg-bg font-display font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.28 }}
      aria-hidden
    >
      {stock.symbol.slice(0, 4)}
    </span>
  );
}

export function Change({ value, className }: { value: number; className?: string }) {
  const up = value >= 0;
  const I = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-sm font-semibold tabular", up ? "text-primary" : "text-down", className)}>
      <I className="h-3.5 w-3.5" />
      {formatPercent(value)}
    </span>
  );
}

const STATUS: Record<GainOrderStatus, { label: string; cls: string }> = {
  watching: { label: "Watching", cls: "text-fg bg-surface-2" },
  target_near: { label: "Target near", cls: "text-primary bg-primary/10" },
  triggered: { label: "Gain triggered", cls: "text-primary-fg bg-primary" },
  cancelled: { label: "Cancelled", cls: "text-muted bg-surface-2" },
};

export function StatusBadge({ status }: { status: GainOrderStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", s.cls)}>
      {status === "watching" && <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-fg" />}
      {status === "target_near" && <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />}
      {status === "triggered" && <Check className="h-3 w-3" />}
      {status === "cancelled" && <RotateCcw className="h-3 w-3" />}
      {s.label}
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${Math.max(2, value * 100)}%` }} />
    </div>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs font-medium text-muted", className)}>
      Simulated
    </span>
  );
}
