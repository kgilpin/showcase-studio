/* Point 3, how: going back is a request, drawn like the one in
 * feature-change.tsx. When the caption with id "kept" starts, the first
 * cut comes back as a new change on top of the timeline, with an arrow
 * from the old one. 1.6 s later the newer version under it is marked as
 * still there. The resting state is the first cut restored.
 * Drawn tall (1080x1920) for a side-by-side scene: in the 4:3 video the
 * picture fills the tall panel on the right and the spoken line sits
 * beside it, so the drawing is centered in the frame for that video.
 * CSS animation only. */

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
 * as it was then, and what changed. `lift` leaves room for a mark under
 * the title. */
function Change({
  y,
  title,
  kind,
  fuel,
  lift,
}: {
  y: number;
  title: string;
  kind: "title" | "jump";
  fuel?: boolean;
  lift?: boolean;
}) {
  return (
    <g>
      <rect
        x={200}
        y={y - 100}
        width={810}
        height={200}
        rx={32}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={3}
      />
      <circle cx={120} cy={y} r={24} fill="var(--primary)" stroke="var(--card)" strokeWidth={8} />
      <Thumb x={228} y={y - 68} w={220} kind={kind} fuel={fuel} />
      <text
        x={478}
        y={lift ? y - 38 : y}
        dominantBaseline="central"
        fill="var(--foreground)"
        fontSize={46}
        fontWeight={600}
      >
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
        viewBox="0 0 1080 1920"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform="translate(0 125)">
          <defs>
            <marker
              id="boc-gb-head"
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="var(--primary)" />
            </marker>
          </defs>

          <rect x={170} y={250} width={840} height={170} rx={48} fill="var(--primary)" />
          <text
            x={590}
            y={335}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--primary-foreground)"
            fontSize={56}
            fontWeight={600}
          >
            Go back to the first cut.
          </text>

          <line x1={120} y1={840} x2={120} y2={1320} stroke="var(--border)" strokeWidth={7} />
          <g className="boc-restored">
            <line x1={120} y1={600} x2={120} y2={840} stroke="var(--border)" strokeWidth={7} />
            <Change y={600} title="first cut, restored" kind="jump" lift />
            <path
              d="M90 1320 C -6 1200, -6 720, 84 618"
              fill="none"
              stroke="var(--primary)"
              strokeWidth={9}
              strokeLinecap="round"
              markerEnd="url(#boc-gb-head)"
            />
            <Pill x={478} y={612} w={150} h={64} text="new" />
          </g>
          <Change y={840} title="jump gates cost fuel" kind="jump" fuel lift />
          <Change y={1080} title="shorter title" kind="title" />
          <Change y={1320} title="first cut" kind="jump" />
          <Pill cls="boc-kept" x={478} y={852} w={250} h={64} text="still here" />
        </g>
      </svg>
    </div>
  );
}
