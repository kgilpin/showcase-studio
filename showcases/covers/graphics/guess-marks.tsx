/* The opening scene: an overlay on video-frames (2000x720), five frames of
 * the NOVA video side by side, drawn in the picture's own pixels. A second
 * into the scene, the other four frames dim and the middle one (the fleet
 * order form, caught mid-sentence) is ringed and labeled: the frame the
 * site guessed as the cover. The next scene shows that frame large. CSS
 * animation only; the resting state is every mark shown. */

const MARK = "#f5b942";
const BG = "#0b1020";

/* Each frame is 360x640, padded to 400x720, so frame i starts at x = 400i + 20. */
const frameX = (i: number) => 400 * i + 20;

export default function GuessMarks() {
  return (
    <svg
      viewBox="0 0 2000 720"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      style={{ position: "absolute", inset: 0, fontFamily: "var(--font-body)" }}
    >
      <style>{`
        @keyframes gm-in { from { opacity: 0; } to { opacity: 1; } }
        .gm-pick { animation: gm-in 0.5s ease-out both; animation-delay: 1s; }
      `}</style>
      <g className="gm-pick">
        {[0, 1, 3, 4].map((i) => (
          <rect key={i} x={frameX(i)} y={40} width={360} height={640} fill={BG} opacity={0.65} />
        ))}
        <rect
          x={frameX(2) - 10}
          y={30}
          width={380}
          height={660}
          rx={14}
          fill="none"
          stroke={MARK}
          strokeWidth={8}
        />
        <rect
          x={frameX(2) + 50}
          y={60}
          width={260}
          height={74}
          rx={16}
          fill={BG}
          stroke={MARK}
          strokeWidth={5}
        />
        <text
          x={frameX(2) + 180}
          y={110}
          textAnchor="middle"
          fill={MARK}
          fontSize={44}
          fontWeight={800}
        >
          the cover
        </text>
      </g>
    </svg>
  );
}
