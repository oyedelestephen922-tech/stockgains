// Pure calculation helpers — shared by the gain setter, review step and services.
import { round2 } from "./utils";

export const GAIN_PRESETS = [5, 10, 15, 20, 25] as const;

export const targetFromPercent = (entry: number, pct: number) => round2(entry * (1 + pct / 100));
export const percentFromTarget = (entry: number, target: number) =>
  entry > 0 ? ((target - entry) / entry) * 100 : 0;

export const potentialGain = (shares: number, entry: number, target: number) =>
  round2(shares * (target - entry));
export const estimatedProceeds = (shares: number, target: number) => round2(shares * target);

/** % the current price still needs to climb to reach target (0 when reached) */
export const distanceToTarget = (current: number, target: number) =>
  current > 0 ? Math.max(0, ((target - current) / current) * 100) : 0;

/** 0..1 progress from entry toward target */
export const progressToTarget = (entry: number, current: number, target: number) => {
  if (target <= entry) return 1;
  return Math.min(1, Math.max(0, (current - entry) / (target - entry)));
};

export function sharesFromAmount(
  mode: "shares" | "dollars" | "percent",
  value: number,
  price: number,
  heldShares: number
) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (mode === "shares") return value;
  if (mode === "dollars") return price > 0 ? value / price : 0;
  return (heldShares * Math.min(value, 100)) / 100;
}
