/* Opening, the answer: your repository's folders, with the jump gates
 * video in a folder beside src/ and README.md. The showcases folder is
 * ringed a second in. Drawn wide (1500x1000); the bottom fifth is left
 * for the caption. CSS animation only. */

const ROWS: { depth: number; name: string; video?: boolean }[] = [
  { depth: 0, name: "your-app/" },
  { depth: 1, name: "src/" },
  { depth: 1, name: "README.md" },
  { depth: 1, name: "showcases/", video: true },
  { depth: 2, name: "jump-gates/", video: true },
  { depth: 3, name: "showcase.yaml", video: true },
  { depth: 3, name: "graphics/", video: true },
];

export default function InYourRepo() {
  const top = 90;
  const step = 92;
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes ir-in { from { opacity: 0; } to { opacity: 1; } }
        .ir-ring { animation: ir-in 0.45s ease-out 1s both; }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <rect
          x={300}
          y={40}
          width={900}
          height={top + step * ROWS.length - 10}
          rx={28}
          fill="#0b1020"
          stroke="var(--border)"
          strokeWidth={2}
        />
        {ROWS.map((r, i) => (
          <text
            key={r.name}
            x={360 + r.depth * 70}
            y={top + 40 + i * step}
            fill={r.video ? "var(--foreground)" : "#8b8d98"}
            fontSize={44}
            fontWeight={r.depth === 0 ? 800 : 500}
            style={{ fontFamily: "var(--font-mono, monospace)" }}
          >
            {r.name}
          </text>
        ))}
        <g className="ir-ring">
          <rect
            x={410}
            y={top + 3 * step - 22}
            width={760}
            height={step * 4 - 10}
            rx={22}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={6}
          />
          <rect
            x={890}
            y={top + 3 * step - 2}
            width={250}
            height={60}
            rx={30}
            fill="var(--primary)"
          />
          <text
            x={1015}
            y={top + 3 * step + 28}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--primary-foreground)"
            fontSize={32}
            fontWeight={800}
          >
            your video
          </text>
        </g>
      </svg>
    </div>
  );
}
