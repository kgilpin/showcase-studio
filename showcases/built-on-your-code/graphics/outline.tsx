// Point 1, how: before anything is built, the jump gates video is an
// outline. Above it is what was learned from the code. One fact is
// wrong, and the user fixes it when the caption with id "fix" starts.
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
.boc-old {
  text-decoration: line-through;
  color: #8b8d98;
  animation: boc-strike 0.3s ease-out both;
  animation-delay: var(--caption-fix-start);
}
@keyframes boc-strike {
  from { text-decoration-color: transparent; color: #e8e8ea; }
  to { text-decoration-color: currentColor; color: #8b8d98; }
}
.boc-fix {
  animation: boc-appear 0.4s ease-out both;
  animation-delay: calc(var(--caption-fix-start) + 0.3s);
}
`;

export default function Outline() {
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
          <div className="boc-ln boc-dim">what it learned from src/</div>
          <div className="boc-ln">{"  Jump gates link two star systems."}</div>
          <div className="boc-ln">
            {"  A jump takes "}
            <span className="boc-old">one turn</span>
            <span className="boc-fix">{" no time."}</span>
            <b className="boc-tag boc-fix">your fix</b>
          </div>
          <div className="boc-ln boc-dim">outline</div>
          <div className="boc-ln">{"  1  Making a jump"}</div>
          <div className="boc-ln">{"  2  Where gates are built"}</div>
        </div>
      </div>
    </div>
  );
}
