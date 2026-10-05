"use client";
// Hero background: market lines that draw upward once, then drift slowly.
const LINES = [
  "M-20 520 C 120 500, 180 470, 260 440 S 420 400, 520 330 S 700 260, 820 200 S 1040 120, 1240 60",
  "M-20 580 C 140 560, 240 540, 340 500 S 520 470, 620 410 S 820 330, 960 290 S 1120 230, 1240 170",
  "M-20 460 C 100 450, 200 420, 300 380 S 460 330, 560 300 S 760 210, 880 170 S 1080 100, 1240 20",
];

export function RisingLines() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="rl-fade" x1="0" x2="1">
          <stop offset="0" stopColor="rgb(var(--primary))" stopOpacity="0" />
          <stop offset="0.5" stopColor="rgb(var(--primary))" stopOpacity="0.55" />
          <stop offset="1" stopColor="rgb(var(--primary))" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {LINES.map((d, i) => (
        <g key={i} style={{ animation: `rise-drift ${9 + i * 2}s ease-in-out ${i}s infinite alternate` }}>
          <path
            d={d}
            fill="none"
            stroke={i === 0 ? "url(#rl-fade)" : "rgb(var(--fg) / 0.08)"}
            strokeWidth={i === 0 ? 2 : 1.25}
            style={{ ["--len" as string]: "1600", strokeDasharray: 1600, animation: `rise-draw 2.4s cubic-bezier(.22,1,.36,1) ${0.2 + i * 0.25}s both` }}
          />
        </g>
      ))}
    </svg>
  );
}
