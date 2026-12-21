/* Point 1, knows how your app works: src/ and README.md on the left are
 * read, and on the right is what was learned from them, with the outline
 * of the jump gates video under it (three dashed scenes: nothing is built
 * yet). One fact is wrong; when the caption with id "fix" starts, the
 * user strikes it out and fixes it. Drawn wide (1500x1000) for the 4:3
 * video; the bottom fifth is left for the caption. CSS animation only;
 * the first part (the files and what was learned) is there from the
 * start, and the resting state has the fix made. */

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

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
        x={60}
        y={y}
        width={330}
        height={230}
        rx={24}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={2}
      />
      <text
        x={94}
        y={y + 60}
        fill="var(--foreground)"
        fontSize={38}
        fontWeight={700}
        style={{ fontFamily: MONO }}
      >
        {name}
      </text>
      {bars.map(([dx, w, fill], i) => (
        <rect key={i} x={94 + dx} y={y + 96 + i * 32} width={w} height={14} rx={7} fill={fill} />
      ))}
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

export default function KnowsYourApp() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes kya-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes kya-dim { from { fill: var(--foreground); } to { fill: var(--support); } }
        .kya-outline { animation: kya-in 0.5s ease-out 2.4s both; }
        .kya-old { animation: kya-dim 0.3s ease-out both; animation-delay: var(--caption-fix-start); }
        .kya-strike { animation: kya-in 0.3s ease-out both; animation-delay: var(--caption-fix-start); }
        .kya-fix { animation: kya-in 0.45s ease-out both; animation-delay: calc(var(--caption-fix-start) + 0.4s); }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <marker
            id="kya-head"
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

        {/* what it reads */}
        <FileCard
          y={70}
          name="src/"
          bars={[
            [0, 150, "#7aa2f7"],
            [30, 210, "#8b8d98"],
            [30, 160, "#8b8d98"],
            [0, 110, "#34d399"],
          ]}
        />
        <FileCard
          y={350}
          name="README.md"
          bars={[
            [0, 240, "#e8e8ea"],
            [0, 270, "#8b8d98"],
            [0, 250, "#8b8d98"],
            [0, 170, "#8b8d98"],
          ]}
        />
        <g fill="none" stroke="var(--primary)" strokeWidth={6} strokeLinecap="round">
          <path d="M400 185 C 450 185, 450 230, 500 235" markerEnd="url(#kya-head)" />
          <path d="M400 465 C 450 465, 450 300, 500 290" markerEnd="url(#kya-head)" />
        </g>
        <text x={445} y={130} textAnchor="middle" fill="var(--support)" fontSize={30}>
          reads
        </text>

        {/* what it learned, and the user's fix */}
        <rect
          x={520}
          y={70}
          width={920}
          height={360}
          rx={32}
          fill="var(--muted)"
          stroke="var(--border)"
          strokeWidth={3}
        />
        <text x={560} y={132} fill="var(--support)" fontSize={34}>
          what it learned
        </text>
        <circle
          cx={580}
          cy={202}
          r={20}
          fill="#34d399"
          fillOpacity={0.18}
          stroke="#34d399"
          strokeWidth={4}
        />
        <path
          d="M570 203 l 8 8 l 13 -16"
          fill="none"
          stroke="#34d399"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={580}
          cy={322}
          r={20}
          fill="#f5b942"
          fillOpacity={0.18}
          stroke="#f5b942"
          strokeWidth={4}
        />
        <g fontSize={44} style={{ fontFamily: MONO }}>
          <text x={624} y={218} fill="var(--foreground)">
            Jump gates link two stars.
          </text>
          <text x={624} y={338} fill="var(--foreground)">
            A jump takes
          </text>
          <text className="kya-old" x={960} y={338} fill="var(--support)">
            one turn
          </text>
          <text className="kya-fix" x={960} y={398} fill="var(--foreground)">
            no time.
          </text>
        </g>
        <rect
          className="kya-strike"
          x={954}
          y={321}
          width={222}
          height={5}
          rx={2.5}
          fill="var(--support)"
        />
        <Pill cls="kya-fix" x={1200} y={352} w={200} h={60} text="your fix" />

        {/* the outline: three scenes, none built yet */}
        <g className="kya-outline">
          <text x={520} y={505} fill="var(--support)" fontSize={34}>
            outline · nothing built yet
          </text>
          {["Jump gates", "Making a jump", "End"].map((title, i) => (
            <g key={title} transform={`translate(${520 + i * 315} 540)`}>
              <rect
                width={290}
                height={160}
                rx={20}
                fill="#0b1020"
                stroke="var(--border)"
                strokeWidth={3}
                strokeDasharray="12 10"
              />
              <text
                x={145}
                y={80}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--support)"
                fontSize={56}
                fontWeight={700}
              >
                {i + 1}
              </text>
              <text
                x={145}
                y={746 - 540}
                textAnchor="middle"
                fill="var(--foreground)"
                fontSize={32}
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
