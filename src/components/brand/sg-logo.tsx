"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { SGMark, type SGTone } from "./sg-mark";

/**
 * Signature animated SG logo. Each completed rotation flips the tile:
 * 1st → red, 2nd → black, 3rd → red … (starts black so the first turn lands on red).
 */
export function SGLogo({
  size = 36,
  duration = 4.5,
  animated = true,
  className,
  glow = false,
}: {
  size?: number;
  duration?: number;
  animated?: boolean;
  className?: string;
  glow?: boolean;
}) {
  const [turns, setTurns] = useState(0);
  const tone: SGTone = !animated ? "red" : turns % 2 === 1 ? "red" : "black";

  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      style={{ perspective: size * 6, width: size, height: size }}
    >
      {glow && (
        <span
          aria-hidden
          className="absolute inset-[-30%] rounded-full blur-2xl transition-opacity duration-700"
          style={{ background: "radial-gradient(circle, rgb(var(--primary) / var(--glow-strength)), transparent 65%)", opacity: tone === "red" ? 1 : 0.35 }}
        />
      )}
      <span
        className={cn("relative block", animated && "sg-spin")}
        style={{ ["--sg-duration" as string]: `${duration}s` }}
        onAnimationIteration={() => setTurns((t) => t + 1)}
      >
        <SGMark tone={tone} size={size} />
      </span>
    </span>
  );
}

export function SGWordmark({ size = 32, animated = true }: { size?: number; animated?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SGLogo size={size} animated={animated} />
      <span className="font-display text-[15px] font-semibold tracking-tight">Stock Gains</span>
    </span>
  );
}
