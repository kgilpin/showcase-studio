/* How a recorded value finds its formatter after PR 372
 * (lib/appmap/display_string.rb): walk the value's class ancestors,
 * nearest first, to the first registered name; the formatter describes
 * the value. The fallback row arrives with the "fallback" caption. */
const GREEN = "#34d399";
const RED = "#f87171";

const REGISTERED = [
  "File",
  "Net::HTTP",
  "Net::HTTPGenericRequest",
  "Digest::Instance",
  "OpenSSL::PKey::PKey",
  "OpenSSL::Digest",
  "OpenSSL::HMAC",
  "OpenSSL::Cipher",
];

export default function FormatterLookup() {
  return (
    <div className="fl" style={{ containerType: "size" }}>
      <style>{`
        .fl { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); display: flex; flex-direction: column; align-items: center;
          gap: 2.5cqh; padding-top: 4cqh; box-sizing: border-box; font-size: min(2.1cqw, 3.4cqh); }
        .fl-row { display: flex; align-items: center; gap: 1.6cqw; }
        .fl-box { background: var(--secondary); border: 1px solid var(--border); border-radius: 1.2cqw;
          padding: 1.6cqh 1.6cqw; white-space: nowrap; }
        .fl-h { color: var(--muted-foreground); font-size: .78em; margin-bottom: .5em; }
        .fl-code { font-family: ui-monospace, "SF Mono", Menlo, monospace; }
        .fl-arrow { color: var(--primary); font-size: 1.6em; font-weight: 700; }
        .fl-anc div { padding: .1em .4em; border-radius: .3em; }
        .fl-hit { color: ${GREEN}; background: rgba(52,211,153,.13); }
        .fl-miss { color: var(--muted-foreground); }
        .fl-out { color: ${GREEN}; }
        .fl-reg { color: var(--muted-foreground); font-size: .8em; white-space: normal; text-align: center; max-width: 88cqw; }
        .fl-reg span { font-family: ui-monospace, "SF Mono", Menlo, monospace; color: var(--foreground); }
        .fl-fail { border-color: ${RED}; animation: fl-in .5s ease-out both; animation-delay: var(--caption-fallback-start); }
        .fl-fail .fl-bad { color: ${RED}; text-decoration: line-through; }
        @keyframes fl-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .fl { font-size: 3.6cqw; }
          .fl-row { flex-direction: column; gap: 1.2cqh; }
          .fl-arrow { transform: rotate(90deg); }
        }
      `}</style>
      <div className="fl-row">
        <div className="fl-box">
          <div className="fl-h">recorded value</div>
          <div className="fl-code">an RSA key</div>
        </div>
        <div className="fl-arrow">→</div>
        <div className="fl-box fl-anc fl-code">
          <div className="fl-h" style={{ fontFamily: "var(--font-body)" }}>
            its ancestors, nearest first
          </div>
          <div className="fl-miss">OpenSSL::PKey::RSA</div>
          <div className="fl-hit">OpenSSL::PKey::PKey ✓</div>
        </div>
        <div className="fl-arrow">→</div>
        <div className="fl-box">
          <div className="fl-h">recorded as</div>
          <div className="fl-code fl-out">RSA[2048 bits, SHA256:…]</div>
        </div>
      </div>
      <div className="fl-reg">
        Registered by name:{" "}
        {REGISTERED.map((name, i) => (
          <span key={name}>
            {name}
            {i < REGISTERED.length - 1 ? " · " : ""}
          </span>
        ))}
      </div>
      <div className="fl-box fl-fail">
        Formatter fails → <span className="fl-code">"OpenSSL::PKey::RSA"</span>, never{" "}
        <span className="fl-code fl-bad">to_s</span>
      </div>
    </div>
  );
}
