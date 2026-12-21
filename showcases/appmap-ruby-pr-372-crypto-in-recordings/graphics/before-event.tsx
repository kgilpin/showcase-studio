/* The test_key_sign call event as recorded before PR 372. The PEM value is
 * the one in the PR's before/after table; the digest value is the old
 * test expectation (test/expectations/openssl_test_key_sign2.json).
 * The PEM row shows from the first frame; the digest mark waits for the
 * "digest" caption. The bottom of the 4:3 box is left for captions. */
const RED = "#f87171";

export default function BeforeEvent() {
  return (
    <div className="bev" style={{ containerType: "size" }}>
      <style>{`
        .bev { width: 100%; height: 100%; background: var(--card); display: flex;
          align-items: flex-start; justify-content: center; font-family: ui-monospace, "SF Mono", Menlo, monospace; }
        .bev-card { margin-top: 3cqh; width: 92cqw; padding: 2.5cqh 3cqw; border-radius: 1.5cqw;
          background: var(--secondary); border: 1px solid var(--border);
          font-size: min(2.3cqw, 3.4cqh); line-height: 1.5; color: var(--foreground); }
        .bev-head { font-family: var(--font-body); color: var(--muted-foreground);
          font-size: min(2cqw, 3cqh); margin-bottom: 1cqh; }
        .bev-k { color: var(--muted-foreground); }
        .bev-bad { color: ${RED}; background: rgba(248,113,113,.14); border-radius: .4em; padding: 0 .3em; }
        .bev-tag { font-family: var(--font-body); font-weight: 700; color: ${RED};
          font-size: min(1.9cqw, 2.9cqh); margin-left: 1em; }
        .bev-digest { animation: bev-in .5s ease-out both; animation-delay: var(--caption-digest-start); }
        @keyframes bev-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .bev-card { font-size: 3.4cqw; }
          .bev-head, .bev-tag { font-size: 3cqw; }
        }
      `}</style>
      <div className="bev-card">
        <div className="bev-head">appmap.json · OpenSSL::PKey::PKey#sign · before</div>
        <div>
          <span className="bev-k">"receiver": {"{"}</span>
        </div>
        <div>
          &nbsp;&nbsp;<span className="bev-k">"class":</span> "OpenSSL::PKey::RSA",
        </div>
        <div>
          &nbsp;&nbsp;<span className="bev-k">"value":</span>{" "}
          <span className="bev-bad">"-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIB…"</span>
          <span className="bev-tag">private key</span>
        </div>
        <div>
          &nbsp;&nbsp;<span className="bev-k">"labels":</span> <span className="bev-k">none</span>
        </div>
        <div>
          <span className="bev-k">{"},"}</span>
        </div>
        <div>
          <span className="bev-k">"parameters": [{"{"}</span>
        </div>
        <div>
          &nbsp;&nbsp;<span className="bev-k">"class":</span> "OpenSSL::Digest::SHA256",
        </div>
        <div>
          &nbsp;&nbsp;<span className="bev-k">"value":</span>{" "}
          <span className="bev-digest bev-bad">"e3b0c44298fc1c14…b855"</span>
          <span className="bev-digest bev-tag">hash of nothing</span>
        </div>
        <div>
          <span className="bev-k">{"}, …]"}</span>
        </div>
      </div>
    </div>
  );
}
