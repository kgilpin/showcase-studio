import { describe, expect, it } from "vitest";
import { contentFacts, showcaseStatus } from "@/content/status-rules.mjs";
import { railMarks } from "./rail-marks";

const scene = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: id,
  theme: "feature",
  durationMs: 5000,
  captions: [{ text: "A line." }],
  media: { kind: "image", file: `${id}.png` },
  ...over,
});

const posted = {
  exports: { video: { current: true, latest: true } },
  posts: [{ destination: "tiktok", postUrl: "https://example.com/p/1", postedAt: null }],
  faces: null,
};

describe("railMarks", () => {
  it("ticks every item of a finished, posted showcase", () => {
    const status = showcaseStatus(contentFacts({ scenes: [scene("a")] }), {
      ...posted,
      media: { kind: "voiceover", ok: true, upToDate: true, stale: [] },
    });
    const marks = railMarks(status);
    expect(marks.script).toMatchObject({ state: "ok", count: 0 });
    expect(marks.player).toMatchObject({ state: "ok", count: 0 });
    expect(marks.share).toMatchObject({ state: "ok", count: 0 });
  });

  it("counts slides to write on Script and problems on Video, each naming its first scene", () => {
    const scenes = [
      scene("a", { captions: [] }),
      scene("b", { warnings: ["Unknown asset shot-b"] }),
      scene("c", { captions: [] }),
    ];
    const marks = railMarks(showcaseStatus(contentFacts({ scenes }), { media: null }));
    expect(marks.script).toMatchObject({ state: "todo", count: 2, sceneId: "a" });
    expect(marks.player).toMatchObject({ state: "warn", count: 1, sceneId: "b" });
    expect(marks.player.tip).toBe("1 to fix. Next: Unknown asset shot-b");
  });

  it("counts a voice build that's out of date as a problem on Video", () => {
    const status = showcaseStatus(contentFacts({ scenes: [scene("a")] }), {
      media: { kind: "voiceover", ok: true, upToDate: false, stale: ["voiceover.m4a"] },
    });
    expect(railMarks(status).player).toMatchObject({
      state: "warn",
      count: 1,
      tip: "1 to fix. Next: The voiceover and timings are older than the script.",
    });
  });

  it("says on Share what's exported and posted", () => {
    const marks = railMarks(showcaseStatus(contentFacts({ scenes: [scene("a")] }), {}));
    expect(marks.share).toMatchObject({ state: "todo" });
    expect(marks.share.tip).toBe("Exported: not yet\nPosted: not yet");
  });

  it("ticks Cover once the format's cover is made", () => {
    const made = railMarks(
      showcaseStatus(
        contentFacts({ scenes: [scene("a")], view: "embed", coverDoc: { picture: "a" } }),
        {},
      ),
    );
    expect(made.cover).toMatchObject({ state: "ok", count: 0 });
    const none = railMarks(showcaseStatus(contentFacts({ scenes: [scene("a")] }), {}));
    expect(none.cover).toMatchObject({ state: "todo", count: 0 });
  });
});
