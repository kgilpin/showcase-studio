/* The receipt for an AI video tool, with no name: the Claude subscription
 * the viewer already pays, the tool's $59 a month, and a 30-second first
 * cut and two redos at 300 credits each (ngram's numbers, from the site's
 * /vs/ngram page). The credit lines print one by one; the total lands
 * when "But you already pay for Claude" starts.
 *
 * receipt-once.tsx is the same receipt for Showcase Studio: keep the two
 * laid out alike. Captures render with animations off, so the plain
 * style is the final state: every line printed. */
/* The graphic fills the frame, but its content stays in .safe-box: above
 * the captions, and in the tall TikTok frame clear of TikTok's buttons
 * down the right side and the edge a tall phone crops on the left. */
const OUTER: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  containerType: "size",
  background: "var(--gradient-stage)",
};
const SAFE = `
  .safe-box { inset: 2cqh 4cqw 22cqh 4cqw; }
  @container (orientation: portrait) { .safe-box { inset: 18cqh 16cqw 22cqh 5cqw; } }
`;

export default function ReceiptTwice() {
  const mono = "ui-monospace, Menlo, monospace";
  const lines: [string, string, boolean][] = [
    ["Claude subscription", "already paid", false],
    ["AI video tool", "$59 / mo", false],
    ["First cut (30 s)", "300 credits", true],
    ["Redo", "300 credits", true],
    ["Redo", "300 credits", true],
  ];
  let printed = 0;
  return (
    <div style={OUTER}>
      <style>{SAFE}</style>
      <div
        className="safe-box"
        style={{
          position: "absolute",
          containerType: "size",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <style>{`
        @keyframes rt-print { from { opacity: 0; transform: translateY(-0.6cqh); } to { opacity: 1; transform: none; } }
        .rt-line { animation: rt-print .3s ease-out both; animation-delay: calc(0.5s + var(--n) * 0.45s); }
        .rt-total { animation: rt-print .4s ease-out both; animation-delay: var(--caption-claude-start, 0s); }
      `}</style>
        <div
          style={{
            width: "min(94cqw, 110cqh)",
            padding: "min(6cqw, 5cqh) min(6cqw, 5cqh) min(7cqw, 6cqh)",
            background: "#f5f1e8",
            color: "#1f1d1a",
            fontFamily: mono,
            fontSize: "min(3.9cqw, 3.3cqh)",
            lineHeight: 1.3,
            borderRadius: "min(1cqw, 0.8cqh)",
            boxShadow: "0 1.5cqh 4cqh rgb(0 0 0 / 0.35)",
            transform: "rotate(-1.5deg)",
          }}
        >
          <div
            style={{
              textAlign: "center",
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              paddingBottom: "min(3cqw, 2.4cqh)",
              borderBottom: "0.3cqh dashed #8a8478",
            }}
          >
            AI video tool
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "min(2.4cqw, 2cqh)",
              padding: "min(3.4cqw, 2.8cqh) 0",
            }}
          >
            {lines.map(([what, cost, credits], i) => (
              <div
                key={i}
                className={credits ? "rt-line" : undefined}
                style={
                  {
                    "--n": credits ? printed++ : 0,
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "2cqw",
                  } as React.CSSProperties
                }
              >
                <span>{what}</span>
                <span style={{ fontWeight: 700, color: credits ? "#c0392b" : undefined }}>
                  {cost}
                </span>
              </div>
            ))}
          </div>
          <div
            className="rt-total"
            style={{
              display: "flex",
              justifyContent: "space-between",
              paddingTop: "min(3cqw, 2.4cqh)",
              borderTop: "0.3cqh dashed #8a8478",
              fontWeight: 800,
              fontSize: "1.15em",
            }}
          >
            <span>You pay for AI</span>
            <span style={{ color: "#c0392b" }}>twice</span>
          </div>
        </div>
      </div>
    </div>
  );
}
