/* What each kind of crypto value is recorded as, before and after PR 372.
 * Rows are the PR description's own before/after table. The fingerprint
 * note arrives with the "fingerprint" caption, the EC signing labels with
 * the "curve" caption. */
const RED = "#f87171";
const GREEN = "#34d399";

const ROWS = [
  {
    kind: "RSA key",
    before: "-----BEGIN RSA PRIVATE KEY-----…",
    bad: true,
    after: "RSA[2048 bits, SHA256:…]",
  },
  {
    kind: "EC key",
    before: "#<OpenSSL::PKey::EC:0x…>",
    bad: false,
    after: "EC[prime256v1, SHA256:…]",
  },
  {
    kind: "Ed25519 key",
    before: "#<OpenSSL::PKey::PKey:0x…>",
    bad: false,
    after: "PKey[ED25519, SHA256:…]",
  },
  { kind: "Digest", before: "e3b0c44298fc1c14…", bad: false, after: "SHA256[SHA256, e3b0c442...]" },
  { kind: "Cipher", before: "#<OpenSSL::Cipher:0x…>", bad: false, after: "Cipher[AES-256-GCM]" },
];

export default function KeyTable() {
  return (
    <div className="kt" style={{ containerType: "size" }}>
      <style>{`
        .kt { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 3cqh 3cqw 0; box-sizing: border-box;
          font-size: min(2.1cqw, 3.3cqh); display: flex; flex-direction: column; gap: 2cqh; }
        .kt table { border-collapse: separate; border-spacing: 0 .5cqh; width: 100%; }
        .kt th { text-align: left; color: var(--muted-foreground); font-weight: 600; font-size: .85em; padding: 0 1cqw; }
        .kt td { background: var(--secondary); padding: .9cqh 1cqw; }
        .kt td:first-child { border-radius: .8cqw 0 0 .8cqw; font-weight: 600; }
        .kt td:last-child { border-radius: 0 .8cqw .8cqw 0; }
        .kt-code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: .92em; }
        .kt-old { color: var(--muted-foreground); }
        .kt-bad { color: ${RED}; }
        .kt-new { color: ${GREEN}; }
        .kt-note { color: var(--muted-foreground); }
        .kt-note b { color: var(--foreground); font-weight: 600; }
        .kt-fp { animation: kt-in .5s ease-out both; animation-delay: var(--caption-fingerprint-start); }
        .kt-ec { animation: kt-in .5s ease-out both; animation-delay: var(--caption-curve-start); }
        .kt-ec .kt-code { color: ${GREEN}; }
        @keyframes kt-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .kt { font-size: 2.9cqw; }
        }
      `}</style>
      <table>
        <thead>
          <tr>
            <th></th>
            <th>recorded before</th>
            <th>recorded now</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.kind}>
              <td>{row.kind}</td>
              <td className={`kt-code ${row.bad ? "kt-bad" : "kt-old"}`}>{row.before}</td>
              <td className="kt-code kt-new">{row.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="kt-note kt-fp">
        <b>SHA256:…</b> is the SHA-256 of the public key: the same for a private key and its public
        half
      </div>
      <div className="kt-note kt-ec">
        <b>EC key + SHA-256 signs →</b>{" "}
        <span className="kt-code">
          crypto.algorithm.EC · crypto.curve.prime256v1 · crypto.algorithm.SHA256
        </span>
      </div>
    </div>
  );
}
