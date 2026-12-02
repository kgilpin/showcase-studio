/* Point 2, how: the one scene of the jump gates video that changed,
 * large, with the three parts of it that were made again under it: its
 * caption (1.2 s), its picture (2.4 s) and its voice line (3.4 s). The
 * other two scenes sit dimmed at the bottom, and get an "untouched" mark
 * when the caption with id "rest" starts. The resting state is
 * everything marked.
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

function Part({ y, name, what, cls }: { y: number; name: string; what: string; cls: string }) {
  return (
    <g className={cls}>
      <rect
        x={70}
        y={y}
        width={940}
        height={130}
        rx={28}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={3}
      />
      <circle
        cx={140}
        cy={y + 65}
        r={32}
        fill="#34d399"
        fillOpacity={0.18}
        stroke="#34d399"
        strokeWidth={4}
      />
      <path
        d={`M124 ${y + 66} l 12 12 l 21 -25`}
        fill="none"
        stroke="#34d399"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x={204}
        y={y + 65}
        dominantBaseline="central"
        fill="var(--foreground)"
        fontSize={52}
        fontWeight={700}
      >
        {name}
      </text>
      <text
        x={970}
        y={y + 65}
        textAnchor="end"
        dominantBaseline="central"
        fill="var(--support)"
        fontSize={42}
      >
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
        viewBox="0 0 1080 1920"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform="translate(0 86)">
          <Thumb x={170} y={250} w={740} kind="jump" fuel />
          <rect
            x={170}
            y={250}
            width={740}
            height={458.8}
            rx={51.8}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={9}
          />
          <text
            x={540}
            y={790}
            textAnchor="middle"
            fill="var(--foreground)"
            fontSize={52}
            fontWeight={600}
          >
            making a jump
          </text>

          <Part y={850} name="caption" what="“…cost fuel.”" cls="boc-p1" />
          <Part y={1000} name="picture" what="shows the cost" cls="boc-p2" />
          <Part y={1150} name="voice" what="this line only" cls="boc-p3" />

          <line x1={70} y1={1326} x2={1010} y2={1326} stroke="var(--border)" strokeWidth={3} />
          <Thumb x={70} y={1362} w={220} kind="title" dim />
          <Thumb x={320} y={1362} w={220} kind="end" dim />
          <Pill cls="boc-rest" x={640} y={1394} w={330} h={72} text="untouched" />
        </g>
      </svg>
    </div>
  );
}
