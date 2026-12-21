/* Point 1, made to order: a request to your AI agent, and beside it the
 * slide it made for the NOVA video, a jump gate linking two stars, which
 * draws itself in. When the caption with id "change" starts, a second
 * request asks for the lane to pulse, and it does. Drawn wide
 * (1500x1000) for the 4:3 video; the bottom fifth is left for the
 * caption. The slide inside is NOVA's, so it uses NOVA's own colors.
 * CSS animation only; the resting state is the pulsing lane. */

const NOVA_BG = "#04060c";
const NOVA_CYAN = "#34e7d6";
const NOVA_TEXT = "#eaf4fa";
const NOVA_FONT = '"Chakra Petch", "IBM Plex Mono", ui-monospace, monospace';

function Request({ y, lines, cls }: { y: number; lines: string[]; cls?: string }) {
  const h = 70 + lines.length * 52;
  return (
    <g className={cls}>
      <text x={70} y={y - 18} fill="var(--support)" fontSize={30}>
        you
      </text>
      <rect x={60} y={y} width={560} height={h} rx={34} fill="var(--primary)" />
      <g fill="var(--primary-foreground)" fontSize={40} fontWeight={600}>
        {lines.map((line, i) => (
          <text key={line} x={100} y={y + 74 + i * 52}>
            {line}
          </text>
        ))}
      </g>
    </g>
  );
}

export default function GateRequest() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes gr-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes gr-draw { from { stroke-dashoffset: 520; } to { stroke-dashoffset: 0; } }
        @keyframes gr-pulse {
          0%, 100% { opacity: 0.35; stroke-width: 10; }
          50% { opacity: 1; stroke-width: 22; }
        }
        .gr-lane { stroke-dasharray: 520; animation: gr-draw 1.4s ease-out 0.4s both; }
        .gr-gate { animation: gr-in 0.5s ease-out 1.6s both; }
        .gr-label { animation: gr-in 0.5s ease-out 1.9s both; }
        .gr-ask2 { animation: gr-in 0.45s ease-out both; animation-delay: var(--caption-change-start); }
        .gr-glow {
          opacity: 0.8;
          animation: gr-in 0.4s ease-out both, gr-pulse 1.2s ease-in-out infinite;
          animation-delay: calc(var(--caption-change-start) + 0.6s), calc(var(--caption-change-start) + 1s);
        }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Request y={110} lines={["Show how a jump gate", "links two stars."]} />
        <Request y={440} lines={["Make the lane pulse."]} cls="gr-ask2" />

        {/* The slide it made, in the NOVA video. */}
        <text x={700} y={92} fill="var(--support)" fontSize={30}>
          the slide it made
        </text>
        <rect
          x={700}
          y={110}
          width={740}
          height={620}
          rx={26}
          fill={NOVA_BG}
          stroke="var(--border)"
          strokeWidth={2}
        />
        <g fontFamily={NOVA_FONT}>
          <line
            className="gr-glow"
            x1={850}
            y1={560}
            x2={1290}
            y2={300}
            stroke={NOVA_CYAN}
            strokeWidth={16}
            strokeLinecap="round"
            filter="blur(6px)"
          />
          <line
            className="gr-lane"
            x1={850}
            y1={560}
            x2={1290}
            y2={300}
            stroke={NOVA_CYAN}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <g className="gr-gate">
            <circle cx={1070} cy={430} r={34} fill={NOVA_BG} stroke={NOVA_CYAN} strokeWidth={6} />
            <text
              x={1070}
              y={432}
              textAnchor="middle"
              dominantBaseline="central"
              fill={NOVA_CYAN}
              fontSize={30}
              fontWeight={700}
            >
              ×5
            </text>
          </g>
          <circle cx={850} cy={560} r={26} fill="#9ad0ff" />
          <circle cx={850} cy={560} r={46} fill="#9ad0ff" opacity={0.18} />
          <circle cx={1290} cy={300} r={26} fill="#9ad0ff" />
          <circle cx={1290} cy={300} r={46} fill="#9ad0ff" opacity={0.18} />
          <g className="gr-label" fill={NOVA_TEXT} fontSize={36} fontWeight={600}>
            <text x={850} y={640} textAnchor="middle">
              Situla
            </text>
            <text x={1290} y={232} textAnchor="middle">
              Rasalhague
            </text>
            <text x={1100} y={500} fill={NOVA_CYAN} fontSize={30}>
              jump gate
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
}
