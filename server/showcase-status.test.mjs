import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { serverStatusFacts } from "./showcase-status.mjs";

let dir;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

const share = (status) => ({ status: () => status });
const records = (fingerprint) => ({ fingerprint: () => fingerprint });
const exportsOf = (video) => ({
  video,
  "video-draft": { current: null, latest: null },
  "video-43": { current: null, latest: null },
  "video-43-draft": { current: null, latest: null },
});

describe("serverStatusFacts", () => {
  it("reads the build, the exports, the post links and a framing check that still fits", () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "status-"));
    mkdirSync(path.join(dir, ".studio", "build"), { recursive: true });
    writeFileSync(
      path.join(dir, ".studio", "build", "nova.faces.json"),
      JSON.stringify({
        fingerprint: "now",
        revision: 2,
        checked: [],
        overlaps: [{ sceneId: "hook", message: "covers a face", face: {}, box: {} }],
      }),
    );
    const facts = serverStatusFacts({
      showcasesDir: dir,
      showcaseId: "nova",
      mediaStatus: () => ({
        built: true,
        kind: "recording",
        ok: true,
        upToDate: false,
        stale: ["clip-hook.mp4"],
      }),
      share: share({
        exports: exportsOf({ current: null, latest: { id: "old" } }),
        handoffs: [
          { destination: "tiktok", postUrl: "https://example.com/v/1", postedAt: "2026-11-30" },
          { destination: "instagram" },
        ],
      }),
      exportRecords: records("now"),
      building: true,
    });
    expect(facts).toEqual({
      media: { kind: "recording", ok: true, upToDate: false, stale: ["clip-hook.mp4"] },
      building: true,
      exports: {
        video: { current: false, latest: true },
        "video-draft": { current: false, latest: false },
        "video-43": { current: false, latest: false },
        "video-43-draft": { current: false, latest: false },
      },
      posts: [
        { destination: "tiktok", postUrl: "https://example.com/v/1", postedAt: "2026-11-30" },
      ],
      faces: { overlaps: [{ sceneId: "hook", message: "covers a face" }] },
    });
  });

  it("leaves out media that isn't derived and a framing check made before the last edit", () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "status-"));
    mkdirSync(path.join(dir, ".studio", "build"), { recursive: true });
    writeFileSync(
      path.join(dir, ".studio", "build", "nova.faces.json"),
      JSON.stringify({ fingerprint: "before", revision: 2, checked: [], overlaps: [] }),
    );
    const facts = serverStatusFacts({
      showcasesDir: dir,
      showcaseId: "nova",
      mediaStatus: () => ({ built: false }),
      share: share({ exports: exportsOf({ current: null, latest: null }), handoffs: [] }),
      exportRecords: records("now"),
    });
    expect(facts.media).toBeNull();
    expect(facts.faces).toBeNull();
    expect(facts.building).toBe(false);
  });
});
