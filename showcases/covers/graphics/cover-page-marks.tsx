/* Point 1, a cover for every video: an overlay on the studio's Cover page
 * (shot-cover-page, 2320x1450), drawn in the picture's own pixels. From
 * the start it marks the picture setting and the headline on the cover.
 * When the caption with id "first" starts, it rings the designed cover in
 * the profile grid preview and labels the blurred tiles around it as
 * frames the platform picked. CSS animation only; the resting state is
 * every mark shown. */

const MARK = "#f5b942";
const BG = "#0b1020";

function Label({
  x,
  y,
  w,
  lines,
  cls,
}: {
  x: number;
  y: number;
  w: number;
  lines: string[];
  cls?: string;
}) {
  const h = 30 + lines.length * 62;
  return (
    <g className={cls}>
      <rect x={x} y={y} width={w} height={h} rx={18} fill={BG} stroke={MARK} strokeWidth={5} />
      {lines.map((line, i) => (
        <text
          key={line}
          x={x + w / 2}
          y={y + 64 + i * 62}
          textAnchor="middle"
          fill={MARK}
          fontSize={52}
          fontWeight={800}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

export default function CoverPageMarks() {
  return (
    <svg
      viewBox="0 0 2320 1450"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      style={{ position: "absolute", inset: 0, fontFamily: "var(--font-body)" }}
    >
      <style>{`
        @keyframes cpm-in { from { opacity: 0; } to { opacity: 1; } }
        .cpm-first { animation: cpm-in 0.5s ease-out both; animation-delay: var(--caption-first-start); }
        .cpm-first-2 { animation: cpm-in 0.5s ease-out both; animation-delay: calc(var(--caption-first-start) + 0.8s); }
      `}</style>

      {/* the picture setting and the headline */}
      <g fill="none" stroke={MARK} strokeWidth={8}>
        <rect x={1612} y={545} width={680} height={196} rx={24} />
        <rect x={612} y={1008} width={455} height={172} rx={24} />
      </g>
      <g stroke={MARK} strokeWidth={6}>
        <line x1={1500} y1={643} x2={1612} y2={643} />
        <line x1={560} y1={1094} x2={612} y2={1094} />
      </g>
      <Label x={1220} y={598} w={280} lines={["picture"]} />
      <Label x={180} y={1048} w={380} lines={["headline"]} />

      {/* your cover, among frames the platform picked */}
      <g className="cpm-first">
        <rect
          x={786}
          y={651}
          width={203}
          height={260}
          rx={22}
          fill="none"
          stroke={MARK}
          strokeWidth={10}
        />
        <line x1={560} y1={780} x2={786} y2={780} stroke={MARK} strokeWidth={6} />
        <Label x={180} y={735} w={380} lines={["your cover"]} />
      </g>
      <g className="cpm-first-2">
        <line x1={560} y1={530} x2={628} y2={548} stroke={MARK} strokeWidth={6} />
        <Label x={120} y={420} w={440} lines={["frames the", "platform picked"]} />
      </g>
    </svg>
  );
}
