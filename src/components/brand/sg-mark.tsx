// The SG mark: an S and a G drawn on one grid, interlocked — the G passes
// over the S at the bottom and under it at the top.
import { useId } from "react";

export type SGTone = "red" | "black";

export function SGMark({ tone = "red", size = 40, className, title = "Stock Gains" }: { tone?: SGTone; size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const tile = tone === "red" ? "rgb(var(--primary))" : "rgb(var(--ink))";
  const edge = tone === "red" ? "transparent" : "rgb(var(--ink-edge) / 0.4)";
  const glyph = "#fff";
  const S = "M48 28 H31 A10 10 0 0 0 31 48 H38 A10 10 0 0 1 38 68 H19";
  const G = "M76.1 33.9 A20 20 0 1 0 82 48 H66";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title} className={className}>
      <defs>
        <clipPath id={`top-${id}`}>
          <rect x="0" y="0" width="100" height="47" />
        </clipPath>
      </defs>
      <rect className="sg-tile" x="1.5" y="1.5" width="97" height="97" rx="26" style={{ fill: tile, stroke: edge }} strokeWidth="2.5" />
      <g fill="none" strokeLinejoin="round">
        {/* S */}
        <path d={S} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        {/* G, cut out of the S where it crosses over */}
        <path className="sg-tile" d={G} style={{ stroke: tile }} strokeWidth="18" />
        <path d={G} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        {/* S again on top, only in the upper half → the interlock */}
        <g clipPath={`url(#top-${id})`}>
          <path className="sg-tile" d={S} style={{ stroke: tile }} strokeWidth="18" />
          <path d={S} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        </g>
      </g>
    </svg>
  );
}
