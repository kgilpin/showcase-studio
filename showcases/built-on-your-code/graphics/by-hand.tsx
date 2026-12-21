/* Opening, the cost: the same two windows as separate-tool, your code
 * on your laptop and your video in a video editor on a website, with
 * nothing joining them. The only way across is you: three notes (what
 * it does, what changed, the new
 * screens) are carried by hand from the code to the video, one after
 * another. Drawn wide (1500x1000); the bottom fifth is left for the
 * caption. CSS animation only; the resting state is every note across. */

const MONO = { fontFamily: "var(--font-mono, monospace)" };
const LX = 70;
const RX = 820;
const CW = 610;
const TOP = 110;
const CH = 560;

function Card({ x, title, url }: { x: number; title?: string; url?: string }) {
  return (
    <g>
      <rect
        x={x}
        y={TOP}
        width={CW}
        height={CH}
        rx={24}
        fill="#0b1020"
        stroke="var(--border)"
        strokeWidth={2}
      />
      <line x1={x} y1={TOP + 70} x2={x + CW} y2={TOP + 70} stroke="var(--border)" strokeWidth={2} />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={x + 36 + i * 30} cy={TOP + 35} r={9} fill="#3a3d4a" />
      ))}
      {url ? (
        <g>
          <rect x={x + 130} y={TOP + 14} width={CW - 160} height={42} rx={21} fill="#1b2135" />
          <rect x={x + 152} y={TOP + 30} width={14} height={12} rx={2} fill="#8b8d98" />
          <path
            d={`M${x + 155} ${TOP + 30} v -4 a 4 4 0 0 1 8 0 v 4`}
            fill="none"
            stroke="#8b8d98"
            strokeWidth={2.5}
          />
          <text x={x + 180} y={TOP + 45} fill="#c9cbd3" fontSize={24} style={MONO}>
            {url}
          </text>
        </g>
      ) : (
        <text x={x + 140} y={TOP + 46} fill="#8b8d98" fontSize={30} style={MONO}>
          {title}
        </text>
      )}
    </g>
  );
}

function Repo() {
  // A code editor on your laptop: the project's files down the left (the
  // same tree scene 3 shows, before the video's folder is in it), and a
  // few lines of the jump gates code on the right.
  const side = 215;
  const cx = LX + side + 24;
  const tree: [string, number, boolean][] = [
    ["your-app/", 0, true],
    ["src/", 1, false],
    ["README.md", 1, false],
    ["package.json", 1, false],
  ];
  const K = "#c678dd";
  const F = "#61afef";
  const P = "#e5c07b";
  const N = "#d19a66";
  const T = "#c9cbd3";
  const code: [string, string][][] = [
    [
      ["function ", K],
      ["jump", F],
      ["(ship, g)", T],
    ],
    [
      ["  if ", K],
      ["(!", T],
      ["g", P],
      [".open)", T],
    ],
    [["    return", K]],
    [
      ["  ship", T],
      [".fuel", P],
      [" -= ", T],
      ["1", N],
    ],
    [
      ["  ship", T],
      [".at", P],
      [" = ", T],
      ["g", P],
    ],
  ];
  return (
    <g>
      <text x={LX} y={TOP - 30} fill="var(--support)" fontSize={34}>
        your code, on your laptop
      </text>
      <Card x={LX} title="your-app — code editor" />
      <rect x={LX + 2} y={TOP + 71} width={side} height={CH - 73} fill="#0e1428" />
      <line
        x1={LX + side}
        y1={TOP + 70}
        x2={LX + side}
        y2={TOP + CH}
        stroke="var(--border)"
        strokeWidth={2}
      />
      {tree.map(([name, depth, bold], i) => (
        <text
          key={name}
          x={LX + 22 + depth * 26}
          y={TOP + 122 + i * 46}
          fill={bold ? "var(--foreground)" : "#c9cbd3"}
          fontSize={22}
          fontWeight={bold ? 700 : 400}
          style={MONO}
        >
          {name}
        </text>
      ))}
      <rect x={LX + side + 2} y={TOP + 71} width={CW - side - 4} height={44} fill="#141a2e" />
      <text x={cx} y={TOP + 101} fill="#c9cbd3" fontSize={22} style={MONO}>
        src/jump.js
      </text>
      {code.map((parts, i) => (
        <g key={i}>
          <text x={cx} y={TOP + 165 + i * 44} fill="#4b5066" fontSize={23} style={MONO}>
            {i + 1}
          </text>
          <text x={cx + 36} y={TOP + 165 + i * 44} fontSize={23} style={MONO} xmlSpace="preserve">
            {parts.map(([t, c], j) => (
              <tspan key={j} fill={c}>
                {t}
              </tspan>
            ))}
          </text>
        </g>
      ))}
    </g>
  );
}

