/* Point 3, integrated with your media: an overlay on NOVA's jump-gate
 * screenshot (shot-jump-gate, 1136x710), drawn in the picture's own
 * pixels so it lands on the gate in every view. A ring draws itself round
 * the jump gate between Rasalhague and Situla (its ⊕×5 marker), and a
 * label joins it, both when the caption with id "ring" starts. NOVA's
 * cyan. CSS animation only; the resting state is the ring and label shown. */

const CYAN = "#34e7d6";
const BG = "#04060c";

export default function GateMarks() {
  return (
    <svg
      viewBox="0 0 1136 710"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      style={{ position: "absolute", inset: 0 }}
    >
      <style>{`
        @keyframes gm-draw { from { stroke-dashoffset: 330; } to { stroke-dashoffset: 0; } }
        @keyframes gm-in { from { opacity: 0; } to { opacity: 1; } }
        .gm-ring {
          stroke-dasharray: 330;
          animation: gm-draw 0.8s ease-out both;
          animation-delay: var(--caption-ring-start);
        }
        .gm-glow { animation: gm-in 0.8s ease-out both; animation-delay: var(--caption-ring-start); }
        .gm-label {
          animation: gm-in 0.45s ease-out both;
          animation-delay: calc(var(--caption-ring-start) + 0.6s);
        }
      `}</style>
      <circle
        className="gm-glow"
        cx={581}
        cy={477}
        r={50}
        fill="none"
        stroke={CYAN}
        strokeWidth={14}
        opacity={0.35}
        filter="blur(5px)"
      />
      <circle
        className="gm-ring"
        cx={581}
        cy={477}
        r={50}
        fill="none"
        stroke={CYAN}
        strokeWidth={5}
        transform="rotate(-90 581 477)"
      />
      <g className="gm-label">
        <line x1={531} y1={477} x2={470} y2={477} stroke={CYAN} strokeWidth={4} />
        <rect
          x={290}
          y={452}
          width={180}
          height={50}
          rx={10}
          fill={BG}
          stroke={CYAN}
          strokeWidth={3}
        />
        <text
          x={380}
          y={478}
          textAnchor="middle"
          dominantBaseline="central"
          fill={CYAN}
          fontSize={28}
          fontWeight={700}
          fontFamily='"Chakra Petch", "IBM Plex Mono", ui-monospace, monospace'
        >
          Jump gate
        </text>
      </g>
    </svg>
  );
}
