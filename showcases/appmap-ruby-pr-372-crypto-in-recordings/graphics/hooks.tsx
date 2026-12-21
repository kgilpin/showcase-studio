/* The OpenSSL methods AppMap records, from lib/appmap/builtin_hooks/openssl.yml.
 * Before PR 372: PKey#sign, X509::Request#sign and #verify,
 * X509::Certificate#sign. The new ones arrive with the "new" caption. */
const GREEN = "#34d399";

const GROUPS = [
  {
    name: "OpenSSL::PKey::PKey",
    before: ["sign"],
    added: ["verify", "sign_raw", "verify_raw", "verify_recover", "encrypt", "decrypt", "derive"],
  },
  { name: "OpenSSL::PKey::RSA", before: [], added: ["sign_pss", "verify_pss"] },
  { name: "OpenSSL::X509::Request", before: ["sign", "verify"], added: [] },
  { name: "OpenSSL::X509::Certificate", before: ["sign"], added: ["verify"] },
  { name: "OpenSSL::X509::CRL", before: [], added: ["sign", "verify"] },
];

export default function Hooks() {
  return (
    <div className="hk" style={{ containerType: "size" }}>
      <style>{`
        .hk { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 3cqh 4cqw 0; box-sizing: border-box;
          font-size: min(2.3cqw, 3.5cqh); display: flex; flex-direction: column; gap: 1.4cqh; }
        .hk-row { display: flex; align-items: baseline; gap: 1.2cqw; flex-wrap: wrap; }
        .hk-name { font-family: ui-monospace, "SF Mono", Menlo, monospace; color: var(--muted-foreground);
          width: 16em; flex: none; font-size: .9em; }
        .hk-m { font-family: ui-monospace, "SF Mono", Menlo, monospace; padding: .15em .5em; border-radius: .4em;
          background: var(--secondary); border: 1px solid var(--border); font-size: .9em; }
        .hk-new { color: ${GREEN}; border-color: ${GREEN}; background: rgba(52,211,153,.1);
          animation: hk-in .5s ease-out both; animation-delay: var(--caption-new-start); }
        .hk-key { display: flex; gap: 2cqw; color: var(--muted-foreground); font-size: .8em; margin-bottom: 1cqh; }
        .hk-key .hk-m { font-size: 1em; }
        @keyframes hk-in { from { opacity: 0; transform: translateY(.3em); } to { opacity: 1; transform: none; } }
        @container (max-aspect-ratio: 1/1) {
          .hk { font-size: 3.2cqw; }
          .hk-name { width: 100%; }
        }
      `}</style>
      <div className="hk-key">
        <span>
          <span className="hk-m">method</span> recorded before
        </span>
        <span>
          <span className="hk-m hk-new">method</span> recorded now too
        </span>
      </div>
      {GROUPS.map((g) => (
        <div className="hk-row" key={g.name}>
          <span className="hk-name">{g.name}</span>
          {g.before.map((m) => (
            <span className="hk-m" key={m}>
              {m}
            </span>
          ))}
          {g.added.map((m) => (
            <span className="hk-m hk-new" key={m}>
              {m}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
