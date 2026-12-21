import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Device, Mark, Picture, Pointer, Step, Steps } from "./index";
import { appearStyle } from "./appear";
import * as kitByName from "studio";
import { GraphicAssetsProvider, withGraphicAssets } from "./graphic-assets";

const assets = (key: string) =>
  key === "shot-home" ? "/data/demo/assets/shot-home.png" : undefined;
const draw = (node: React.ReactNode) =>
  renderToStaticMarkup(<GraphicAssetsProvider value={assets}>{node}</GraphicAssetsProvider>);

describe("appearAt", () => {
  it("fades a part in when its caption starts, by the caption's CSS variable", () => {
    const html = draw(<Device appearAt="answer" />);
    expect(html).toContain("studio-appear");
    expect(html).toContain("animation-delay:var(--caption-answer-start, 0s)");
  });

  it("leaves a part with no caption shown from the first frame", () => {
    expect(draw(<Device />)).not.toContain("studio-appear");
    expect(appearStyle(undefined)).toEqual({});
  });

  it("adds a time after the caption's start", () => {
    expect(appearStyle("answer", "0.3s")).toEqual({
      animationDelay: "calc(var(--caption-answer-start, 0s) + 0.3s)",
    });
  });
});

describe("Picture", () => {
  it("finds an asset by key in the showcase's assets", () => {
    expect(draw(<Picture picture="shot-home" alt="Home" />)).toContain(
      'src="/data/demo/assets/shot-home.png"',
    );
  });

  it("takes a URL as it is", () => {
    expect(draw(<Picture src="/x.png" />)).toContain('src="/x.png"');
  });

  it("names a key with no file yet", () => {
    const html = draw(<Picture picture="shot-later" />);
    expect(html).not.toContain("<img");
    expect(html).toContain("Picture &quot;shot-later&quot; isn&#x27;t in assets/ yet");
  });
});

describe("Device", () => {
  it("draws a phone with drawn content on its screen", () => {
    const html = draw(
      <Device>
        <b>Inbox</b>
      </Device>,
    );
    expect(html).toContain('data-device="phone"');
    expect(html).toMatch(/studio-device-screen"><b>Inbox<\/b>/);
    expect(html).not.toContain("studio-device-bar");
  });

  it("draws a browser with its address, and a picture in place of drawn content", () => {
    const html = draw(
      <Device kind="browser" title="example.com" picture="shot-home">
        <b>ignored</b>
      </Device>,
    );
    expect(html).toContain("example.com");
    expect(html).toContain('src="/data/demo/assets/shot-home.png"');
    expect(html).not.toContain("ignored");
  });
});

describe("Mark", () => {
  it("marks a Device's own frame", () => {
    const html = draw(
      <Mark kind="wrong" appearAt="oops">
        <Device kind="terminal" />
      </Mark>,
    );
    expect(html).toContain('class="studio-device-frame" data-mark="wrong"');
    expect(html).not.toContain('class="studio-mark"');
    expect(html).toMatch(/studio-mark-tag studio-appear"[^>]*>Wrong</);
  });

  it("keeps its own class and style when it marks a Device", () => {
    const html = draw(
      <Mark kind="now" className="wide" style={{ opacity: 0.5 }}>
        <Device className="mine" style={{ margin: 1 }} />
      </Mark>,
    );
    expect(html).toContain('class="studio-device mine wide"');
    expect(html).toContain("margin:1px;opacity:0.5");
  });

  it("puts a box round anything else, with its own words", () => {
    const html = draw(
      <Mark kind="changed" label="New rule">
        <p>rule</p>
      </Mark>,
    );
    expect(html).toContain('class="studio-mark" data-mark="changed"');
    expect(html).toContain(">New rule<");
  });
});

describe("Steps", () => {
  it("puts an arrow between each pair, appearing with the step it points to", () => {
    const html = draw(
      <Steps>
        <Step label="Ask" />
        <Step label="Answer" appearAt="answer" />
        <Step label="Done" />
      </Steps>,
    );
    expect(html.match(/studio-steps-arrow/g)).toHaveLength(2);
    expect(html).toMatch(
      /studio-steps-arrow studio-appear" style="animation-delay:var\(--caption-answer-start, 0s\)"/,
    );
    expect(html.indexOf("Ask")).toBeLessThan(html.indexOf("Answer"));
  });

  it("draws plain children as steps with no label, and a column when asked", () => {
    const html = draw(
      <Steps direction="column">
        <em>one</em>
        {false}
        <em>two</em>
      </Steps>,
    );
    expect(html).toContain('data-direction="column"');
    expect(html.match(/class="studio-step"/g)).toHaveLength(2);
    expect(html).not.toContain("studio-step-label");
  });
});

describe("Pointer", () => {
  it("places a ring by x and y", () => {
    const html = draw(<Pointer x="72%" y="88%" />);
    expect(html).toContain("left:72%;top:88%");
    expect(html).toContain("studio-pointer-ring");
    expect(html).not.toContain("studio-pointer-pulse");
  });

  it("wraps a control, and pulses after its caption starts", () => {
    const html = draw(
      <Pointer kind="pulse" appearAt="tap">
        <button>Send</button>
      </Pointer>,
    );
    expect(html).toContain("data-wraps");
    expect(html).toContain("<button>Send</button>");
    expect(html).toContain("animation-delay:calc(var(--caption-tap-start, 0s) + 0.3s)");
  });
});

describe("withGraphicAssets", () => {
  it("gives a graphic its showcase's assets, as the same component each time", () => {
    const Graphic = () => <Picture picture="shot-home" />;
    const Drawn = withGraphicAssets(Graphic, "demo", assets);
    expect(withGraphicAssets(Graphic, "demo", assets)).toBe(Drawn);
    expect(withGraphicAssets(Graphic, "other", () => undefined)).not.toBe(Drawn);
    expect(renderToStaticMarkup(<Drawn />)).toContain("shot-home.png");
  });
});

describe('import from "studio"', () => {
  it("is this module, for the graphics built into the app (the Vite alias)", () => {
    expect(kitByName.Device).toBe(Device);
    expect(kitByName.Steps).toBe(Steps);
  });
});
