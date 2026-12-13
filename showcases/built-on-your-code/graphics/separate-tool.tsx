/* Opening, the situation: two different places. Your code is a folder
 * on your laptop (~/your-app, in a code editor); your product video is
 * in a video editor on a website, in a browser at videotool.com. Nothing
 * joins them. Drawn
 * wide (1500x1000) for the 4:3 video; the bottom fifth is left for the
 * caption. Both windows are there from the start. Nothing animates. The
 * next scene (out-of-step) is the same two windows a few weeks later. */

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
  return (
    <g>
      <text x={LX} y={TOP - 30} fill="var(--support)" fontSize={34}>
        your code, on your laptop
      </text>
      <Card x={LX} title="~/your-app" />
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
  // file is the project's name on the video site, shown in its address.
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
        your video, on a website
      </text>
      <Card x={RX} url={`videotool.com/${file}`} />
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
