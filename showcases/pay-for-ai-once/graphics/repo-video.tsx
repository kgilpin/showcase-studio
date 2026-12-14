/* The video lives in the repo: a file tree with a showcases folder beside
 * src, then a request to Claude to update the video for a new settings
 * screen, and the video's five scenes with two marked "updated". The
 * request and the marks appear when "When the app changes" starts.
 *
 * Captures render with animations off, so the plain style is the final
 * state: request sent, two scenes updated. */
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

export default function RepoVideo() {
  const mono = "ui-monospace, Menlo, monospace";
  const tree: [string, boolean][] = [
    ["my-app/", false],
    ["├─ src/", false],
    ["├─ showcases/", true],
    ["│  └─ promo/", true],
    ["│     ├─ showcase.yaml", true],
    ["│     └─ assets/", true],
    ["└─ package.json", false],
  ];
  const scenes = [false, true, false, true, false];
  return (
    <div style={OUTER}>
      <style>{SAFE}</style>
      <div
        className="safe-box"
        style={{
          position: "absolute",
          containerType: "size",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "min(5cqw, 4cqh)",
        }}
      >
        <style>{`
        @keyframes rv-in { from { opacity: 0; transform: translateY(1cqh); } to { opacity: 1; transform: none; } }
        @keyframes rv-pop { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: none; } }
        .rv-ask { animation: rv-in .4s ease-out both; animation-delay: var(--caption-update-start, 0s); }
        .rv-scenes { animation: rv-in .4s ease-out both; animation-delay: calc(var(--caption-update-start, 0s) + .6s); }
        .rv-mark { animation: rv-pop .3s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--caption-update-start, 0s) + 1.4s + var(--i) * .3s); }
      `}</style>

        {/* The repo. */}
        <div
          style={{
            padding: "min(4cqw, 3cqh) min(6cqw, 4.5cqh)",
            borderRadius: "min(2.4cqw, 1.8cqh)",
            border: "1px solid var(--border)",
            background: "var(--card)",
            fontFamily: mono,
            fontSize: "min(4.6cqw, 3.4cqh)",
            lineHeight: 1.5,
            whiteSpace: "pre",
          }}
        >
          {tree.map(([line, video]) => (
            <div
              key={line}
              style={{
                color: video ? "var(--primary)" : "var(--support)",
                fontWeight: video ? 700 : 400,
              }}
            >
              {line}
            </div>
          ))}
        </div>

        {/* The request. */}
        <div
          className="rv-ask"
          style={{
            maxWidth: "min(80cqw, 100cqh)",
            padding: "min(2.4cqw, 1.8cqh) min(3.6cqw, 2.7cqh)",
            borderRadius: "min(3cqw, 2.2cqh)",
            background: "var(--secondary, var(--border))",
            color: "var(--foreground)",
            fontSize: "min(4.4cqw, 3.3cqh)",
          }}
        >
          Update the video for the new settings screen
        </div>

        {/* The video's scenes, two updated. */}
        <div className="rv-scenes" style={{ display: "flex", gap: "min(2.4cqw, 1.8cqh)" }}>
          {scenes.map((updated, i) => (
            <div
              key={i}
              style={{
                position: "relative",
                width: "min(12cqw, 9cqh)",
                aspectRatio: "9 / 16",
                borderRadius: "min(1.6cqw, 1.2cqh)",
                border: updated
                  ? "min(0.6cqw, 0.45cqh) solid var(--primary)"
                  : "1px solid var(--border)",
                background: "var(--card)",
              }}
            >
              {updated && (
                <span
                  className="rv-mark"
                  style={
                    {
                      "--i": i === 1 ? 0 : 1,
                      position: "absolute",
                      top: "-1.6cqh",
                      right: "-1.6cqh",
                      width: "min(6cqw, 4.5cqh)",
                      height: "min(6cqw, 4.5cqh)",
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "var(--primary)",
                      color: "var(--primary-foreground, white)",
                      fontSize: "min(4cqw, 3cqh)",
                      fontWeight: 800,
                    } as React.CSSProperties
                  }
                >
                  ✓
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
