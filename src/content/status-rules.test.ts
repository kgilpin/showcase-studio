import { describe, expect, it } from "vitest";
import {
  checkHome,
  contentFacts,
  pictureWarnings,
  showcaseStatus,
  slidesWithoutPicture,
} from "./status-rules.mjs";
import { showcaseLengthWarning } from "./timing.mjs";

const scene = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: id,
  theme: "feature",
  durationMs: 5000,
  captions: [{ text: "A line." }],
  media: { kind: "image", file: `${id}.png` },
  ...over,
});

const showcase = (
  scenes: ReturnType<typeof scene>[],
  targetMs?: number,
  view?: "tiktok" | "screens" | "embed",
  coverDoc?: unknown,
) => ({ scenes, targetMs, view, coverDoc });

const done = {
  media: { ok: true, upToDate: true, stale: [] },
  exports: { video: { current: true, latest: true } },
  posts: [{ destination: "tiktok", postUrl: "https://example.com/p/1", postedAt: null }],
  faces: null,
};

const stateOf = (status: ReturnType<typeof showcaseStatus>, key: string) =>
  status.steps.find((step) => step.key === key);

describe("showcaseStatus", () => {
  it("is all done for a finished, exported and posted showcase", () => {
    const status = showcaseStatus(
      contentFacts(
        showcase([scene("a"), scene("b")], 20000, undefined, { picture: "a", headline: "A" }),
      ),
      done,
    );
    expect(status.steps.map((step) => [step.key, step.state, step.text])).toEqual([
      ["script", "ok", ""],
      ["built", "ok", ""],
      ["cover", "ok", ""],
      ["exported", "ok", ""],
      ["posted", "ok", "TikTok"],
    ]);
    expect(status.checks).toEqual([]);
    expect(status).toMatchObject({ toFix: 0, toDo: 0 });
    expect(status.scenes).toEqual({ a: "ok", b: "ok" });
    expect(status.length).toEqual({ durationMs: 10000, targetMs: 20000, over: false });
  });

  it("counts a slide without captions as work to do, and names it", () => {
    const status = showcaseStatus(
      contentFacts(showcase([scene("a"), scene("b", { captions: [] })])),
      done,
    );
    expect(stateOf(status, "script")).toEqual(
      expect.objectContaining({
        state: "todo",
        text: "1 to write",
        tip: "No captions yet on slide 2",
      }),
    );
    expect(status.scenes["b"]).toBe("todo");
    expect(status).toMatchObject({ toFix: 0, toDo: 1 });
    expect(status.checks).toEqual([
      expect.objectContaining({
        sceneId: "b",
        kind: "captions",
        level: "todo",
        message: "Slide 2 has no captions yet.",
      }),
    ]);
  });

  it("needs no captions on a title card: a statement slide with a title and a picture", () => {
    const titleCard = scene("title", { theme: "statement", captions: [] });
    const outline = scene("outline", { theme: "statement", captions: [], media: { kind: "none" } });
    const status = showcaseStatus(contentFacts(showcase([titleCard, outline, scene("c")])), done);
    expect(status.scenes).toEqual({ title: "ok", outline: "todo", c: "ok" });
    expect(stateOf(status, "script")?.tip).toBe("No captions yet on slide 2");
  });

  it("names up to three slides left to write", () => {
    const empty = (id: string) => scene(id, { captions: [] });
    const status = showcaseStatus(
      contentFacts(showcase(["a", "b", "c", "d", "e"].map(empty))),
      done,
    );
    expect(stateOf(status, "script")).toMatchObject({
      text: "5 to write",
      tip: "No captions yet on slide 1, slide 2 and slide 3 and 2 more",
    });
  });

  it("calls a missing asset a picture to fix", () => {
    const message = 'Picture "shot-recall" isn\'t in assets/ yet.';
    const missing = scene("b", {
      media: { kind: "image", file: "shot-recall (missing)" },
      warnings: [message],
      missing: [{ kind: "picture", key: "shot-recall", message, file: "assets/shot-recall.*" }],
    });
    const status = showcaseStatus(contentFacts(showcase([scene("a"), missing])), done);
    expect(status.scenes["b"]).toBe("warn");
    expect(status).toMatchObject({ toFix: 1, toDo: 0 });
    expect(status.checks[0]).toMatchObject({ sceneId: "b", kind: "picture", source: "validate" });
  });

  it("lists a graphic not drawn yet once, with its file and a hint", () => {
    const message = 'Graphic "flow" isn\'t drawn yet.';
    const missing = scene("b", {
      warnings: [message, "media.speed only applies to a video — remove it from this image"],
      missing: [{ kind: "graphic", key: "flow", message, file: "graphics/flow.tsx" }],
    });
    const status = showcaseStatus(contentFacts(showcase([missing])), done);
    expect(status.checks).toEqual([
      {
        sceneId: "b",
        kind: "graphic",
        level: "warn",
        message,
        source: "validate",
        file: "graphics/flow.tsx",
        hint: "Ask Claude to draw it.",
      },
      expect.objectContaining({ kind: "warning", message: expect.stringContaining("media.speed") }),
    ]);
  });

  it("reports the length over the target once, as its own check", () => {
    const scenes = [scene("a"), scene("b")];
    const facts = contentFacts(showcase(scenes, 8000), [
      showcaseLengthWarning(scenes, 8000) as string,
      "meta.theme is old",
    ]);
    const status = showcaseStatus(facts, done);
    expect(status.length.over).toBe(true);
    expect(status.checks.map((check) => check.kind)).toEqual(["warning", "length"]);
  });

  it("leaves Built out for a showcase that derives nothing", () => {
    const status = showcaseStatus(contentFacts(showcase([scene("a")])), { ...done, media: null });
    expect(status.steps.map((step) => step.key)).toEqual(["script", "cover", "exported", "posted"]);
  });

  it("says when the build is out of date, failing or running", () => {
    const content = contentFacts(showcase([scene("a")]));
    const stale = showcaseStatus(content, { ...done, media: { ok: true, upToDate: false } });
    expect(stateOf(stale, "built")).toMatchObject({ state: "warn", text: "older than the script" });
    expect(stale.checks).toEqual([expect.objectContaining({ sceneId: "", kind: "build" })]);

    const broken = showcaseStatus(content, {
      ...done,
      media: { ok: false, upToDate: false, problem: "No take" },
    });
    expect(stateOf(broken, "built")).toMatchObject({ state: "warn", text: "won't build" });
    expect(broken.checks[0]?.message).toBe("No take");

    const running = showcaseStatus(content, {
      ...done,
      media: { ok: true, upToDate: false },
      building: true,
    });
    expect(stateOf(running, "built")?.state).toBe("busy");
    expect(running.checks).toEqual([]);
  });

  it("tells a stale export, a draft and no export apart", () => {
    const content = contentFacts(showcase([scene("a")]));
    const exported = (exports: Record<string, { current: boolean; latest: boolean }>) =>
      stateOf(showcaseStatus(content, { ...done, exports }), "exported");
    expect(exported({ video: { current: false, latest: true } })).toMatchObject({
      state: "todo",
      text: "older than your edits",
    });
    expect(exported({ "video-draft": { current: true, latest: true } })?.text).toBe("draft only");
    expect(exported({})?.text).toBe("not yet");
  });

  it("looks only at the video of the format the showcase is made in", () => {
    const exports = {
      video: { current: false, latest: true },
      "video-43": { current: false, latest: false },
    };
    const in43 = showcaseStatus(contentFacts(showcase([scene("a")], undefined, "embed")), {
      ...done,
      exports,
    });
    expect(stateOf(in43, "exported")).toMatchObject({ text: "not yet" });
    expect(stateOf(in43, "exported")?.tip).toMatch(/^The 4:3 video/);

    const inTikTok = showcaseStatus(contentFacts(showcase([scene("a")])), { ...done, exports });
    expect(stateOf(inTikTok, "exported")).toMatchObject({ text: "older than your edits" });
  });

  it("puts a framing check's overlaps on their scene", () => {
    const status = showcaseStatus(contentFacts(showcase([scene("a"), scene("b")])), {
      ...done,
      faces: { overlaps: [{ sceneId: "b", message: "The caption covers a face." }] },
    });
    expect(status.scenes).toEqual({ a: "ok", b: "warn" });
    expect(status.checks[0]).toMatchObject({ sceneId: "b", kind: "faces" });
  });
});

