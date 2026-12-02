/* Point 1: the code and the docs on the left are read, and the script
 * of the jump gates video is written from them. Drawn square
 * (1000x1000). The two "reads" arrows come in at 0.9 s and 1.3 s; the
 * script appears when the caption with id "writes" starts. CSS animation
 * only; the resting state is the whole picture. */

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
      {fuel && w < 200 && (
        <circle className={fuelCls} cx={w * 0.8} cy={h * 0.78} r={h * 0.11} fill="#f5b942" />
      )}
    </g>
  );
}

function Pill({
  x,
  y,
  w,
  h = 48,
  text,
  cls,
}: {
  x: number;
  y: number;
  w: number;
  h?: number;
  text: string;
  cls?: string;
}) {
  return (
    <g className={cls}>
      <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="var(--primary)" />
      <text
        x={x + w / 2}
        y={y + h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--primary-foreground)"
        fontSize={h * 0.56}
        fontWeight={800}
      >
        {text}
      </text>
    </g>
  );
}

function FileCard({
  y,
  name,
  bars,
}: {
  y: number;
  name: string;
  bars: [number, number, string][];
}) {
  return (
    <g>
      <rect
        x={70}
        y={y}
        width={360}
        height={250}
        rx={24}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={2}
      />
      <text
        x={104}
        y={y + 62}
        fill="var(--foreground)"
        fontSize={38}
        fontWeight={700}
        style={{ fontFamily: MONO }}
      >
        {name}
      </text>
      {bars.map(([dx, w, fill], i) => (
        <rect key={i} x={104 + dx} y={y + 100 + i * 34} width={w} height={14} rx={7} fill={fill} />
      ))}
    </g>
  );
}

function Arrow({ d, cls }: { d: string; cls: string }) {
  return (
    <path
      className={cls}
      d={d}
      fill="none"
      stroke="var(--primary)"
      strokeWidth={6}
      strokeLinecap="round"
      markerEnd="url(#boc-rc-head)"
    />
  );
}

export default function ReadsCode() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes boc-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .boc-r1, .boc-r2, .boc-w { animation: boc-in 0.45s ease-out both; }
        .boc-r1 { animation-delay: 0.9s; }
        .boc-r2 { animation-delay: 1.3s; }
        .boc-w { animation-delay: var(--caption-writes-start); }
      `}</style>
      <svg
        viewBox="0 0 1000 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <marker
            id="boc-rc-head"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M0 0 L10 5 L0 10 z" fill="var(--primary)" />
          </marker>
        </defs>

        <FileCard
          y={90}
          name="src/"
          bars={[
            [0, 150, "#7aa2f7"],
            [30, 220, "#8b8d98"],
            [30, 170, "#8b8d98"],
            [0, 110, "#34d399"],
          ]}
        />
        <FileCard
          y={410}
          name="README.md"
          bars={[
            [0, 250, "#e8e8ea"],
            [0, 290, "#8b8d98"],
            [0, 270, "#8b8d98"],
            [0, 180, "#8b8d98"],
          ]}
        />

        <g className="boc-r1">
          <Arrow cls="" d="M440 215 C 520 215, 520 330, 590 345" />
          <Pill x={452} y={150} w={120} text="reads" />
        </g>
        <g className="boc-r2">
          <Arrow cls="" d="M440 535 C 520 535, 520 420, 590 405" />
          <Pill x={452} y={552} w={120} text="reads" />
        </g>

        {/* the script it writes */}
        <g className="boc-w">
          <rect
            x={604}
            y={150}
            width={326}
            height={450}
            rx={24}
            fill="var(--muted)"
            stroke="var(--primary)"
            strokeWidth={4}
          />
          <text
            x={632}
            y={210}
            fill="var(--foreground)"
            fontSize={32}
            fontWeight={700}
            style={{ fontFamily: MONO }}
          >
            showcase.yaml
          </text>
          <Thumb x={632} y={240} w={270} kind="jump" />
          <rect x={632} y={440} width={230} height={14} rx={7} fill="#e8e8ea" />
          <rect x={632} y={474} width={270} height={14} rx={7} fill="#8b8d98" />
          <rect x={632} y={508} width={190} height={14} rx={7} fill="#8b8d98" />
          <text x={767} y={660} textAnchor="middle" fill="var(--support)" fontSize={34}>
            the script
          </text>
        </g>
      </svg>
    </div>
  );
}
