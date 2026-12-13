/* The bad-cover scene: the site's guess from guessed-grid.tsx, shown large
 * as a 3:4 cover. It is a frame of the same video as the designed cover
 * ("Ship it in 60 seconds"): the sunset and teal hill caught mid-motion,
 * smeared and dim, with a caption cut off mid-word. Nothing animates. */

export default function GuessedCover() {
  return (
    <div className="h-full w-full" style={{ background: "var(--background)" }}>
      <svg
        viewBox="0 0 300 400"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <filter id="cvgc-smear" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="22 6" />
          </filter>
          <clipPath id="cvgc-clip">
            <rect x={0} y={0} width={300} height={400} rx={14} />
          </clipPath>
        </defs>
        <g clipPath="url(#cvgc-clip)">
          <rect x={0} y={0} width={300} height={400} fill="#5a3a2c" />
          <g filter="url(#cvgc-smear)" opacity={0.85}>
            <rect x={-20} y={20} width={340} height={170} fill="#b8694a" />
            <circle cx={120} cy={120} r={40} fill="#d9b77a" />
            <path d="M-20 290 q 90 -80 170 -20 t 170 -40 v 200 h -340 z" fill="#1d4f55" />
          </g>
          <rect x={0} y={0} width={300} height={400} fill="rgba(10,12,20,0.35)" />
          <rect x={24} y={300} width={230} height={58} rx={12} fill="rgba(0,0,0,0.6)" />
          <text x={42} y={341} fill="rgba(255,255,255,0.72)" fontSize={34} fontWeight={600}>
            and then y
          </text>
        </g>
        <rect
          x={1}
          y={1}
          width={298}
          height={398}
          rx={14}
          fill="none"
          stroke="var(--border)"
          strokeWidth={2}
        />
      </svg>
    </div>
  );
}