describe("checkHome", () => {
  const check = (kind: string, sceneId = "s") =>
    ({ sceneId, kind, level: "warn", message: "", source: "" }) as Parameters<typeof checkHome>[0];

  it("opens a slide's captions on the Script page and other scene problems on Video", () => {
    expect(checkHome(check("captions"))).toEqual({ page: "script", sceneId: "s" });
    expect(checkHome(check("picture"))).toEqual({ page: "video", sceneId: "s" });
    expect(checkHome(check("faces"))).toEqual({ page: "video", sceneId: "s" });
  });

  it("has no one place for the whole video", () => {
    expect(checkHome(check("length", ""))).toBeNull();
  });
});

describe("the Cover step", () => {
  const cover = (view?: "tiktok" | "embed", doc?: unknown) =>
    stateOf(showcaseStatus(contentFacts(showcase([scene("a")], undefined, view, doc))), "cover");

  it("is not made before the showcase has a cover, and never counts as left to do", () => {
    expect(cover()).toMatchObject({
      state: "todo",
      text: "not yet",
      tip: "No cover yet, so TikTok picks a frame of the video",
    });
    expect(showcaseStatus(contentFacts(showcase([scene("a")]))).toDo).toBe(0);
  });

  it("is made once the format's cover has a picture or a headline", () => {
    expect(cover("tiktok", { headline: "Jump gates" })).toMatchObject({ state: "ok" });
    expect(cover("embed", { picture: "shot" })).toMatchObject({
      state: "ok",
      tip: "The YouTube video's thumbnail is made",
    });
  });

  it("reads the YouTube thumbnail for a 4:3 showcase, with the default under it", () => {
    expect(cover("embed", { tiktok: { headline: "Only TikTok" } })).toMatchObject({
      state: "todo",
      tip: "No cover yet, so YouTube picks a frame of the video",
    });
    expect(cover("embed", { youtube43: { headline: "Jump gates" } })).toMatchObject({
      state: "ok",
    });
  });
});

