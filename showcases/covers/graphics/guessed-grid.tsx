/* The opening scene: the same profile grid as the your-cover scene
 * (profile-grid.tsx, cropped to its tiles), before the cover is designed.
 * In the slot where the designed cover goes later, the site's guess: a
 * blurred frame of the same video (its sunset and teal hill caught
 * mid-motion), with a caption cut off mid-word. A second in, that tile is
 * ringed and labeled. CSS animation only; the resting state is every mark
 * shown. */

const W = 300;
const H = 400;
const GAP = 30;
const LEFT = 60;
const TOP = 300;
const MARK = "#f5b942";

const DULL: { col: number; row: number; hue: number; text: string }[] = [
  { col: 0, row: 0, hue: 215, text: "so the th" },
  { col: 1, row: 0, hue: 260, text: "and then w" },
  { col: 2, row: 0, hue: 200, text: "which is" },
  { col: 0, row: 1, hue: 240, text: "um, so" },
  { col: 2, row: 1, hue: 225, text: "you can al" },
];

const tileX = (col: number) => LEFT + col * (W + GAP);
const tileY = (row: number) => TOP + row * (H + GAP);

function DullTile({ col, row, hue, text }: (typeof DULL)[number]) {
  const x = tileX(col);
  const y = tileY(row);
  const id = `cvgg-clip-${col}-${row}`;
  return (
    <g>
      <clipPath id={id}>
        <rect x={x} y={y} width={W} height={H} rx={18} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={y} width={W} height={H} fill={`hsl(${hue} 22% 16%)`} />
        <g filter="url(#cvgg-blur)" opacity={0.75}>
          <ellipse cx={x + 110} cy={y + 150} rx={120} ry={90} fill={`hsl(${hue} 25% 30%)`} />
          <ellipse cx={x + 220} cy={y + 290} rx={110} ry={80} fill={`hsl(${hue + 30} 18% 24%)`} />
        </g>
        <rect x={x + 24} y={y + 300} width={W - 70} height={58} rx={12} fill="rgba(0,0,0,0.6)" />
        <text x={x + 42} y={y + 341} fill="rgba(255,255,255,0.72)" fontSize={34} fontWeight={600}>
          {text}
        </text>
      </g>
      <rect
        x={x}
        y={y}
        width={W}
        height={H}
        rx={18}
        fill="none"
        stroke="var(--border)"
        strokeWidth={2}
      />
    </g>
  );
}

/* The site's guess: the designed cover's own scene, caught at a bad
 * moment. Same colors, smeared and dim, and a caption cut mid-word. */
function GuessTile() {
  const x = tileX(1);
  const y = tileY(1);
  return (
    <g>
      <clipPath id="cvgg-clip-guess">
        <rect x={x} y={y} width={W} height={H} rx={18} />
      </clipPath>
      <g clipPath="url(#cvgg-clip-guess)">
        <rect x={x} y={y} width={W} height={H} fill="#5a3a2c" />
        <g filter="url(#cvgg-smear)" opacity={0.85}>
          <rect x={x - 20} y={y + 20} width={W + 40} height={170} fill="#b8694a" />
          <circle cx={x + 120} cy={y + 120} r={40} fill="#d9b77a" />
          <path
            d={`M${x - 20} ${y + 290} q 90 -80 170 -20 t 170 -40 v 200 h -340 z`}
            fill="#1d4f55"
          />
        </g>
        <rect x={x} y={y} width={W} height={H} fill="rgba(10,12,20,0.35)" />
        <rect x={x + 24} y={y + 300} width={W - 70} height={58} rx={12} fill="rgba(0,0,0,0.6)" />
        <text x={x + 42} y={y + 341} fill="rgba(255,255,255,0.72)" fontSize={34} fontWeight={600}>
          and then y
        </text>
      </g>
      <g className="cvgg-mark">
        <rect
          x={x - 9}
          y={y - 9}
          width={W + 18}
          height={H + 18}
          rx={24}
          fill="none"
          stroke={MARK}
          strokeWidth={7}
        />
        <rect
          x={x + 30}
          y={y - 36}
          width={W - 60}
          height={60}
          rx={14}
          fill="#0b1020"
          stroke={MARK}
          strokeWidth={4}
        />
        <text
          x={x + W / 2}
          y={y + 6}
          textAnchor="middle"
          fill={MARK}
          fontSize={34}
          fontWeight={800}
        >
          the site's guess
        </text>
      </g>
    </g>
  );
}

export default function GuessedGrid() {
  return (
    <div className="h-full w-full" style={{ background: "var(--background)" }}>
      <style>{`
        @keyframes cvgg-show { from { opacity: 0; } to { opacity: 1; } }
        .cvgg-mark { animation: cvgg-show 0.5s ease-out 1s both; }
      `}</style>
      <svg
        viewBox="20 240 1040 930"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <filter id="cvgg-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="26" />
          </filter>
          <filter id="cvgg-smear" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="22 6" />
          </filter>
        </defs>
        {DULL.map((tile) => (
          <DullTile key={`${tile.col}-${tile.row}`} {...tile} />
        ))}
        <GuessTile />
      </svg>
    </div>
  );
}
