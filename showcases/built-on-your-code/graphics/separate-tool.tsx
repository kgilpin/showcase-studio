/* Opening, the situation: your code in one window, and your product
 * video in a video editor in another, with nothing between them. Drawn
 * wide (1500x1000) for the 4:3 video; the bottom fifth is left for the
 * caption. Both windows are there from the start. Nothing animates. The
 * next scene (out-of-step) is the same two windows a few weeks later. */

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

export default function SeparateTool() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <Repo />
        <Editor file="launch-video" />
      </svg>
    </div>
  );
}
