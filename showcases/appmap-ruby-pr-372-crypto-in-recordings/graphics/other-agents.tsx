/* The same fingerprint in each language: the standard call that returns
 * the public key as DER SubjectPublicKeyInfo, the bytes Ruby's
 * PKey#public_to_der returns. Hash those with SHA-256 and every agent
 * gets the same fingerprint for the same key. These are the languages'
 * own crypto APIs, not code in any AppMap agent. The test row arrives
 * with the "test" caption, the PEM-string limit with "strings". */
const GREEN = "#34d399";
const AMBER = "#fbbf24";

const LANGS = [
  { lang: "Ruby", call: "key.public_to_der" },
  {
    lang: "Python",
    call: "key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)",
  },
  { lang: "Node", call: "crypto.createPublicKey(key).export({ type: 'spki', format: 'der' })" },
  { lang: "Java", call: "publicKey.getEncoded()" },
];

export default function OtherAgents() {
  return (
    <div className="oa" style={{ containerType: "size" }}>
      <style>{`
        .oa { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 3cqh 4cqw 0; box-sizing: border-box;
          font-size: min(1.9cqw, 2.9cqh); display: flex; flex-direction: column; gap: 1.1cqh; }
        .oa-h { color: var(--muted-foreground); font-size: .9em; }
        .oa-h b { color: var(--foreground); }
        .oa-row { display: flex; gap: 1.6cqw; align-items: baseline; background: var(--secondary);
          border-radius: .8cqw; padding: .6cqh 1.4cqw; }
        .oa-lang { font-weight: 700; width: 4.5em; flex: none; }
        .oa-code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: .9em; color: ${GREEN}; }
        .oa-note { display: flex; gap: 1.2cqw; align-items: baseline; padding: 1cqh 1.4cqw; border-radius: .8cqw;
          background: var(--secondary); }
        .oa-tag { font-weight: 700; flex: none; }
        .oa-test { border-left: .5cqw solid ${GREEN}; animation: oa-in .5s ease-out both; animation-delay: var(--caption-test-start); }
        .oa-test .oa-tag { color: ${GREEN}; }
        .oa-str { border-left: .5cqw solid ${AMBER}; animation: oa-in .5s ease-out both; animation-delay: var(--caption-strings-start); }
        .oa-str .oa-tag { color: ${AMBER}; }
        @keyframes oa-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .oa { font-size: 3cqw; }
          .oa-row, .oa-note { flex-direction: column; gap: .3em; }
        }
      `}</style>
      <div className="oa-h">
        Public key as DER SubjectPublicKeyInfo → <b>SHA-256</b> → the same fingerprint everywhere
      </div>
      {LANGS.map((l) => (
        <div className="oa-row" key={l.lang}>
          <span className="oa-lang">{l.lang}</span>
          <span className="oa-code">{l.call}</span>
        </div>
      ))}
      <div className="oa-note oa-test">
        <span className="oa-tag">Same test</span>
        <span>record code that uses a key; fail if the recording contains "PRIVATE KEY"</span>
      </div>
      <div className="oa-note oa-str">
        <span className="oa-tag">Limit</span>
        <span>a key held as a PEM string is just a string: check the text too</span>
      </div>
    </div>
  );
}
