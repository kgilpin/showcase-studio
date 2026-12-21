/* What a reviewer should look at closely in PR 372, from its description:
 * Ruby 3.0 (openssl gem 2.2), the calls left unhooked, and the refactor.
 * Each item arrives with its caption. */
const AMBER = "#fbbf24";

const ITEMS = [
  {
    cls: "wt-a",
    head: "Ruby 3.0",
    body: "Released 2020, unsupported since 2024. Its openssl gem (2.2) has no fingerprint, and no encrypt, decrypt, derive or sign_raw. CI only.",
  },
  {
    cls: "wt-b",
    head: "Not recorded",
    body: "Digest and HMAC hashing. AppMap hashes too, so it would be noise.",
  },
  {
    cls: "wt-c",
    head: "Moved, not changed",
    body: "File and Net::HTTP descriptions are formatters now. Same output.",
  },
];

export default function Watch() {
  return (
    <div className="wt" style={{ containerType: "size" }}>
      <style>{`
        .wt { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: var(--font-body); padding: 4cqh 5cqw 0; box-sizing: border-box;
          font-size: min(2.2cqw, 3.3cqh); display: flex; flex-direction: column; gap: 1.6cqh; }
        .wt-item { display: flex; gap: 2cqw; align-items: flex-start; background: var(--secondary);
          border-left: .5cqw solid ${AMBER}; border-radius: 1cqw; padding: 1.3cqh 2cqw; }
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
