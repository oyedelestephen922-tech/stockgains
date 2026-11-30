// The EG (ElyGains) mark: an E and a G drawn on one grid. The G's opening
// faces the E's arms, and the G is cut out where it passes in front.
import { useId } from "react";

export type SGTone = "red" | "black";

export function SGMark({ tone = "red", size = 40, className, title = "ElyGains" }: { tone?: SGTone; size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const tile = tone === "red" ? "rgb(var(--primary))" : "rgb(var(--ink))";
  const edge = tone === "red" ? "transparent" : "rgb(var(--ink-edge) / 0.4)";
  const glyph = "#fff";
  const S = "M47 28 H22 V68 H47 M22 48 H41";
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
        {/* E */}
        <path d={S} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        {/* G, cut out where it crosses the E */}
        <path className="sg-tile" d={G} style={{ stroke: tile }} strokeWidth="18" />
        <path d={G} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        {/* E again on top, only in the upper half → the interlock */}
        <g clipPath={`url(#top-${id})`}>
          <path className="sg-tile" d={S} style={{ stroke: tile }} strokeWidth="18" />
          <path d={S} stroke={glyph} strokeWidth="10" strokeLinecap="square" />
        </g>
      </g>
    </svg>
  );
}
