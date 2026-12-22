import { describe, expect, it } from "vitest";
import {
  captionSafeInsets,
  overlayLines,
  safeAreaVariables,
  TIKTOK_COVERS,
} from "./caption-safe-area";

const box = { left: 0, top: 100, right: 400, bottom: 500 };

describe("captionSafeInsets", () => {
  it("is all zeros with no captions", () => {
    expect(captionSafeInsets(box, [])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it("takes the tallest caption in the lower half from the bottom", () => {
    const oneLine = { left: 20, top: 440, right: 380, bottom: 470 };
    const threeLines = { left: 20, top: 380, right: 380, bottom: 470 };
    expect(captionSafeInsets(box, [oneLine, threeLines])).toEqual({
      top: 0,
      right: 0,
      bottom: 120,
      left: 0,
    });
  });

  it("takes a caption in the upper half from the top", () => {
    const high = { left: 20, top: 110, right: 380, bottom: 150 };
    expect(captionSafeInsets(box, [high]).top).toBe(50);
  });

  it("leaves out a caption that sits outside the box", () => {
    const below = { left: 20, top: 520, right: 380, bottom: 560 };
    expect(captionSafeInsets(box, [below]).bottom).toBe(0);
  });

  it("never gives more than the box", () => {
    const huge = { left: 0, top: 50, right: 400, bottom: 900 };
    const insets = captionSafeInsets(box, [huge]);
    expect(insets.top + insets.bottom).toBeLessThanOrEqual(400);
  });

  describe("in the TikTok view", () => {
    const tiktok = {
      rect: { left: 0, top: 0, right: 1000, bottom: 2000 },
      covers: TIKTOK_COVERS,
    };

    it("keeps clear of the tabs, the buttons, the description and the cut-off edge", () => {
      const full = { left: 0, top: 0, right: 1000, bottom: 2000 };
      expect(captionSafeInsets(full, [], tiktok)).toEqual({
        top: 260,
        right: 160,
        bottom: 500,
        left: 50,
      });
    });

    it("takes nothing from a box that is already clear of them", () => {
      const inside = { left: 60, top: 300, right: 800, bottom: 1400 };
      expect(captionSafeInsets(inside, [], tiktok)).toEqual({
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      });
    });

    it("keeps clear of a caption that reaches further than TikTok does", () => {
      const full = { left: 0, top: 0, right: 1000, bottom: 2000 };
      const high = { left: 100, top: 270, right: 800, bottom: 400 };
      const low = { left: 100, top: 1300, right: 800, bottom: 1500 };
      const insets = captionSafeInsets(full, [high, low], tiktok);
      expect(insets.top).toBe(400);
      expect(insets.bottom).toBe(700);
    });
  });
});

describe("safeAreaVariables", () => {
  it("writes the four variables in pixels", () => {
    expect(safeAreaVariables({ top: 0, right: 12.345, bottom: 120, left: 0 })).toEqual({
      "--safe-top": "0px",
      "--safe-right": "12.3px",
      "--safe-bottom": "120px",
      "--safe-left": "0px",
    });
  });
});

describe("overlayLines", () => {
  it("lists each caption and the body once, without the title", () => {
    expect(
      overlayLines({
        title: "Same as title",
        body: "A body line",
        captions: [
          { text: "Short" },
          { text: "Short" },
          { text: "Short", position: "top" },
          { text: "Same as title" },
        ],
      }),
    ).toEqual([
      { text: "Short", position: undefined },
      { text: "Short", position: "top" },
      { text: "A body line", position: undefined },
    ]);
  });
});
