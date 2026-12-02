/* Point 2, how: the one scene of the jump gates video that changed,
 * close up, with the three parts of it that were made again: its
 * caption (1.2 s), its picture (2.4 s) and its voice line (3.4 s). The
 * other two scenes sit dimmed under it, and get an "untouched" mark when
 * the caption with id "rest" starts. Drawn square (1000x1000). CSS
 * animation only; the resting state is everything marked. */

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

function Part({ y, name, what, cls }: { y: number; name: string; what: string; cls: string }) {
  return (
    <g className={cls}>
      <rect x={510} y={y} width={420} height={104} rx={20} fill="var(--muted)" stroke="var(--border)" strokeWidth={2} />
      <circle cx={562} cy={y + 52} r={24} fill="#34d399" fillOpacity={0.18} stroke="#34d399" strokeWidth={3} />
      <path
        d={`M550 ${y + 53} l 9 9 l 16 -19`}
        fill="none"
        stroke="#34d399"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x={606} y={y + 46} fill="var(--foreground)" fontSize={36} fontWeight={700}>
        {name}
      </text>
      <text x={606} y={y + 84} fill="var(--support)" fontSize={28}>
        {what}
      </text>
    </g>
  );
}

export default function OnlyChanged() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes boc-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .boc-p1, .boc-p2, .boc-p3, .boc-rest { animation: boc-in 0.45s ease-out both; }
        .boc-p1 { animation-delay: 1.2s; }
        .boc-p2 { animation-delay: 2.4s; }
        .boc-p3 { animation-delay: 3.4s; }
        .boc-rest { animation-delay: var(--caption-rest-start); }
      `}</style>
      <svg
        viewBox="0 0 1000 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Thumb x={70} y={96} w={400} kind="jump" fuel />
        <rect x={70} y={96} width={400} height={248} rx={28} fill="none" stroke="var(--primary)" strokeWidth={7} />
        <text x={270} y={400} textAnchor="middle" fill="var(--foreground)" fontSize={34} fontWeight={600}>
          making a jump
        </text>

        <Part y={70} name="caption" what="“…cost fuel.”" cls="boc-p1" />
        <Part y={192} name="picture" what="shows the cost" cls="boc-p2" />
        <Part y={314} name="voice" what="this line only" cls="boc-p3" />

        <line x1={70} y1={490} x2={930} y2={490} stroke="var(--border)" strokeWidth={2} />
        <Thumb x={70} y={540} w={230} kind="title" dim />
        <Thumb x={330} y={540} w={230} kind="end" dim />
        <g fill="var(--support)" fontSize={30} textAnchor="middle">
          <text x={185} y={728}>
            title
          </text>
          <text x={445} y={728}>
            end
          </text>
        </g>
        <Pill cls="boc-rest" x={620} y={588} w={220} text="untouched" />
      </svg>
    </div>
  );
}