describe("pictureWarnings", () => {
  const slide = (over: Record<string, unknown> = {}) => ({
    theme: "console",
    picture: true,
    captions: 1,
    durationMs: 4000,
    planned: false,
    ...over,
  });
  const card = (over: Record<string, unknown> = {}) =>
    slide({ theme: "statement", picture: false, ...over });

  it("is quiet when the video opens on a picture", () => {
    expect(pictureWarnings([slide(), card(), slide(), card()])).toEqual([[], [], [], []]);
  });

  it("warns about a slide with no picture and more than one caption", () => {
    const [, second] = pictureWarnings([slide(), card({ captions: 3 })]);
    expect(second).toEqual([expect.stringContaining("3 captions and nothing to look at")]);
    /* One line on a title card is fine; so are captions over a picture. */
    expect(pictureWarnings([card(), slide({ captions: 4 })])).toEqual([[], []]);
  });

  it("warns about a statement slide right after another", () => {
    const warnings = pictureWarnings([slide(), card(), card({ picture: true })]);
    expect(warnings[1]).toEqual([]);
    expect(warnings[2]).toEqual([expect.stringContaining("a second statement slide in a row")]);
  });

  it("warns on the first slide when the first picture comes late", () => {
    const warnings = pictureWarnings([
      card({ durationMs: 6000 }),
      card({ durationMs: 6000 }),
      slide(),
    ]);
    expect(warnings[0]).toEqual([expect.stringContaining("the first picture comes at 12.0 s")]);
    /* Ten seconds in is still in time. */
    expect(pictureWarnings([card({ durationMs: 10000 }), slide()])[0]).toEqual([]);
  });

  it("warns when no slide has a picture", () => {
    const [first] = pictureWarnings([
      card({ durationMs: 8000 }),
      slide({ picture: false, durationMs: 8000 }),
    ]);
    expect(first).toEqual([expect.stringContaining("no slide has a picture")]);
  });

  it("leaves the first picture's time alone for App Store screenshots", () => {
    const scenes = [card({ durationMs: 20000 }), slide()];
    expect(pictureWarnings(scenes, { view: "screens" })[0]).toEqual([]);
    expect(pictureWarnings(scenes, { view: "embed" })[0]).toHaveLength(1);
  });

  it("leaves scenes that still have their note alone: they're being planned", () => {
    const scenes = [
      card({ planned: true, durationMs: 20000 }),
      card({ planned: true, captions: 2 }),
      slide({ planned: true }),
    ];
    expect(pictureWarnings(scenes)).toEqual([[], [], []]);
  });
});

describe("slidesWithoutPicture", () => {
  it("counts the slides with no picture", () => {
    const scenes = [
      { theme: "statement", media: { kind: "none" } },
      { theme: "console", media: { kind: "none" } },
      { theme: "console", media: { kind: "image" } },
    ];
    expect(slidesWithoutPicture(scenes)).toBe(2);
  });

  it("counts a scene still being planned only when it's a statement slide", () => {
    const scenes = [
      { theme: "statement", note: "The title.", media: { kind: "none" } },
      { theme: "console", note: "The screen.", media: { kind: "none" } },
    ];
    expect(slidesWithoutPicture(scenes)).toBe(1);
  });
});
