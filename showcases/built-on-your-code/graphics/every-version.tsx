/* Point 3, every version saved: the changes saved to git for the jump
 * gates video, newest first, each with who made it. When the caption
 * with id "back" starts, your request to go back to the first cut
 * appears, and the first cut comes back on top as a new change, with an
 * arrow from the original; the change under it is marked still here, so
 * nothing is lost. Drawn wide (1500x1000) for the 4:3 video; the bottom
 * fifth is left for the caption. CSS animation only; the saved changes
 * are there from the start, and the resting state is the whole picture. */

function Row({
  y,
  what,
  who,
  hot,
  cls,
}: {
  y: number;
  what: string;
  who: string;
  hot?: boolean;
  cls?: string;
}) {
  return (
    <g className={cls}>
      <rect
        x={70}
        y={y}
        width={800}
        height={110}
        rx={22}
        fill="var(--muted)"
        stroke={hot ? "var(--primary)" : "var(--border)"}
        strokeWidth={hot ? 5 : 2}
      />
      <circle cx={122} cy={y + 55} r={14} fill={hot ? "var(--primary)" : "var(--support)"} />
      <text x={160} y={y + 50} fill="var(--foreground)" fontSize={38} fontWeight={700}>
        {what}
      </text>
      <text x={160} y={y + 90} fill="var(--support)" fontSize={28}>
        {who}
      </text>
    </g>
  );
}

export default function EveryVersion() {
  return (
    <div className="h-full w-full" style={{ background: "var(--card)" }}>
      <style>{`
        @keyframes ev-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes ev-drop { from { opacity: 0; transform: translateY(-16px); } to { opacity: 1; transform: none; } }
        .ev-ask { animation: ev-in 0.45s ease-out both; animation-delay: var(--caption-back-start); }
        .ev-new { animation: ev-drop 0.5s ease-out both; animation-delay: calc(var(--caption-back-start) + 0.9s); }
        .ev-kept { animation: ev-in 0.45s ease-out both; animation-delay: calc(var(--caption-back-start) + 1.6s); }
      `}</style>
      <svg
        viewBox="0 0 1500 1000"
        className="h-full w-full"
        style={{ fontFamily: "var(--font-body)" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <marker
            id="ev-head"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M0 0 L10 5 L0 10 z" fill="var(--primary)" />
          </marker>
        </defs>

        <text x={70} y={70} fill="var(--support)" fontSize={30}>
          saved to git · newest first
        </text>

        {/* the first cut, back on top as a new change */}
        <Row cls="ev-new" y={100} what="first cut, back again" who="your AI agent · just now" hot />

        <line x1={96} y1={230} x2={96} y2={520} stroke="var(--border)" strokeWidth={4} />
        <Row y={240} what="jump gates cost fuel" who="your AI agent" />
        <Row y={380} what="shorter title" who="you, in the studio" />
        <Row y={520} what="first cut" who="your AI agent" />

        <g className="ev-kept">
          <rect
            x={700}
            y={270}
            width={150}
            height={48}
            rx={24}
            fill="#34d399"
            fillOpacity={0.18}
            stroke="#34d399"
            strokeWidth={3}
          />
          <text
            x={775}
            y={294}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#34d399"
            fontSize={26}
            fontWeight={800}
          >
            still here
          </text>
        </g>

        {/* the request, and the arrow from the original first cut */}
        <g className="ev-ask">
          <text x={960} y={280} fill="var(--support)" fontSize={30}>
            you
          </text>
          <rect x={950} y={300} width={490} height={180} rx={40} fill="var(--primary)" />
          <text x={990} y={376} fill="var(--primary-foreground)" fontSize={40} fontWeight={600}>
            Go back to
          </text>
          <text x={990} y={428} fill="var(--primary-foreground)" fontSize={40} fontWeight={600}>
            the first cut.
          </text>
        </g>
        <path
          className="ev-new"
          d="M880 575 C 960 575, 960 155, 885 155"
          fill="none"
          stroke="var(--primary)"
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray="14 10"
          markerEnd="url(#ev-head)"
        />
      </svg>
    </div>
  );
}
