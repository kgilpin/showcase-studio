/* How a reviewer checks PR 372: the test and the two new specs it names
 * in its Testing section, and the one-line assertion added to
 * test/openssl_test.rb. The assertion and its result arrive with the
 * "assert" caption. */
const RED = "#f87171";
const GREEN = "#34d399";

export default function CheckTest() {
  return (
    <div className="ct" style={{ containerType: "size" }}>
      <style>{`
        .ct { width: 100%; height: 100%; background: var(--card); color: var(--foreground);
          font-family: ui-monospace, "SF Mono", Menlo, monospace; padding: 3cqh 4cqw 0; box-sizing: border-box;
          font-size: min(2.2cqw, 3.3cqh); display: flex; flex-direction: column; gap: 1.8cqh; }
        .ct-box { background: var(--secondary); border: 1px solid var(--border); border-radius: 1.2cqw;
          padding: 1.8cqh 2cqw; line-height: 1.6; }
        .ct-h { font-family: var(--font-body); color: var(--muted-foreground); font-size: .85em; margin-bottom: .6em; }
        .ct-p { color: var(--primary); }
        .ct-add { color: ${GREEN}; }
        .ct-later { animation: ct-in .5s ease-out both; animation-delay: var(--caption-assert-start); }
        .ct-res { display: flex; gap: 2cqw; font-family: var(--font-body); font-weight: 600; }
        .ct-res span { padding: .4em .9em; border-radius: .5em; }
        .ct-fail { color: ${RED}; background: rgba(248,113,113,.13); }
        .ct-pass { color: ${GREEN}; background: rgba(52,211,153,.13); }
        @keyframes ct-in { from { opacity: 0; } to { opacity: 1; } }
        @container (max-aspect-ratio: 1/1) {
          .ct { font-size: 3cqw; }
          .ct-res { flex-direction: column; gap: 1cqh; }
        }
      `}</style>
      <div className="ct-box">
        <div className="ct-h">in appmap-ruby, on the PR's branch</div>
        <div>
          <span className="ct-p">$</span> bundle exec rake compile
        </div>
        <div>
          <span className="ct-p">$</span> bundle exec rspec spec/display_string_spec.rb \
        </div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;spec/handler/open_ssl_handler_spec.rb</div>
        <div>
          <span className="ct-p">$</span> bundle exec ruby -Ilib -Itest test/openssl_test.rb
        </div>
      </div>
      <div className="ct-box ct-later">
        <div className="ct-h">test/openssl_test.rb · test_key_sign</div>
        <div className="ct-add">+ refute_includes File.read(appmap_file), 'PRIVATE KEY',</div>
        <div className="ct-add">+&nbsp;&nbsp;&nbsp;&nbsp;'appmap contains a private key'</div>
      </div>
      <div className="ct-res ct-later">
        <span className="ct-fail">✗ fails on master</span>
        <span className="ct-pass">✓ passes on this branch</span>
      </div>
    </div>
  );
}
