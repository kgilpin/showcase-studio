// Point 3, how: going back is a request, drawn like the prompt in
// feature-change.tsx. When the caption with id "kept" starts, a new
// change lands on top of the saved changes, and the newer version
// under it is marked as still there.
const css = `
.boc-stage {
  container-type: size;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 20cqh;
  box-sizing: border-box;
}
.boc-win {
  width: 92cqw;
  background: #14151a;
  border-radius: 2.2cqw;
  box-shadow: 0 2cqw 6cqw rgba(0, 0, 0, 0.35);
  font-size: min(3.5cqw, 5.2cqh);
  overflow: hidden;
}
.boc-bar {
  display: flex;
  align-items: center;
  gap: 0.5em;
  padding: 0.7em 1em;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  color: #8b8d98;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8em;
}
.boc-bar i {
  width: 0.7em;
  height: 0.7em;
  border-radius: 50%;
  background: #3a3c46;
}
.boc-bar span { margin-left: 0.6em; }
.boc-body {
  padding: 1em 1.3em 1.2em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #e8e8ea;
  line-height: 1.75;
  white-space: pre;
}
.boc-ln { display: flex; align-items: center; }
.boc-dim { color: #8b8d98; }
.boc-ask {
  margin-bottom: 0.9em;
  padding: 0.35em 0.8em;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 0.5em;
}
.boc-ask .boc-caret { color: var(--primary, #f5d547); }
.boc-tag {
  margin-left: 1.2em;
  padding: 0.15em 0.7em;
  border-radius: 1em;
  background: var(--primary, #f5d547);
  color: var(--primary-foreground, #14151a);
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.72em;
  font-weight: 700;
  line-height: 1.5;
}
@keyframes boc-appear {
  from { opacity: 0; transform: translateX(-0.6em); }
  to { opacity: 1; transform: none; }
}
.boc-key { display: inline-block; width: 5.2em; color: #8b8d98; }
.boc-who { margin-left: auto; padding-left: 1.2em; color: #8b8d98; font-size: 0.82em; }
.boc-dot { color: var(--primary, #f5d547); margin-right: 0.7em; }
.boc-restored {
  animation: boc-appear 0.4s ease-out both;
  animation-delay: var(--caption-kept-start);
}
.boc-kept {
  animation: boc-appear 0.4s ease-out both;
  animation-delay: calc(var(--caption-kept-start) + 1.6s);
}
`;

export default function GoBack() {
  return (
    <div className="boc-stage">
      <style>{css}</style>
      <div className="boc-win">
        <div className="boc-bar">
          <i />
          <i />
          <i />
          <span>your-app</span>
        </div>
        <div className="boc-body">
          <div className="boc-ask">
            <div className="boc-ln">
              <span className="boc-caret">{"> "}</span>Go back to the first cut.
            </div>
          </div>
          <div className="boc-ln boc-dim">showcases/jump-gates · saved to git</div>
          <div className="boc-ln boc-restored">
            <span className="boc-dot">●</span>restored first cut
            <b className="boc-tag">new</b>
          </div>
          <div className="boc-ln">
            <span className="boc-dot">●</span>jump gates cost fuel
            <b className="boc-tag boc-kept">still here</b>
          </div>
          <div className="boc-ln">
            <span className="boc-dot">●</span>shorter title
          </div>
          <div className="boc-ln">
            <span className="boc-dot">●</span>first cut
          </div>
        </div>
      </div>
    </div>
  );
}
