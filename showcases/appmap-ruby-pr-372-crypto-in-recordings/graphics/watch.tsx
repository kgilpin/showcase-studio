/* What a reviewer should look at closely in PR 372, from its description:
 * Ruby 3.0 (openssl gem 2.2), the calls left unhooked, and the refactor.
 * Each item arrives with its caption. */
const AMBER = "#fbbf24";

const ITEMS = [
  { cls: "wt-a", head: "Ruby 3.0", body: "Ships openssl gem 2.2. No public_to_der, so keys have no fingerprint. encrypt, decrypt, derive, sign_raw don't exist yet. Tested in CI only (author ran Ruby 3.4)." },
  { cls: "wt-b", head: "Not recorded", body: "Plain hashing and HMAC: Digest::SHA256.hexdigest, OpenSSL::HMAC. AppMap hashes too, so it would be noise. A separate issue." },
  { cls: "wt-c", head: "Moved, not changed", body: "File and Net::HTTP descriptions now live in their own formatters. Same output." },
];

export default function Watch() {
  return (
    <div className="wt" style={{ containerType: "size" }}>
      <style>{`
        .wt { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 4cqh 5cqw 0; box-sizing: border-box;
          font-size: min(2.4cqw, 3.6cqh); display: flex; flex-direction: column; gap: 2.4cqh; }
        .wt-item { display: flex; gap: 2cqw; align-items: flex-start; background: var(--secondary);
          border-left: .5cqw solid ${AMBER}; border-radius: 1cqw; padding: 1.8cqh 2cqw; }
        .wt-head { color: ${AMBER}; font-weight: 700; width: 9em; flex: none; }
        .wt-body { color: var(--foreground); line-height: 1.4; }
        .wt-b { animation: wt-in .5s ease-out both; animation-delay: var(--caption-hashing-start); }
        .wt-c { animation: wt-in .5s ease-out both; animation-delay: var(--caption-moved-start); }
        @keyframes wt-in { from { opacity: 0; transform: translateY(.3em); } to { opacity: 1; transform: none; } }
        @container (max-aspect-ratio: 1/1) {
          .wt { font-size: 3.4cqw; }
          .wt-item { flex-direction: column; gap: .5em; }
        }
      `}</style>
      {ITEMS.map((item) => (
        <div className={`wt-item ${item.cls}`} key={item.head}>
          <div className="wt-head">{item.head}</div>
          <div className="wt-body">{item.body}</div>
        </div>
      ))}
    </div>
  );
}
