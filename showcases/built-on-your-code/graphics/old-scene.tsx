/* Opening, the problem: the video's making-a-jump scene, large, still
 * showing a jump with no fuel cost, marked out of date. The same scene
 * point 2 (keeps-up) later shows updated. Drawn wide (1500x1000); the
 * bottom fifth is left for the caption. The tag fades in after a second.
 * CSS animation only. */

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

const W = 900;
const X = 300;
const Y = 70;

export default function OldScene() {
  const h = W * 0.62;
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes os-in { from { opacity: 0; } to { opacity: 1; } }
        .os-tag { animation: os-in 0.45s ease-out 0.8s both; }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Thumb x={X} y={Y} w={W} kind="jump" />
        <g className="os-tag">
          <rect
            x={X - 10}
            y={Y - 10}
            width={W + 20}
            height={h + 20}
            rx={W * 0.075}
            fill="none"
            stroke="#f5b942"
            strokeWidth={8}
          />
          <rect x={X + W / 2 - 170} y={Y + h - 40} width={340} height={80} rx={40} fill="#f5b942" />
          <text
            x={X + W / 2}
            y={Y + h}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#14151a"
            fontSize={40}
            fontWeight={800}
          >
            no fuel cost
          </text>
        </g>
      </svg>
    </div>
  );
}
