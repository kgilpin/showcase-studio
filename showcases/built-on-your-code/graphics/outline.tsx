/* Point 1, how: before anything is built, the jump gates video is an
 * outline. On top is what was learned from the code. One fact is wrong,
 * and the user fixes it when the caption with id "fix" starts. The
 * scenes under it are dashed boxes: nothing is drawn yet. The resting
 * state has the fix made.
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
        viewBox="0 0 1080 1920"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform="translate(0 110)">
          <rect
            x={70}
            y={250}
            width={940}
            height={500}
            rx={40}
            fill="var(--muted)"
            stroke="var(--border)"
            strokeWidth={3}
          />
          <text x={120} y={336} fill="var(--support)" fontSize={44}>
            what it learned
          </text>

          <circle
            cx={144}
            cy={428}
            r={24}
            fill="#34d399"
            fillOpacity={0.18}
            stroke="#34d399"
            strokeWidth={4}
          />
          <path
            d="M132 429 l 9 9 l 16 -19"
            fill="none"
            stroke="#34d399"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={144}
            cy={588}
            r={24}
            fill="#f5b942"
            fillOpacity={0.18}
            stroke="#f5b942"
            strokeWidth={4}
          />
          <g fontSize={50} style={{ fontFamily: MONO }}>
            <text x={200} y={445} fill="var(--foreground)">
              Jump gates link
            </text>
            <text x={200} y={512} fill="var(--foreground)">
              two star systems.
            </text>
            <text x={200} y={605} fill="var(--foreground)">
              A jump takes
            </text>
            <text className="boc-old" x={200} y={682} fill="var(--support)">
              one turn
            </text>
            <text className="boc-fix" x={470} y={682} fill="var(--foreground)">
              no time.
            </text>
          </g>
          <rect
            className="boc-strike"
            x={192}
            y={663}
            width={256}
            height={5}
            rx={2.5}
            fill="var(--support)"
          />
          <Pill cls="boc-fix" x={740} y={628} w={230} h={72} text="your fix" />

          <text x={70} y={866} fill="var(--support)" fontSize={44}>
            outline · nothing built yet
          </text>
          {["Jump gates", "Making a jump", "Where gates are built"].map((title, i) => (
            <g key={title}>
              <Thumb x={70} y={920 + i * 190} w={240} kind="empty" dashed />
              <text
                x={190}
                y={920 + i * 190 + 74}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--support)"
                fontSize={56}
                fontWeight={700}
              >
                {i + 1}
              </text>
              <text
                x={352}
                y={920 + i * 190 + 74}
                dominantBaseline="central"
                fill="var(--foreground)"
                fontSize={52}
                fontWeight={600}
              >
                {title}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
