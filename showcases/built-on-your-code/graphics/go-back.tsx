/* Point 3, how: going back is a request, drawn like the one in
 * feature-change.tsx. When the caption with id "kept" starts, the first
 * cut comes back as a new change on top of the timeline, with an arrow
 * from the old one. 1.6 s later the newer version under it is marked as
 * still there. Drawn square (1000x1000). CSS animation only; the resting
 * state is the first cut restored. */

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
      <rect x={170} y={y - h / 2} width={760} height={h} rx={22} fill="var(--muted)" stroke="var(--border)" strokeWidth={2} />
      <circle cx={110} cy={y} r={17} fill="var(--primary)" stroke="var(--card)" strokeWidth={6} />
      <Thumb x={190} y={y - (tw * 0.62) / 2} w={tw} kind={kind} fuel={fuel} />
      <text x={190 + tw + 26} y={lift ? y - 24 : y} dominantBaseline="central" fill="var(--foreground)" fontSize={33} fontWeight={600}>
        {title}
      </text>
    </g>
  );
}

export default function GoBack() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes boc-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .boc-restored { animation: boc-in 0.45s ease-out both; animation-delay: var(--caption-kept-start); }
        .boc-kept { animation: boc-in 0.45s ease-out both; animation-delay: calc(var(--caption-kept-start) + 1.6s); }
      `}</style>
      <svg
        viewBox="0 0 1000 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <marker id="boc-gb-head" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--primary)" />
          </marker>
        </defs>

        <rect x={330} y={50} width={600} height={120} rx={34} fill="var(--primary)" />
        <text x={372} y={110} dominantBaseline="central" fill="var(--primary-foreground)" fontSize={42} fontWeight={600}>
          Go back to the first cut.
        </text>

        <line x1={110} y1={410} x2={110} y2={650} stroke="var(--border)" strokeWidth={5} />
        <g className="boc-restored">
          <line x1={110} y1={290} x2={110} y2={410} stroke="var(--border)" strokeWidth={5} />
          <Change y={290} h={100} title="first cut, restored" kind="jump" />
          <path
            d="M86 650 C 14 600, 14 350, 82 300"
            fill="none"
            stroke="var(--primary)"
            strokeWidth={6}
            strokeLinecap="round"
            markerEnd="url(#boc-gb-head)"
          />
          <Pill x={800} y={266} w={110} text="new" />
        </g>
        <Change y={410} h={100} title="jump gates cost fuel" kind="jump" fuel />
        <Change y={530} h={100} title="shorter title" kind="title" />
        <Change y={650} h={100} title="first cut" kind="jump" />
        <Pill cls="boc-kept" x={730} y={386} w={180} text="still here" />
      </svg>
    </div>
  );
}
