// Point 2: a plain prompt asking for a scene about jump gates, and the
// scenes in showcase.yaml. The new scene's line appears when the caption
// with id "added" starts.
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
.boc-new { color: #7ee787; }
@keyframes boc-appear {
  from { opacity: 0; transform: translateX(-0.6em); }
  to { opacity: 1; transform: none; }
}
.boc-added {
  animation: boc-appear 0.4s ease-out both;
  animation-delay: var(--caption-added-start);
}
`;

export default function NewScene() {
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
          <div className="boc-ln boc-ask">
            <span className="boc-caret">{"> "}</span>Add a scene about jump gates
          </div>
          <div className="boc-ln boc-dim">showcases/launch/showcase.yaml</div>
          <div className="boc-ln">{"    scene: intro"}</div>
          <div className="boc-ln">{"    scene: fleets"}</div>
          <div className="boc-ln">{"    scene: trade"}</div>
          <div className="boc-ln boc-new boc-added">{"  + scene: jump-gates"}</div>
        </div>
      </div>
    </div>
  );
}
