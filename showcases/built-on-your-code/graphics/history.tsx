/* Point 3: the changes saved for the jump gates video, as a timeline
 * with the newest on top. No terminal: the viewer never runs git. The
 * newest change comes in at 0.9 s; who made each one appears when the
 * caption with id "who" starts. Drawn square (1000x1000). CSS animation
 * only; the resting state is the whole timeline. */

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

/* One saved change on the timeline: a dot, a small picture of the video
 * as it was then, and what changed. */
function Change({
  y,
  h,
  title,
  kind,
  fuel,
  lift,
}: {
  y: number;
  h: number;
  title: string;
  kind: "title" | "jump";
  fuel?: boolean;
  lift?: boolean;
}) {
  const tw = h * 1.1;
  return (
    <g>
      <rect
        x={170}
        y={y - h / 2}
        width={760}
        height={h}
        rx={22}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={2}
      />
      <circle cx={110} cy={y} r={17} fill="var(--primary)" stroke="var(--card)" strokeWidth={6} />
      <Thumb x={190} y={y - (tw * 0.62) / 2} w={tw} kind={kind} fuel={fuel} />
      <text
        x={190 + tw + 26}
        y={lift ? y - 24 : y}
        dominantBaseline="central"
        fill="var(--foreground)"
        fontSize={33}
        fontWeight={600}
      >
        {title}
      </text>
    </g>
  );
}

function Who({ y, text }: { y: number; text: string }) {
  return (
    <text
      className="boc-who"
      x={381}
      y={y + 26}
      dominantBaseline="central"
      fill="var(--support)"
      fontSize={28}
    >
      {text}
    </text>
  );
}

export default function History() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes boc-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .boc-latest { animation: boc-in 0.45s ease-out both; animation-delay: 0.9s; }
        .boc-who { animation: boc-in 0.45s ease-out both; animation-delay: var(--caption-who-start); }
      `}</style>
      <svg
        viewBox="0 0 1000 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <text x={70} y={112} fill="var(--support)" fontSize={32}>
          the jump gates video · saved to git
        </text>
        <line x1={110} y1={440} x2={110} y2={660} stroke="var(--border)" strokeWidth={5} />

        <g className="boc-latest">
          <line x1={110} y1={230} x2={110} y2={440} stroke="var(--border)" strokeWidth={5} />
          <Change y={230} h={150} title="jump gates cost fuel" kind="jump" fuel lift />
        </g>
        <Change y={440} h={150} title="shorter title" kind="title" lift />
        <Change y={650} h={150} title="first cut" kind="jump" lift />

        <Who y={230} text="by your AI agent" />
        <Who y={440} text="by you, in the studio" />
        <Who y={650} text="by your AI agent" />
      </svg>
    </div>
  );
}
