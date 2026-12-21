/* The general approach PR 372 shows, for any agent that records values:
 * a value goes out through the language's default string unless a
 * formatter for its type describes it instead. The three rules arrive
 * with the "rules" caption. */
const RED = "#f87171";
const GREEN = "#34d399";

const RULES = [
  {
    n: "1",
    head: "Find a formatter by type",
    body: "registered by class name, looked up through the value's ancestors",
  },
  {
    n: "2",
    head: "Describe, don't dump",
    body: "algorithm, size or curve, and a fingerprint of the public key",
  },
  {
    n: "3",
    head: "Never fall back",
    body: "a formatter that fails records the class name, not the default string",
  },
];

export default function GeneralRules() {
  return (
    <div className="gr" style={{ containerType: "size" }}>
      <style>{`
        .gr { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 3cqh 4cqw 0; box-sizing: border-box;
          font-size: min(2.3cqw, 3.5cqh); display: flex; flex-direction: column; gap: 2.4cqh; }
        .gr-flow { display: flex; align-items: center; gap: 1.4cqw; justify-content: center; }
        .gr-box { background: var(--secondary); border: 1px solid var(--border); border-radius: 1cqw; padding: 1.2cqh 1.4cqw; }
        .gr-code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: .9em; }
        .gr-arrow { color: var(--muted-foreground); font-weight: 700; }
        .gr-bad { color: ${RED}; border-color: ${RED}; }
        .gr-rules { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.6cqw;
          animation: gr-in .6s ease-out both; animation-delay: var(--caption-rules-start); }
        .gr-rule { background: var(--secondary); border-top: .5cqh solid ${GREEN}; border-radius: 1cqw; padding: 1.6cqh 1.4cqw; }
        .gr-n { color: ${GREEN}; font-weight: 800; font-size: 1.4em; }
        .gr-h { font-weight: 700; margin: .3em 0; }
        .gr-b { color: var(--muted-foreground); font-size: .85em; line-height: 1.35; }
        @keyframes gr-in { from { opacity: 0; transform: translateY(.4em); } to { opacity: 1; transform: none; } }
        @container (max-aspect-ratio: 1/1) {
          .gr { font-size: 3.3cqw; }
          .gr-flow { flex-direction: column; }
          .gr-arrow { transform: rotate(90deg); }
          .gr-rules { grid-template-columns: 1fr; gap: 1.4cqh; }
        }
      `}</style>
      <div className="gr-flow">
        <div className="gr-box">a key, passed to any method</div>
        <div className="gr-arrow">→</div>
        <div className="gr-box gr-code">to_s · repr · toString · inspect</div>
        <div className="gr-arrow">→</div>
        <div className="gr-box gr-bad">the secret, in the recording</div>
      </div>
      <div className="gr-rules">
        {RULES.map((r) => (
          <div className="gr-rule" key={r.n}>
            <div className="gr-n">{r.n}</div>
            <div className="gr-h">{r.head}</div>
            <div className="gr-b">{r.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
