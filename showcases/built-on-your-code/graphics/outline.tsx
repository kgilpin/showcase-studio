/* Point 1, how: before anything is built, the jump gates video is an
 * outline. On top is what was learned from the code. One fact is wrong,
 * and the user fixes it when the caption with id "fix" starts. The
 * scenes under it are dashed boxes: nothing is drawn yet. Drawn square
 * (1000x1000). CSS animation only; the resting state has the fix made. */

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

/* One scene of the jump gates video, as a small picture: its title card,
 * the jump itself (two stars and the gate between them), or its end card. */
function Thumb({
  x,
  y,
  w,
  kind,
  fuel,
  fuelCls,
  dashed,
  dim,
}: {
  x: number;
  y: number;
  w: number;
  kind: "title" | "jump" | "end" | "empty";
  fuel?: boolean;
  fuelCls?: string;
  dashed?: boolean;
  dim?: boolean;
}) {
  const h = w * 0.62;
  return (
    <g transform={`translate(${x} ${y})`} opacity={dim ? 0.5 : 1}>
      <rect
        width={w}
        height={h}
        rx={w * 0.07}
        fill="#0b1020"
        stroke="var(--border)"
        strokeWidth={2}
        strokeDasharray={dashed ? "10 8" : undefined}
      />
      {kind === "title" && (
        <g>
          <rect x={w * 0.25} y={h * 0.36} width={w * 0.5} height={h * 0.12} rx={h * 0.06} fill="#e8e8ea" />
          <rect x={w * 0.33} y={h * 0.58} width={w * 0.34} height={h * 0.07} rx={h * 0.035} fill="#8b8d98" />
        </g>
      )}
      {kind === "end" && (
        <g>
          <rect x={w * 0.3} y={h * 0.3} width={w * 0.4} height={h * 0.1} rx={h * 0.05} fill="#e8e8ea" />
          <rect x={w * 0.34} y={h * 0.54} width={w * 0.32} height={h * 0.18} rx={h * 0.09} fill="var(--primary)" />
        </g>
      )}
      {kind === "jump" && (
        <g>
          <path
            d={`M${w * 0.24} ${h * 0.64} Q ${w * 0.5} ${h * 0.02} ${w * 0.76} ${h * 0.4}`}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={Math.max(3, w * 0.018)}
            strokeDasharray={`${w * 0.045} ${w * 0.035}`}
            strokeLinecap="round"
          />
          <circle cx={w * 0.24} cy={h * 0.64} r={h * 0.1} fill="#ffe9a8" />
          <circle cx={w * 0.76} cy={h * 0.4} r={h * 0.1} fill="#9ad0ff" />
        </g>
      )}
      {fuel && w >= 200 && (
        <g className={fuelCls}>
          <rect x={w * 0.52} y={h * 0.68} width={w * 0.42} height={h * 0.22} rx={h * 0.11} fill="#f5b942" />
          <text
            x={w * 0.73}
            y={h * 0.79}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#14151a"
            fontSize={h * 0.15}
            fontWeight={800}
          >
            −1 fuel
          </text>
        </g>
      )}
      {fuel && w < 200 && <circle className={fuelCls} cx={w * 0.8} cy={h * 0.78} r={h * 0.11} fill="#f5b942" />}
    </g>
  );
}

function Pill({ x, y, w, text, cls }: { x: number; y: number; w: number; text: string; cls?: string }) {
  return (
    <g className={cls}>
      <rect x={x} y={y} width={w} height={48} rx={24} fill="var(--primary)" />
      <text
        x={x + w / 2}
        y={y + 24}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--primary-foreground)"
        fontSize={27}
        fontWeight={800}
      >
        {text}
      </text>
    </g>
  );
}

export default function Outline() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes boc-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes boc-dim {
          from { fill: var(--foreground); }
          to { fill: var(--support); }
        }
        .boc-old { animation: boc-dim 0.3s ease-out both; animation-delay: var(--caption-fix-start); }
        .boc-strike { animation: boc-in 0.3s ease-out both; animation-delay: var(--caption-fix-start); }
        .boc-fix { animation: boc-in 0.45s ease-out both; animation-delay: calc(var(--caption-fix-start) + 0.3s); }
      `}</style>
      <svg
        viewBox="0 0 1000 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <rect x={70} y={60} width={860} height={290} rx={28} fill="var(--muted)" stroke="var(--border)" strokeWidth={2} />
        <text x={110} y={122} fill="var(--support)" fontSize={30}>
          what it learned from your code
        </text>

        <circle cx={128} cy={196} r={16} fill="#34d399" fillOpacity={0.18} stroke="#34d399" strokeWidth={3} />
        <path d="M120 197 l 6 6 l 11 -13" fill="none" stroke="#34d399" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <g fontSize={32} style={{ fontFamily: MONO }}>
          <text x={166} y={207} fill="var(--foreground)">
            Jump gates link two star systems.
          </text>
          <text x={166} y={287} fill="var(--foreground)">
            A jump takes
          </text>
          <text className="boc-old" x={416} y={287} fill="var(--support)">
            one turn
          </text>
          <text className="boc-fix" x={589} y={287} fill="var(--foreground)">
            no time.
          </text>
        </g>
        <circle cx={128} cy={276} r={16} fill="#f5b942" fillOpacity={0.18} stroke="#f5b942" strokeWidth={3} />
        <rect className="boc-strike" x={410} y={274} width={166} height={4} rx={2} fill="var(--support)" />
        <Pill cls="boc-fix" x={766} y={252} w={144} text="your fix" />

        <text x={70} y={428} fill="var(--support)" fontSize={30}>
          outline · nothing built yet
        </text>
        {["Jump gates", "Making a jump", "Where gates are built"].map((title, i) => (
          <g key={title}>
            <Thumb x={70} y={456 + i * 106} w={140} kind="empty" dashed />
            <text x={140} y={456 + i * 106 + 43} textAnchor="middle" dominantBaseline="central" fill="var(--support)" fontSize={34} fontWeight={700}>
              {i + 1}
            </text>
            <text x={244} y={456 + i * 106 + 43} dominantBaseline="central" fill="var(--foreground)" fontSize={38} fontWeight={600}>
              {title}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
