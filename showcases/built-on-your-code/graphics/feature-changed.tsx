/* Opening, the situation: the jump gates video's three scenes, made
 * earlier, beside the change to the feature in the code (a jump now
 * costs fuel). Drawn wide (1500x1000) for the 4:3 video; the bottom fifth
 * is left for the caption. The video is there from the start; the code
 * change slides in a second later. CSS animation only. */

type Kind = "title" | "jump" | "end";

function Thumb({
  x,
  y,
  w,
  kind,
  fuel,
}: {
  x: number;
  y: number;
  w: number;
  kind: Kind;
  fuel?: boolean;
}) {
  const h = w * 0.62;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width={w}
        height={h}
        rx={w * 0.07}
        fill="#0b1020"
        stroke="var(--border)"
        strokeWidth={2}
      />
      {kind === "title" && (
        <g>
          <rect
            x={w * 0.25}
            y={h * 0.36}
            width={w * 0.5}
            height={h * 0.12}
            rx={h * 0.06}
            fill="#e8e8ea"
          />
          <rect
            x={w * 0.33}
            y={h * 0.58}
            width={w * 0.34}
            height={h * 0.07}
            rx={h * 0.035}
            fill="#8b8d98"
          />
        </g>
      )}
      {kind === "end" && (
        <g>
          <rect
            x={w * 0.3}
            y={h * 0.3}
            width={w * 0.4}
            height={h * 0.1}
            rx={h * 0.05}
            fill="#e8e8ea"
          />
          <rect
            x={w * 0.34}
            y={h * 0.54}
            width={w * 0.32}
            height={h * 0.18}
            rx={h * 0.09}
            fill="var(--primary)"
          />
        </g>
      )}
      {kind === "jump" && (
        <g>
          <path
            d={`M${w * 0.24} ${h * 0.64} Q ${w * 0.5} ${h * 0.02} ${w * 0.76} ${h * 0.4}`}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={w * 0.018}
            strokeDasharray={`${w * 0.045} ${w * 0.035}`}
            strokeLinecap="round"
          />
          <circle cx={w * 0.24} cy={h * 0.64} r={h * 0.1} fill="#ffe9a8" />
          <circle cx={w * 0.76} cy={h * 0.4} r={h * 0.1} fill="#9ad0ff" />
        </g>
      )}
      {fuel && (
        <g>
          <rect
            x={w * 0.52}
            y={h * 0.68}
            width={w * 0.42}
            height={h * 0.22}
            rx={h * 0.11}
            fill="#f5b942"
          />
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
    </g>
  );
}

const W = 380;

export default function FeatureChanged() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes fc-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        .fc-change { animation: fc-in 0.5s ease-out 1s both; }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform="translate(105 0)">
          <text x={70} y={90} fill="var(--support)" fontSize={30}>
            the jump gates video, made last month
          </text>
          <Thumb x={70} y={120} w={W} kind="title" />
          <Thumb x={70 + W + 40} y={120} w={W} kind="jump" />
          <Thumb x={70 + 2 * (W + 40)} y={120} w={W} kind="end" />

          <g className="fc-change">
            <text x={70} y={480} fill="var(--support)" fontSize={30}>
              then, in your code
            </text>
            <rect
              x={70}
              y={505}
              width={1220}
              height={250}
              rx={24}
              fill="#0b1020"
              stroke="var(--border)"
              strokeWidth={2}
            />
            <text
              x={110}
              y={565}
              fill="#8b8d98"
              fontSize={30}
              style={{ fontFamily: "var(--font-mono, monospace)" }}
            >
              src/gates.ts
            </text>
            <rect x={90} y={595} width={1180} height={60} fill="#f87171" fillOpacity={0.12} />
            <text
              x={110}
              y={637}
              fill="#f87171"
              fontSize={36}
              style={{ fontFamily: "var(--font-mono, monospace)" }}
            >
              - jump(ship, gate)
            </text>
            <rect x={90} y={665} width={1180} height={60} fill="#34d399" fillOpacity={0.14} />
            <text
              x={110}
              y={707}
              fill="#34d399"
              fontSize={36}
              style={{ fontFamily: "var(--font-mono, monospace)" }}
            >
              + jump(ship, gate) // costs 1 fuel
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
}
