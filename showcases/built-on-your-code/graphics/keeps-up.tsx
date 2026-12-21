/* Point 2, keeps up with your app: your request to your AI agent (jump
 * gates cost fuel now), above the jump gates video's three scenes. The
 * middle scene, making a jump, is updated: it shows a fuel cost and is
 * marked updated. When the caption with id "redone" starts, its caption,
 * picture and voice are ticked as made again, and the title and end
 * scenes dim and are marked untouched. Drawn wide (1500x1000) for the
 * 4:3 video; the bottom fifth is left for the caption. CSS animation
 * only; the request and the three scenes are there from the start, and
 * the resting state is the whole picture. */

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

function Tick({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={20}
        fill="#34d399"
        fillOpacity={0.18}
        stroke="#34d399"
        strokeWidth={4}
      />
      <path
        d={`M${x - 10} ${y + 1} l 8 8 l 13 -16`}
        fill="none"
        stroke="#34d399"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x={x + 36} y={y + 12} fill="var(--foreground)" fontSize={34} fontWeight={600}>
        {label}
      </text>
    </g>
  );
}

const W = 400;
const XS = [70, 550, 1030];
const Y = 330;

export default function KeepsUp() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes ku-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes ku-dim { from { opacity: 1; } to { opacity: 0.4; } }
        .ku-updated { animation: ku-in 0.45s ease-out 1.6s both; }
        .ku-redone { animation: ku-in 0.45s ease-out both; animation-delay: var(--caption-redone-start); }
        .ku-redone-2 { animation: ku-in 0.45s ease-out both; animation-delay: calc(var(--caption-redone-start) + 0.4s); }
        .ku-redone-3 { animation: ku-in 0.45s ease-out both; animation-delay: calc(var(--caption-redone-start) + 0.8s); }
        .ku-dim { animation: ku-dim 0.5s ease-out both; animation-delay: calc(var(--caption-redone-start) + 1.6s); }
        .ku-untouched { animation: ku-in 0.45s ease-out both; animation-delay: calc(var(--caption-redone-start) + 1.6s); }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        {/* the request */}
        <text x={80} y={70} fill="var(--support)" fontSize={30}>
          you
        </text>
        <rect x={70} y={90} width={1000} height={120} rx={40} fill="var(--primary)" />
        <text x={110} y={164} fill="var(--primary-foreground)" fontSize={42} fontWeight={600}>
          Jump gates cost fuel now. Update the video.
        </text>

        <text x={70} y={300} fill="var(--support)" fontSize={30}>
          the jump gates video
        </text>

        {/* the title and end scenes: left as they were */}
        <g className="ku-dim">
          <Thumb x={XS[0]} y={Y} w={W} kind="title" />
          <Thumb x={XS[2]} y={Y} w={W} kind="end" />
        </g>
        <g className="ku-untouched" fill="var(--support)" fontSize={34} textAnchor="middle">
          <text x={XS[0] + W / 2} y={Y + W * 0.62 + 60}>
            untouched
          </text>
          <text x={XS[2] + W / 2} y={Y + W * 0.62 + 60}>
            untouched
          </text>
        </g>

        {/* making a jump: updated */}
        <Thumb x={XS[1]} y={Y} w={W} kind="jump" fuel />
        <g className="ku-updated">
          <rect
            x={XS[1] - 8}
            y={Y - 8}
            width={W + 16}
            height={W * 0.62 + 16}
            rx={W * 0.08}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={6}
          />
          <rect
            x={XS[1] + W / 2 - 80}
            y={Y - 30}
            width={160}
            height={46}
            rx={23}
            fill="var(--primary)"
          />
          <text
            x={XS[1] + W / 2}
            y={Y - 7}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--primary-foreground)"
            fontSize={26}
            fontWeight={800}
          >
            updated
          </text>
        </g>
        <g className="ku-redone">
          <Tick x={XS[1] + 40} y={Y + W * 0.62 + 50} label="caption" />
        </g>
        <g className="ku-redone-2">
          <Tick x={XS[1] + 40} y={Y + W * 0.62 + 110} label="picture" />
        </g>
        <g className="ku-redone-3">
          <Tick x={XS[1] + 40} y={Y + W * 0.62 + 170} label="voice" />
        </g>
      </svg>
    </div>
  );
}
