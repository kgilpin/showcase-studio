/* Four monthly prices of AI video tools, with no names: $35, $49, $50 and
 * $59. "+ credits" is stamped on each when the second caption starts
 * ("and then they charge credits for every redo").
 *
 * The prices are the ones on the site's /vs pages, checked 2026-12-13
 * (see meta.notes). Captures render with animations off, so the plain
 * style is the final state: every stamp showing. */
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

export default function PriceTags() {
  const prices = ["$35", "$49", "$50", "$59"];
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
        @keyframes pt-stamp {
          from { opacity: 0; transform: rotate(-8deg) scale(1.6); }
          to { opacity: 1; transform: rotate(-8deg) scale(1); }
        }
        .pt-stamp {
          animation: pt-stamp .35s cubic-bezier(.2,.8,.2,1) both;
          animation-delay: calc(var(--caption-credits-start, 0s) + var(--i) * .18s);
        }
      `}</style>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: "min(5cqw, 4cqh)",
            width: "min(84cqw, 110cqh)",
          }}
        >
          {prices.map((p, i) => (
            <div
              key={p}
              style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "min(6cqw, 4.5cqh) 0",
                borderRadius: "min(3cqw, 2.4cqh)",
                border: "1px solid var(--border)",
                background: "var(--card)",
              }}
            >
              <span
                style={{
                  fontSize: "min(14cqw, 10cqh)",
                  fontWeight: 800,
                  lineHeight: 1,
                  color: "var(--foreground)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {p}
              </span>
              <span
                style={{
                  marginTop: "min(1.2cqw, 1cqh)",
                  fontSize: "min(4.6cqw, 3.4cqh)",
                  color: "var(--support)",
                }}
              >
                a month
              </span>
              <span
                className="pt-stamp"
                style={
                  {
                    "--i": i,
                    marginTop: "min(2.6cqw, 2cqh)",
                    padding: "min(0.8cqw, 0.6cqh) min(2.4cqw, 1.8cqh)",
                    borderRadius: "min(1.4cqw, 1cqh)",
                    border: "min(0.6cqw, 0.45cqh) solid #f87171",
                    color: "#f87171",
                    fontSize: "min(5cqw, 3.8cqh)",
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    transform: "rotate(-8deg)",
                  } as React.CSSProperties
                }
              >
                + credits
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
