/* The same test_key_sign call event, recorded after PR 372: the same card
 * as before-event.tsx, with the changed lines in green. The digest value
 * and the labels are the PR's new test expectation
 * (test/expectations/openssl_test_key_sign2.json); the key's format is
 * the one in the PR description (the fingerprint itself isn't in the
 * expectation, so it is drawn as "…"). Labels arrive with the "labels"
 * caption. */
const GREEN = "#34d399";

export default function AfterEvent() {
  return (
    <div className="aev" style={{ containerType: "size" }}>
      <style>{`
        .aev { width: 100%; height: 100%; background: var(--card); display: flex;
          align-items: flex-start; justify-content: center; font-family: ui-monospace, "SF Mono", Menlo, monospace; }
        .aev-card { margin-top: 3cqh; width: 92cqw; padding: 2.5cqh 3cqw; border-radius: 1.5cqw;
          background: var(--secondary); border: 1px solid var(--border);
          font-size: min(2.3cqw, 3.4cqh); line-height: 1.5; color: var(--foreground); }
        .aev-head { font-family: var(--font-body); color: var(--muted-foreground);
          font-size: min(2cqw, 3cqh); margin-bottom: 1cqh; }
        .aev-k { color: var(--muted-foreground); }
        .aev-good { color: ${GREEN}; background: rgba(52,211,153,.13); border-radius: .4em; padding: 0 .3em; }
        .aev-labels { animation: aev-in .5s ease-out both; animation-delay: var(--caption-labels-start); }
        @keyframes aev-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .aev-card { font-size: 3.4cqw; }
          .aev-head { font-size: 3cqw; }
        }
      `}</style>
      <div className="aev-card">
        <div className="aev-head">appmap.json · OpenSSL::PKey::PKey#sign · after</div>
        <div>
          <span className="aev-k">"receiver": {"{"}</span>
        </div>
        <div>
          &nbsp;&nbsp;<span className="aev-k">"class":</span> "OpenSSL::PKey::RSA",
        </div>
        <div>
          &nbsp;&nbsp;<span className="aev-k">"value":</span>{" "}
          <span className="aev-good">"OpenSSL::PKey::RSA[2048 bits, SHA256:…]"</span>
        </div>
        <div className="aev-labels">
          &nbsp;&nbsp;<span className="aev-k">"labels":</span>{" "}
          <span className="aev-good">
            crypto.algorithm.RSA, crypto.key_size.2048, crypto.algorithm.SHA256
          </span>
        </div>
        <div>
          <span className="aev-k">{"},"}</span>
        </div>
        <div>
          <span className="aev-k">"parameters": [{"{"}</span>
        </div>
        <div>
          &nbsp;&nbsp;<span className="aev-k">"class":</span> "OpenSSL::Digest::SHA256",
        </div>
        <div>
          &nbsp;&nbsp;<span className="aev-k">"value":</span>{" "}
          <span className="aev-good">"OpenSSL::Digest::SHA256[SHA256, e3b0c442...]"</span>
        </div>
        <div>
          <span className="aev-k">{"}, …]"}</span>
        </div>
      </div>
    </div>
  );
}
