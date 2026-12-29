// The SG (StockGains) mark: a white S and G side by side on a rounded tile.
// Same drawing as the X profile picture and the favicon.
export type SGTone = "red" | "black";

export const EG_E = "M37 30 H27 A10 10 0 0 0 27 50 A10 10 0 0 1 27 70 H17";
export const EG_G = "M83.2 36.4 A20 20 0 1 0 88 50 H72";

export function SGMark({ tone = "red", size = 40, className, title = "StockGains" }: { tone?: SGTone; size?: number; className?: string; title?: string }) {
  const tile = tone === "red" ? "rgb(var(--primary))" : "rgb(var(--ink))";
  const edge = tone === "red" ? "transparent" : "rgb(var(--ink-edge) / 0.4)";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title} className={className}>
      <rect className="sg-tile" x="1.5" y="1.5" width="97" height="97" rx="26" style={{ fill: tile, stroke: edge }} strokeWidth="2.5" />
      <g fill="none" stroke="#fff" strokeWidth="10" strokeLinejoin="round" strokeLinecap="square">
        <path d={EG_E} />
        <path d={EG_G} />
      </g>
    </svg>
  );
}