function Browser({ file }: { file: string }) {
  // A browser window: a tab strip, a toolbar with back, forward, reload
  // and the address, then the video site's own page (its header, then
  // its editor). Lighter grey than the code window, so it reads as a
  // different program.
  const x = RX;
  const chrome = "#2a3042";
  const tab = "#3a4157";
  const tracks = [
    {
      y: 0,
      clips: [
        [0, 150],
        [160, 190],
        [360, 130],
      ],
      color: "#60a5fa",
    },
    {
      y: 50,
      clips: [
        [0, 300],
        [310, 180],
      ],
      color: "#a78bfa",
    },
    { y: 100, clips: [[40, 420]], color: "#34d399" },
  ];
  const tx = x + 50;
  const ty = TOP + 400;
  return (
    <g>
      <text x={x} y={TOP - 30} fill="var(--support)" fontSize={34}>
        your video, on a website
      </text>
      <clipPath id="browser-clip-2">
        <rect x={x} y={TOP} width={CW} height={CH} rx={24} />
      </clipPath>
      <g clipPath="url(#browser-clip-2)">
        <rect x={x} y={TOP} width={CW} height={CH} fill="#0f1424" />
        <rect x={x} y={TOP} width={CW} height={112} fill={chrome} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={x + 30 + i * 26} cy={TOP + 28} r={8} fill="#5a6075" />
        ))}
        <path
          d={`M${x + 120} ${TOP + 52} v -24 a 12 12 0 0 1 12 -12 h 220 a 12 12 0 0 1 12 12 v 24 z`}
          fill={tab}
        />
        <rect x={x + 136} y={TOP + 25} width={16} height={16} rx={4} fill="#f97316" />
        <text x={x + 162} y={TOP + 40} fill="#e5e7ee" fontSize={20}>
          VideoTool
        </text>
        <text x={x + 340} y={TOP + 40} fill="#9ca0b0" fontSize={20}>
          ×
        </text>
        <rect x={x} y={TOP + 52} width={CW} height={60} fill={tab} />
        <text x={x + 22} y={TOP + 92} fill="#c9cbd3" fontSize={30}>
          ←
        </text>
        <text x={x + 62} y={TOP + 92} fill="#6b7085" fontSize={30}>
          →
        </text>
        <text x={x + 104} y={TOP + 92} fill="#c9cbd3" fontSize={28}>
          ↻
        </text>
        <rect x={x + 146} y={TOP + 62} width={CW - 166} height={40} rx={20} fill="#1b2031" />
        <rect x={x + 166} y={TOP + 78} width={13} height={11} rx={2} fill="#9ca0b0" />
        <path
          d={`M${x + 169} ${TOP + 78} v -4 a 3.5 3.5 0 0 1 7 0 v 4`}
          fill="none"
          stroke="#9ca0b0"
          strokeWidth={2.2}
        />
        <text x={x + 192} y={TOP + 90} fill="#e5e7ee" fontSize={22} style={MONO}>
          videotool.com/{file}
        </text>
        <rect x={x} y={TOP + 112} width={CW} height={54} fill="#161b2e" />
        <rect x={x + 24} y={TOP + 127} width={24} height={24} rx={6} fill="#f97316" />
        <path d={`M${x + 32} ${TOP + 133} l 10 6 l -10 6 z`} fill="#fff" />
        <text x={x + 58} y={TOP + 147} fill="#e5e7ee" fontSize={24} fontWeight={700}>
          VideoTool
        </text>
        <rect x={x + CW - 150} y={TOP + 126} width={90} height={28} rx={14} fill="#f97316" />
        <text
          x={x + CW - 105}
          y={TOP + 146}
          textAnchor="middle"
          fill="#fff"
          fontSize={17}
          fontWeight={700}
        >
          Export
        </text>
        <circle cx={x + CW - 32} cy={TOP + 140} r={14} fill="#5a6075" />
        <rect x={x + 150} y={TOP + 186} width={310} height={190} rx={12} fill="#1b2135" />
        <path d={`M${x + 285} ${TOP + 250} l 50 32 l -50 32 z`} fill="#3a3d4a" />
        {tracks.map((t) =>
          t.clips.map(([cx, w]) => (
            <rect
              key={`${t.y}-${cx}`}
              x={tx + cx}
              y={ty + t.y}
              width={w}
              height={38}
              rx={8}
              fill={t.color}
              fillOpacity={0.55}
            />
          )),
        )}
      </g>
      <rect
        x={x}
        y={TOP}
        width={CW}
        height={CH}
        rx={24}
        fill="none"
        stroke="var(--border)"
        strokeWidth={2}
      />
    </g>
  );
}

const NOTES = ["what it does", "what changed", "new screens"];

export default function ByHand() {
  const gapX = LX + CW;
  const midX = (gapX + RX) / 2;
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes bh-in { from { opacity: 0; transform: translateX(-60px); } to { opacity: 1; transform: none; } }
        .bh-n0 { animation: bh-in 0.5s ease-out 0.3s both; }
        .bh-n1 { animation: bh-in 0.5s ease-out 0.9s both; }
        .bh-n2 { animation: bh-in 0.5s ease-out 1.5s both; }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Repo />
        <Browser file="launch-video" />
        <line
          x1={midX}
          y1={TOP}
          x2={midX}
          y2={TOP + CH}
          stroke="var(--border)"
          strokeWidth={3}
          strokeDasharray="10 12"
        />
        {NOTES.map((n, i) => (
          <g key={n} className={`bh-n${i}`}>
            <rect
              x={midX - 120}
              y={TOP + 190 + i * 74}
              width={240}
              height={60}
              rx={14}
              fill="#f5b942"
            />
            <text
              x={midX}
              y={TOP + 219 + i * 74}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#14151a"
              fontSize={30}
              fontWeight={800}
            >
              {n}
            </text>
          </g>
        ))}
        <rect x={midX - 70} y={TOP + 420} width={140} height={56} rx={28} fill="var(--primary)" />
        <text
          x={midX}
          y={TOP + 448}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--primary-foreground)"
          fontSize={30}
          fontWeight={800}
        >
          you
        </text>
      </svg>
    </div>
  );
}
