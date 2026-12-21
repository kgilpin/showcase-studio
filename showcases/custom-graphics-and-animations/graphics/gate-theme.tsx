/* Point 2, in your style: the NOVA video's theme on the left (its main
 * color, its panel color and its display font), each joined by a line to
 * where the jump gate diagram on the right uses it. When the caption with
 * id "recolor" starts, the main color turns from cyan to amber, and the
 * diagram turns amber with it. Drawn wide (1500x1000) for the 4:3 video;
 * the bottom fifth is left for the caption. CSS animation only; the
 * resting state is the amber theme. */

const NOVA_BG = "#04060c";
const CYAN = "#34e7d6";
const AMBER = "#f5b942";
const NOVA_TEXT = "#eaf4fa";
const NOVA_FONT = '"Chakra Petch", "IBM Plex Mono", ui-monospace, monospace';

/* The parts of the diagram drawn in the theme's main color. */
function Colored({ color }: { color: string }) {
  return (
    <g>
      <line
        x1={880}
        y1={560}
        x2={1290}
        y2={320}
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
      />
      <circle cx={1085} cy={440} r={34} fill={NOVA_BG} stroke={color} strokeWidth={6} />
      <text
        x={1085}
        y={442}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontSize={30}
        fontWeight={700}
        fontFamily={NOVA_FONT}
      >
        ×5
      </text>
      <rect x={60} y={150} width={92} height={92} rx={18} fill={color} />
      <text x={180} y={190} fill="var(--foreground)" fontSize={36} fontWeight={600}>
        main color
      </text>
      <text x={180} y={232} fill="var(--support)" fontSize={28}>
        {color}
      </text>
    </g>
  );
}

export default function GateTheme() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes gt-in { from { opacity: 0; } to { opacity: 1; } }
        .gt-link { animation: gt-in 0.5s ease-out both; }
        .gt-link-1 { animation-delay: 0.5s; }
        .gt-link-2 { animation-delay: 1.1s; }
        .gt-link-3 { animation-delay: 1.7s; }
        .gt-amber { animation: gt-in 0.6s ease-in-out both; animation-delay: var(--caption-recolor-start); }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <text x={60} y={100} fill="var(--support)" fontSize={30}>
          the video's theme
        </text>
        <text x={760} y={100} fill="var(--support)" fontSize={30}>
          a graphic in it
        </text>

        {/* The panel color and the display font. */}
        <rect
          x={60}
          y={300}
          width={92}
          height={92}
          rx={18}
          fill={NOVA_BG}
          stroke="var(--border)"
          strokeWidth={2}
        />
        <text x={180} y={340} fill="var(--foreground)" fontSize={36} fontWeight={600}>
          panel
        </text>
        <text x={180} y={382} fill="var(--support)" fontSize={28}>
          {NOVA_BG}
        </text>
        <text
          x={106}
          y={500}
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize={64}
          fontWeight={700}
          fontFamily={NOVA_FONT}
        >
          Aa
        </text>
        <text x={180} y={490} fill="var(--foreground)" fontSize={36} fontWeight={600}>
          display font
        </text>
        <text x={180} y={532} fill="var(--support)" fontSize={28}>
          Chakra Petch
        </text>

        {/* The diagram, in NOVA's panel. */}
        <rect
          x={760}
          y={130}
          width={680}
          height={600}
          rx={26}
          fill={NOVA_BG}
          stroke="var(--border)"
          strokeWidth={2}
        />
        <circle cx={880} cy={560} r={26} fill="#9ad0ff" />
        <circle cx={1290} cy={320} r={26} fill="#9ad0ff" />
        <g fill={NOVA_TEXT} fontSize={34} fontWeight={600} fontFamily={NOVA_FONT}>
          <text x={880} y={636} textAnchor="middle">
            Situla
          </text>
          <text x={1260} y={260} textAnchor="middle">
            Rasalhague
          </text>
        </g>
        <Colored color={CYAN} />
        <g className="gt-amber">
          <rect x={56} y={146} width={100} height={100} rx={20} fill="var(--card)" />
          <rect x={160} y={150} width={420} height={100} fill="var(--card)" />
          <Colored color={AMBER} />
        </g>

        {/* Where each part of the theme is used. */}
        <g fill="none" stroke="var(--support)" strokeWidth={3} strokeDasharray="10 9">
          <path className="gt-link gt-link-1" d="M 470 196 C 700 196, 900 330, 1040 420" />
          <path className="gt-link gt-link-2" d="M 300 346 C 520 346, 640 220, 790 180" />
          <path className="gt-link gt-link-3" d="M 450 476 C 620 476, 700 680, 830 640" />
        </g>
      </svg>
    </div>
  );
}
