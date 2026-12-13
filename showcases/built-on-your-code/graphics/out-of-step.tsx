/* Opening, the problem: the same two windows as separate-tool, weeks
 * later. Your code has three new changes, which appear one by one; the
 * video is still the copy from before, now launch-video-final-v3, tagged
 * as last edited six weeks ago. Drawn wide (1500x1000); the bottom fifth
 * is left for the caption. CSS animation only; the resting state is
 * everything shown. */

const MONO = { fontFamily: "var(--font-mono, monospace)" };
const LX = 70;
const RX = 820;
const CW = 610;
const TOP = 110;
const CH = 560;

function Card({ x, title }: { x: number; title: string }) {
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
      <text x={x + 140} y={TOP + 46} fill="#8b8d98" fontSize={30} style={MONO}>
        {title}
      </text>
    </g>
  );
}

function Repo() {
  return (
    <g>
      <text x={LX} y={TOP - 30} fill="var(--support)" fontSize={34}>
        your code
      </text>
      <Card x={LX} title="your-app" />
      {["src/", "README.md", "package.json"].map((name, i) => (
        <text
          key={name}
          x={LX + 40}
          y={TOP + 140 + i * 62}
          fill="var(--foreground)"
          fontSize={38}
          style={MONO}
        >
          {name}
        </text>
      ))}
    </g>
  );
}

function Editor({ file }: { file: string }) {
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
      y: 58,
      clips: [
        [0, 300],
        [310, 180],
      ],
      color: "#a78bfa",
    },
    { y: 116, clips: [[40, 420]], color: "#34d399" },
  ];
  const tx = RX + 40;
  const ty = TOP + 390;
  return (
    <g>
      <text x={RX} y={TOP - 30} fill="var(--support)" fontSize={34}>
        your video
      </text>
      <Card x={RX} title={file} />
      <rect x={RX + 150} y={TOP + 100} width={310} height={250} rx={12} fill="#141a2e" />
      <path d={`M${RX + 280} ${TOP + 185} l 60 40 l -60 40 z`} fill="#3a3d4a" />
      {tracks.map((t) =>
        t.clips.map(([cx, w]) => (
          <rect
            key={`${t.y}-${cx}`}
            x={tx + cx}
            y={ty + t.y}
            width={w}
            height={42}
            rx={8}
            fill={t.color}
            fillOpacity={0.55}
          />
        )),
      )}
    </g>
  );
}

const COMMITS = ["jump gates cost fuel", "new map", "faster ships"];

export default function OutOfStep() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes os-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .os-c0 { animation: os-in 0.4s ease-out 0.2s both; }
        .os-c1 { animation: os-in 0.4s ease-out 0.6s both; }
        .os-c2 { animation: os-in 0.4s ease-out 1s both; }
        .os-tag { animation: os-in 0.4s ease-out 1.6s both; }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Repo />
        {COMMITS.map((c, i) => (
          <g key={c} className={`os-c${i}`}>
            <rect
              x={LX + 30}
              y={TOP + 345 + i * 66}
              width={CW - 60}
              height={54}
              rx={12}
              fill="#34d399"
              fillOpacity={0.14}
            />
            <circle cx={LX + 60} cy={TOP + 372 + i * 66} r={9} fill="#34d399" />
            <text x={LX + 86} y={TOP + 384 + i * 66} fill="#34d399" fontSize={32} style={MONO}>
              {c}
            </text>
          </g>
        ))}
        <g opacity={0.5}>
          <Editor file="launch-video-final-v3" />
        </g>
        <g className="os-tag">
          <rect
            x={RX + CW / 2 - 230}
            y={TOP + CH - 30}
            width={460}
            height={70}
            rx={35}
            fill="#f5b942"
          />
          <text
            x={RX + CW / 2}
            y={TOP + CH + 5}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#14151a"
            fontSize={34}
            fontWeight={800}
          >
            last edited 6 weeks ago
          </text>
        </g>
      </svg>
    </div>
  );
}
