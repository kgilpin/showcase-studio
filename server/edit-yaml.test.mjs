import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { applySceneEdit, EDITABLE_FIELDS } from "./edit-yaml.mjs";
import { SHOWCASE_SCHEMA } from "../src/content/showcase-schema.mjs";

/* Comments, blank lines, flow maps, quotes, and a long authored line —
 * everything an edit must leave byte-for-byte alone. */
const DOC = `# =============================================================
# FIXTURE — the header comment is load-bearing documentation.
# =============================================================

meta:
  title: Fixture
  description: A fixture showcase.
  loop: true
  soundtrack: { src: "voiceover", volume: 1.0, sync: true }

scenes:
  # Scene one keeps its comment.
  - id: intro
    theme: statement
    title: "Hello there"
    captions:
      - text: The opening line, which is quite a bit longer than eighty characters so wrapping would mangle it badly.
      - text: A second line. # trailing comment
    media:
      kind: image
      asset: shot-one
      alt: The first screenshot

  - id: closing
    theme: feature
    title: Goodbye
    captions:
      - text: The closing line.
    media:
      kind: image
      asset: shot-two
      alt: The last screenshot
`;

describe("applySceneEdit", () => {
  it("sets a title and preserves everything else byte-for-byte", () => {
    const out = applySceneEdit(DOC, { sceneId: "intro", field: "title", value: "New title" });
    expect(out).toBe(DOC.replace('title: "Hello there"', 'title: "New title"'));
  });

  it("deletes the title when the value is empty", () => {
    const out = applySceneEdit(DOC, { sceneId: "intro", field: "title", value: "  " });
    expect(out).not.toContain("Hello there");
    expect(out).toContain("# Scene one keeps its comment.");
    expect(out).toContain("theme: statement");
  });

  it("edits one caption line without rewrapping its long sibling", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "caption",
      captionIndex: 1,
      value: "A rewritten second line.",
    });
    expect(out).toContain("text: A rewritten second line.");
    expect(out).toContain(
      "The opening line, which is quite a bit longer than eighty characters so wrapping would mangle it badly.",
    );
    expect(out).toContain("# =============================================================");
    expect(out).toContain('soundtrack: { src: "voiceover", volume: 1.0, sync: true }');
  });

  it("swaps the media asset, and the kind with it", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "closing",
      field: "media.asset",
      value: "clip-outro",
      mediaKind: "video",
    });
    expect(out).toContain("asset: clip-outro");
    expect(out).toContain("kind: video");
    // The other scene's media is untouched.
    expect(out).toContain("asset: shot-one");
  });

  it("sets and clears meta.captionStyle without touching scenes", () => {
    const out = applySceneEdit(DOC, { field: "meta.captionStyle", value: "karaoke" });
    expect(out).toContain("captionStyle: karaoke");
    expect(out).toContain("# Scene one keeps its comment.");
    const cleared = applySceneEdit(out, { field: "meta.captionStyle", value: "" });
    expect(cleared).not.toContain("captionStyle");
  });

  it("rejects an unknown captionStyle value", () => {
    expect(() => applySceneEdit(DOC, { field: "meta.captionStyle", value: "typewriter" })).toThrow(
      "captionStyle must be one of",
    );
  });

  it("rejects a duplicate scene id instead of editing the first match", () => {
    const doc = DOC.replace("id: closing", "id: intro");
    expect(() => applySceneEdit(doc, { sceneId: "intro", field: "title", value: "x" })).toThrow(
      '2 scenes share the id "intro"',
    );
  });

  it("rejects a scene id YAML read as a number, whichever side is unquoted", () => {
    const doc = DOC.replace("id: intro", "id: 2024");
    // The renderer passes the number it got from the model…
    expect(() => applySceneEdit(doc, { sceneId: 2024, field: "title", value: "x" })).toThrow(
      'quote it (id: "2024")',
    );
    // …and a string lookup against the numeric id is named too.
    expect(() => applySceneEdit(doc, { sceneId: "2024", field: "title", value: "x" })).toThrow(
      'quote it (id: "2024")',
    );
  });

  it("rejects an unknown scene, a bad caption index, and an unknown field", () => {
    expect(() => applySceneEdit(DOC, { sceneId: "nope", field: "title", value: "x" })).toThrow(
      'No scene "nope"',
    );
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "caption", captionIndex: 5, value: "x" }),
    ).toThrow("no caption 5");
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "durationMs", value: "9000" }),
    ).toThrow('Unknown field "durationMs"');
  });
});

/* Structural edits: inserting and deleting captions and whole scenes,
 * and replacing a scene's media mapping — everything around the edit
 * stays byte-level intact (comments, quoting, long lines). */
describe("applySceneEdit structural ops", () => {
  it("inserts a caption at the index, leaving neighbours and comments alone", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "caption.insert",
      captionIndex: 2,
      caption: { text: "A third line.", durationMs: 2500 },
    });
    expect(out).toContain("text: A third line.");
    expect(out).toContain("durationMs: 2500");
    expect(out).toContain("# trailing comment");
    expect(out).toContain("# Scene one keeps its comment.");
    expect(out.indexOf("A second line.")).toBeLessThan(out.indexOf("A third line."));
  });

  it("creates the captions list when the scene has none", () => {
    const doc = DOC.replace(/    captions:\n      - text: The closing line\.\n/, "");
    const out = applySceneEdit(doc, {
      sceneId: "closing",
      field: "caption.insert",
      captionIndex: 0,
      caption: { text: "A fresh line." },
    });
    expect(out).toContain("text: A fresh line.");
  });

  it("rejects an out-of-range caption insert", () => {
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "caption.insert",
        captionIndex: 5,
        caption: { text: "x" },
      }),
    ).toThrow("out of range");
  });

  it("deletes one caption and keeps the rest", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "caption.delete",
      captionIndex: 1,
    });
    expect(out).not.toContain("A second line.");
    expect(out).toContain("The opening line");
    expect(out).toContain("# Scene one keeps its comment.");
  });

  it("inserts a whole scene at the index", () => {
    const out = applySceneEdit(DOC, {
      field: "scene.insert",
      index: 1,
      scene: {
        id: "fresh",
        theme: "statement",
        title: "New slide",
        captions: [{ text: "New caption" }],
        media: { kind: "none" },
      },
    });
    expect(out).toContain("id: fresh");
    expect(out.indexOf("id: intro")).toBeLessThan(out.indexOf("id: fresh"));
    expect(out.indexOf("id: fresh")).toBeLessThan(out.indexOf("id: closing"));
    expect(out).toContain("# FIXTURE — the header comment is load-bearing documentation.");
  });

  it("rejects a scene insert with a duplicate or missing id, or a bad index", () => {
    const scene = { id: "intro", media: { kind: "none" } };
    expect(() => applySceneEdit(DOC, { field: "scene.insert", index: 0, scene })).toThrow(
      "already exists",
    );
    expect(() =>
      applySceneEdit(DOC, { field: "scene.insert", index: 0, scene: { theme: "statement" } }),
    ).toThrow("needs a text id");
    expect(() =>
      applySceneEdit(DOC, { field: "scene.insert", index: 9, scene: { id: "x" } }),
    ).toThrow("out of range");
  });

  it("deletes a scene and keeps its siblings byte-for-byte", () => {
    const out = applySceneEdit(DOC, { sceneId: "closing", field: "scene.delete" });
    expect(out).not.toContain("id: closing");
    expect(out).toContain("id: intro");
    expect(out).toContain("# Scene one keeps its comment.");
    expect(out).toContain("A second line. # trailing comment");
  });

  it("replaces the whole media mapping with media.set", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "media.set",
      media: { kind: "image", asset: "shot-new", alt: "Swapped in" },
    });
    expect(out).toContain("asset: shot-new");
    expect(out).not.toContain("asset: shot-one");
    expect(out).toContain("asset: shot-two"); // the other scene is untouched
  });
});

describe("scene.set / caption.set / meta.set / scene.move", () => {
  it("sets a scene durationMs and preserves the rest byte-for-byte", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "durationMs",
      value: 4890,
    });
    expect(out).toContain("durationMs: 4890");
    expect(out).toContain("# FIXTURE — the header comment is load-bearing documentation.");
    expect(out).toContain("A second line. # trailing comment");
  });

  /* A pinned scene with pinned captions: a new scene length re-scales
   * the captions by the same ratio, so they still add up (issue #21). */
  const PINNED = `meta:
  title: Pinned
scenes:
  - id: first-run
    theme: footage
    durationMs: 24400
    captions:
      - text: One
        durationMs: 5000
      - text: Two
        durationMs: 7300 # keeps its comment
      - text: Three
        durationMs: 4100
      - text: Four
        durationMs: 8000
    media:
      kind: video
      asset: clip-first-run
      alt: The first run
`;

  it("re-scales pinned captions with a new scene durationMs, so they still add up", () => {
    const out = applySceneEdit(PINNED, {
      sceneId: "first-run",
      field: "scene.set",
      name: "durationMs",
      value: 12200,
    });
    expect(out).toBe(
      PINNED.replace("durationMs: 24400", "durationMs: 12200")
        .replace("durationMs: 5000", "durationMs: 2500")
        .replace("durationMs: 7300", "durationMs: 3650")
        .replace("durationMs: 4100", "durationMs: 2050")
        .replace("durationMs: 8000", "durationMs: 4000"),
    );
  });

  it("lands rounding drift on the last pinned caption, and leaves untimed ones alone", () => {
    const doc = PINNED.replace(
      "      - text: Three\n        durationMs: 4100\n",
      "      - text: Three\n",
    );
    const out = applySceneEdit(doc, {
      sceneId: "first-run",
      field: "scene.set",
      name: "durationMs",
      value: 10001,
    });
    /* 20300 pinned × 10001/24400 = 8320.6 → 8321 in all: 2049 + 2992 + 3280. */
    expect(out).toContain("durationMs: 2049\n");
    expect(out).toContain("durationMs: 2992 # keeps its comment\n");
    expect(out).toContain("- text: Three\n      - text: Four\n        durationMs: 3280\n");
    expect(out).toContain("durationMs: 10001\n");
  });

  it("scales from the pinned captions' sum when the scene had no pin of its own", () => {
    const doc = PINNED.replace("    durationMs: 24400\n", "");
    const out = applySceneEdit(doc, {
      sceneId: "first-run",
      field: "scene.set",
      name: "durationMs",
      value: 48800,
    });
    expect(out).toContain("durationMs: 10000\n");
    expect(out).toContain("durationMs: 14600 # keeps its comment\n");
    expect(out).toContain("durationMs: 8200\n");
    expect(out).toContain("durationMs: 16000\n");
  });

  it("leaves the captions alone with scaleCaptions: false, or when nothing is pinned", () => {
    const out = applySceneEdit(PINNED, {
      sceneId: "first-run",
      field: "scene.set",
      name: "durationMs",
      value: 12200,
      scaleCaptions: false,
    });
    expect(out).toBe(PINNED.replace("durationMs: 24400", "durationMs: 12200"));
    const plain = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "durationMs",
      value: 4890,
    });
    expect(plain).toContain("durationMs: 4890");
    expect(plain).not.toMatch(/- text: The opening line[^\n]*\n\s+durationMs/);
  });

  it("sets a scene's maxMs and the showcase's sceneMaxMs and targetMs", () => {
    let out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "maxMs",
      value: 8000,
    });
    expect(out).toContain("    maxMs: 8000\n");
    out = applySceneEdit(out, { field: "meta.set", name: "sceneMaxMs", value: 8000 });
    out = applySceneEdit(out, { field: "meta.set", name: "targetMs", value: 60000 });
    expect(out).toContain("  sceneMaxMs: 8000\n");
    expect(out).toContain("  targetMs: 60000\n");
    expect(() => applySceneEdit(DOC, { field: "meta.set", name: "targetMs", value: 1.5 })).toThrow(
      "meta.targetMs must be a whole number of milliseconds",
    );
    expect(applySceneEdit(out, { field: "meta.set", name: "targetMs", value: null })).not.toContain(
      "targetMs",
    );
  });

  it("sets a clip's speed on video media only, within range", () => {
    const out = applySceneEdit(PINNED, {
      sceneId: "first-run",
      field: "scene.set",
      name: "speed",
      value: 2,
    });
    expect(out).toContain("      alt: The first run\n      speed: 2\n");
    expect(
      applySceneEdit(out, { sceneId: "first-run", field: "scene.set", name: "speed", value: null }),
    ).toBe(PINNED);
    expect(() =>
      applySceneEdit(PINNED, {
        sceneId: "first-run",
        field: "scene.set",
        name: "speed",
        value: 10,
      }),
    ).toThrow("scene.speed must be between 0.25 and 4");
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "speed", value: 2 }),
    ).toThrow('Scene "intro" shows an image — speed applies to a video');
  });

  it("removes an optional scene field on null and refuses removing a required one", () => {
    const withEyebrow = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "eyebrow",
      value: "On camera",
    });
    const out = applySceneEdit(withEyebrow, {
      sceneId: "intro",
      field: "scene.set",
      name: "eyebrow",
      value: null,
    });
    expect(out).toBe(DOC);
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "theme", value: null }),
    ).toThrow("needs a value");
  });

  it("sets a scene's take in every shape the build reads, and refuses the rest", () => {
    const set = (value) =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "take", value });
    expect(set({ from: 1.5, to: 4 })).toContain("    take:\n      from: 1.5\n      to: 4\n");
    expect(
      set([
        { from: 0, to: 5.53 },
        { from: 5.88, to: 10.16 },
      ]),
    ).toContain("take:");
    expect(set({ silence: 2 })).toContain("silence: 2");
    expect(set({ from: 1, to: 2, clip: false })).toContain("clip: false");
    expect(
      set({
        audio: [{ from: 0, to: 5 }],
        video: [
          { from: 0, to: 4 },
          { from: 4, to: 6, fit: 1 },
        ],
      }),
    ).toContain("video:");
    expect(() => set({ from: 4, to: 1.5 })).toThrow("to (1.5) must come after from (4)");
    expect(() => set({ from: "1", to: 2 })).toThrow("from and to must be numbers of seconds");
    expect(() => set({ silence: 0 })).toThrow("silence must be a number of seconds");
    expect(() => set({ audio: [{ from: 0, to: 5 }], video: [{ from: 0, to: 4 }] })).toThrow(
      "they must match, or the lips drift",
    );
    expect(() => set({ from: 1, to: 2, clip: "yes" })).toThrow("clip must be true or false");
    expect(() => set("1-2")).toThrow("a take is {from, to} in seconds");
    /* null removes it, so a scene can leave the cut list. */
    const withTake = set({ from: 1, to: 2 });
    expect(
      applySceneEdit(withTake, { sceneId: "intro", field: "scene.set", name: "take", value: null }),
    ).toBe(DOC);
  });

  it("validates scene field values", () => {
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "wat", value: 1 }),
    ).toThrow("not an editable scene field");
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "scene.set",
        name: "durationMs",
        value: "fast",
      }),
    ).toThrow("whole number of milliseconds");
    expect(() =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "export", value: "no" }),
    ).toThrow("true or false");
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "scene.set",
        name: "cta",
        value: { label: "Get it" },
      }),
    ).toThrow("cta.url is required");
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "scene.set",
        name: "id",
        value: "closing",
      }),
    ).toThrow("already exists");
  });

  it("writes a cta as a one-line flow map", () => {
    const out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "cta",
      value: { label: "Get NOVA", url: "https://novagame.app", kind: "link" },
    });
    expect(out).toContain("cta: { label: Get NOVA, url: https://novagame.app, kind: link }");
  });

  it("sets a caption to a preset or an exact height", () => {
    const at = (value) =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "caption.set",
        captionIndex: 0,
        name: "position",
        value,
      });
    expect(at("top")).toContain("position: top");
    expect(at(" 14% ")).toContain("position: 14%");
    expect(at("12.5%")).toContain("position: 12.5%");
    for (const bad of ["95%", "14", 14, "-3%", "14 %"]) {
      expect(() => at(bad)).toThrow("a height from 0% to 90%");
    }
  });

  it("sets a caption's durationMs and position, and validates them", () => {
    let out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "caption.set",
      captionIndex: 0,
      name: "durationMs",
      value: 2470,
    });
    out = applySceneEdit(out, {
      sceneId: "intro",
      field: "caption.set",
      captionIndex: 0,
      name: "position",
      value: "center",
    });
    expect(out).toContain("durationMs: 2470");
    expect(out).toContain("position: center");
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "caption.set",
        captionIndex: 0,
        name: "position",
        value: "middle",
      }),
    ).toThrow("top, center, lower, bottom");
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "caption.set",
        captionIndex: 7,
        name: "text",
        value: "x",
      }),
    ).toThrow("no caption 7");
  });

  it("sets and removes meta soundtrack as a one-line flow map", () => {
    const doc = DOC.replace('  soundtrack: { src: "voiceover", volume: 1.0, sync: true }\n', "");
    const out = applySceneEdit(doc, {
      field: "meta.set",
      name: "soundtrack",
      value: { src: "voiceover", volume: 1, sync: true },
    });
    expect(out).toContain("soundtrack: { src: voiceover, volume: 1, sync: true }");
    const removed = applySceneEdit(out, { field: "meta.set", name: "soundtrack", value: null });
    expect(removed).not.toContain("soundtrack");
    expect(() =>
      applySceneEdit(DOC, { field: "meta.set", name: "soundtrack", value: { volume: 1 } }),
    ).toThrow("soundtrack.src is required");
    expect(() => applySceneEdit(DOC, { field: "meta.set", name: "scenes", value: "x" })).toThrow(
      "not an editable meta field",
    );
  });

  const VOICED = `meta:
  title: Voiced
  voiceover:
    polly:
      voice: Matthew     # the voice
    # how words are said
    say:
      GitHub: Git Hub          # plain respelling
      "42": forty two
      records: {ipa: "rɪˈkɔːrdz"}   # exact sound
scenes:
  - id: a   # the only one
`;
  const setVoiceover = (text, change) => {
    const value = structuredClone(parse(text).meta.voiceover);
    change(value);
    return applySceneEdit(text, { field: "meta.set", name: "voiceover", value });
  };

  it("round-trips a say list byte for byte", () => {
    expect(setVoiceover(VOICED, () => {})).toBe(VOICED);
  });

  it("changes only the voiceover field that changed, around a say list", () => {
    expect(setVoiceover(VOICED, (v) => (v.polly.voice = "Joanna"))).toBe(
      VOICED.replace("Matthew     #", "Joanna #"),
    );
    expect(setVoiceover(VOICED, (v) => (v.scenes = ["a"]))).toBe(
      VOICED.replace("\nscenes:", "\n    scenes: [ a ]\nscenes:"),
    );
  });

  it("edits, adds and removes say entries, keeping the others' comments", () => {
    expect(setVoiceover(VOICED, (v) => (v.say.GitHub = "Git Hubb"))).toBe(
      VOICED.replace("Git Hub          #", "Git Hubb #"),
    );
    expect(setVoiceover(VOICED, (v) => (v.say.AppMap = { ipa: "æp" }))).toBe(
      VOICED.replace("\nscenes:", "\n      AppMap: { ipa: æp }\nscenes:"),
    );
    expect(setVoiceover(VOICED, (v) => delete v.say["42"])).toBe(
      VOICED.replace('      "42": forty two\n', ""),
    );
  });

  it("matches a say key YAML reads as a number", () => {
    const numbered = VOICED.replace('"42"', "42");
    expect(setVoiceover(numbered, (v) => (v.say["42"] = "four two"))).toBe(
      numbered.replace("forty two", "four two"),
    );
  });

  it("gives a first say list a line per word, or keeps to a one-line map's line", () => {
    const block = "meta:\n  voiceover:\n    polly:\n      voice: Matthew # the voice\nscenes: []\n";
    const say = { GitHub: "Git Hub", records: { ipa: "x" } };
    expect(setVoiceover(block, (v) => (v.say = say))).toBe(
      "meta:\n  voiceover:\n    polly:\n      voice: Matthew # the voice\n    say:\n" +
        "      GitHub: Git Hub\n" +
        "      records: { ipa: x }\nscenes: []\n",
    );
    const flow = "meta:\n  voiceover: { polly: { voice: Matthew } }\nscenes: []\n";
    expect(setVoiceover(flow, (v) => (v.say = say))).toBe(
      "meta:\n  voiceover: { polly: { voice: Matthew }, say: { GitHub: Git Hub, records: { ipa: x } } }\n" +
        "scenes: []\n",
    );
  });

  it("takes the voice settings in their provider's block only", () => {
    expect(() => setVoiceover(VOICED, (v) => (v.voice = "Joanna"))).toThrow(
      "meta.voiceover.voice is not a field — meta.voiceover takes: polly, elevenlabs",
    );
    const swapped = setVoiceover(VOICED, (v) => {
      delete v.polly;
      v.elevenlabs = { voice: "abc" };
    });
    expect(parse(swapped).meta.voiceover).toMatchObject({ elevenlabs: { voice: "abc" } });
    expect(swapped).toContain("GitHub: Git Hub          # plain respelling");
  });

  it("sets, flips, and removes meta embedCaptions", () => {
    const off = applySceneEdit(DOC, { field: "meta.set", name: "embedCaptions", value: false });
    expect(off).toContain("  embedCaptions: false\n");
    expect(off).toContain("# FIXTURE — the header comment is load-bearing documentation.");
    const on = applySceneEdit(off, { field: "meta.set", name: "embedCaptions", value: true });
    expect(on).toContain("  embedCaptions: true\n");
    expect(on).not.toContain("embedCaptions: false");
    const cleared = applySceneEdit(on, { field: "meta.set", name: "embedCaptions", value: null });
    expect(cleared).toBe(DOC);
    expect(() =>
      applySceneEdit(DOC, { field: "meta.set", name: "embedCaptions", value: "no" }),
    ).toThrow("meta.embedCaptions must be true or false");
  });

  it("sets and removes the view the player opens in", () => {
    const embed = applySceneEdit(DOC, { field: "meta.set", name: "view", value: "embed" });
    expect(embed).toContain("  view: embed\n");
    const tiktok = applySceneEdit(embed, { field: "meta.set", name: "view", value: "tiktok" });
    expect(tiktok).toContain("  view: tiktok\n");
    expect(tiktok).not.toContain("view: embed");
    expect(applySceneEdit(tiktok, { field: "meta.set", name: "view", value: null })).toBe(DOC);
    expect(() => applySceneEdit(DOC, { field: "meta.set", name: "view", value: "4:3" })).toThrow(
      "meta.view must be one of: tiktok, screens, embed",
    );
  });

  it("sets the TikTok fit for the showcase and for one scene's media", () => {
    const meta = applySceneEdit(DOC, {
      field: "meta.set",
      name: "tiktok",
      value: { fit: "fill", focus: "40%" },
    });
    expect(meta).toContain("  tiktok: { fit: fill, focus: 40% }\n");
    const scene = applySceneEdit(meta, {
      sceneId: "closing",
      field: "scene.set",
      name: "tiktok",
      value: { fit: "fit", bands: "blur" },
    });
    expect(scene).toContain(
      "      alt: The last screenshot\n      tiktok: { fit: fit, bands: blur }\n",
    );
    const removed = applySceneEdit(scene, {
      sceneId: "closing",
      field: "scene.set",
      name: "tiktok",
      value: null,
    });
    expect(removed).toBe(meta);
  });

  it("writes the stage controls' media.tiktok edit like scene.set tiktok", () => {
    const set = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "media.tiktok",
      value: { fit: "fill", focus: "top" },
    });
    expect(set).toContain(
      "      alt: The first screenshot\n      tiktok: { fit: fill, focus: top }\n",
    );
    expect(applySceneEdit(set, { sceneId: "intro", field: "media.tiktok", value: null })).toBe(DOC);
  });

  it("refuses a TikTok fit it can't draw", () => {
    expect(() =>
      applySceneEdit(DOC, { field: "meta.set", name: "tiktok", value: { fit: "stretch" } }),
    ).toThrow('meta.tiktok.fit "stretch" isn\'t a fit — use fill or fit');
    expect(() =>
      applySceneEdit(DOC, { field: "meta.set", name: "tiktok", value: { focus: "150%" } }),
    ).toThrow("isn't a focus");
    expect(() => applySceneEdit(DOC, { field: "meta.set", name: "tiktok", value: "fill" })).toThrow(
      "meta.tiktok must be a map of fit, focus, bands",
    );
  });

  it("sets, overrides per scene, and removes the brand mark", () => {
    const on = applySceneEdit(DOC, {
      field: "meta.set",
      name: "watermark",
      value: { asset: "my-brand-mark", text: "My Brand", position: "top-left", opacity: 0.5 },
    });
    /* One line, like cta and soundtrack. */
    expect(on).toContain(
      "  watermark: { asset: my-brand-mark, text: My Brand, position: top-left, opacity: 0.5 }\n",
    );
    expect(on).toContain("# FIXTURE — the header comment is load-bearing documentation.");

    /* Per scene: false opts a slide out, a map overrides a field or two. */
    const off = applySceneEdit(on, {
      sceneId: "closing",
      field: "scene.set",
      name: "watermark",
      value: false,
    });
    expect(off).toContain("    watermark: false\n");
    const moved = applySceneEdit(off, {
      sceneId: "intro",
      field: "scene.set",
      name: "watermark",
      value: { position: "bottom-right" },
    });
    expect(moved).toContain("    watermark: { position: bottom-right }\n");
    /* An empty text drops the wordmark on one slide; null fields are left out. */
    const imageOnly = applySceneEdit(off, {
      sceneId: "intro",
      field: "scene.set",
      name: "watermark",
      value: { text: "", asset: null },
    });
    expect(imageOnly).toContain('    watermark: { text: "" }\n');

    const cleared = applySceneEdit(
      applySceneEdit(
        applySceneEdit(moved, {
          sceneId: "intro",
          field: "scene.set",
          name: "watermark",
          value: null,
        }),
        {
          sceneId: "closing",
          field: "scene.set",
          name: "watermark",
          value: null,
        },
      ),
      { field: "meta.set", name: "watermark", value: null },
    );
    expect(cleared).toBe(DOC);
  });

  it("refuses a brand mark that would draw wrong or nothing", () => {
    const bad = (value, where = "meta") =>
      applySceneEdit(DOC, {
        ...(where === "meta" ? {} : { sceneId: "intro" }),
        field: `${where}.set`,
        name: "watermark",
        value,
      });
    /* A corner, never a banner. */
    expect(() => bad({ asset: "mark", position: "top-banner" })).toThrow(
      "meta.watermark.position must be a corner",
    );
    expect(() => bad({ asset: "mark", opacity: 50 })).toThrow("between 0 and 1");
    expect(() => bad({ asset: "mark", scale: 9 })).toThrow("between 0.25 and 3");
    /* An inset is a percent of the frame's height, up to half of it. */
    expect(() => bad({ asset: "mark", inset: 13 })).toThrow(
      "meta.watermark.inset must be a height from 0% to 50%",
    );
    expect(() => bad({ asset: "mark", inset: "60%" })).toThrow("inset must be a height");
    expect(() => bad({ asset: "mark", shade: "dark" })).toThrow(
      "meta.watermark.shade must be true, false, or an opacity between 0 and 1",
    );
    expect(bad({ asset: "mark", inset: "13%", shade: true })).toContain(
      "  watermark: { asset: mark, inset: 13%, shade: true }\n",
    );
    expect(() => bad({ asset: "mark", badge: "app-store" })).toThrow(
      "meta.watermark.badge is not a field",
    );
    expect(() => bad({ position: "top-left" })).toThrow(
      "meta.watermark needs an asset, a text wordmark, or both",
    );
    expect(() => bad("my-brand-mark")).toThrow("meta.watermark must be a map of");
    /* true is a scene-only flag: it forces the showcase's mark back on. */
    expect(() => bad(true)).toThrow("meta.watermark must be a map of");
    expect(bad(true, "scene")).toContain("    watermark: true\n");
  });

  it("sets and removes authoring notes on a scene and the meta", () => {
    let out = applySceneEdit(DOC, {
      sceneId: "intro",
      field: "scene.set",
      name: "note",
      value: "Take 2 pending — the current clip clips the last word.",
    });
    out = applySceneEdit(out, { field: "meta.set", name: "notes", value: "Voiceover is stale." });
    expect(out).toContain("note: Take 2 pending — the current clip clips the last word.");
    expect(out).toContain("notes: Voiceover is stale.");
    const cleared = applySceneEdit(out, {
      sceneId: "intro",
      field: "scene.set",
      name: "note",
      value: null,
    });
    expect(cleared).not.toContain("Take 2 pending");
  });

  it("moves a scene, comments riding along", () => {
    const out = applySceneEdit(DOC, { sceneId: "intro", field: "scene.move", index: 1 });
    expect(out.indexOf("id: closing")).toBeLessThan(out.indexOf("id: intro"));
    expect(out).toContain("# Scene one keeps its comment.");
    expect(() => applySceneEdit(DOC, { sceneId: "intro", field: "scene.move", index: 2 })).toThrow(
      "out of range",
    );
  });
});

describe("publish.set", () => {
  const set = (text, edit) => applySceneEdit(text, { field: "publish.set", ...edit });

  it("creates the publish block right after meta, leaving the rest byte for byte", () => {
    const out = set(DOC, { name: "caption", value: "Mirror your iPhone." });
    expect(out).toContain(
      `  soundtrack: { src: "voiceover", volume: 1.0, sync: true }\n\npublish:\n  caption: Mirror your iPhone.\n\nscenes:\n  # Scene one keeps its comment.`,
    );
    expect(out.replace(/\npublish:\n  caption: Mirror your iPhone.\n/, "")).toBe(DOC);
  });

  it("writes hashtags on one line without #, and a caption with line breaks as a block", () => {
    let out = set(DOC, { name: "hashtags", value: ["#iphone", "Tech", "tech"] });
    out = set(out, { name: "caption", value: "Line one\nLine two" });
    expect(out).toContain(
      "publish:\n  hashtags: [ iphone, Tech ]\n  caption: |-\n    Line one\n    Line two\n",
    );
    expect(set(out, { name: "hashtags", value: "#a b, c" })).toContain("hashtags: [ a, b, c ]");
  });

  it("sets an override under its destination", () => {
    const out = set(DOC, { destination: "youtube", name: "title", value: "  A title " });
    expect(out).toContain("publish:\n  youtube:\n    title: A title\n");
  });

  it("removes a field with null or empty text, and the block once it is empty", () => {
    let out = set(DOC, { name: "caption", value: "Shared" });
    out = set(out, { destination: "tiktok", name: "hashtags", value: ["techtok"] });
    out = set(out, { destination: "tiktok", name: "hashtags", value: null });
    expect(out).not.toContain("tiktok");
    expect(out).toContain("caption: Shared");
    expect(set(out, { name: "caption", value: "  " })).toBe(DOC);
    expect(set(DOC, { name: "caption", value: null })).toBe(DOC);
  });

  it("refuses what a destination doesn't use, unknown destinations, and bad hashtags", () => {
    expect(() => set(DOC, { destination: "tiktok", name: "title", value: "x" })).toThrow(
      'publish.tiktok has no field "title" — fields: caption, hashtags',
    );
    expect(() => set(DOC, { destination: "myspace", name: "caption", value: "x" })).toThrow(
      'Unknown destination "myspace"',
    );
    expect(() => set(DOC, { name: "hashtags", value: ["two words"] })).toThrow(
      `"two words" can't be a hashtag`,
    );
    expect(() => set(DOC, { name: "title", value: "a\nb" })).toThrow("A title is one line");
  });
});

/* The edit tool's whitelists against the schema (src/content/showcase-schema.mjs):
 * every field the tool sets is a field there, in the place it writes it,
 * so the two can't drift — a field one knows and the other doesn't is
 * the kind of gap a session falls into. */
describe("the editable fields are schema fields", () => {
  const scene = SHOWCASE_SCHEMA.properties.scenes.items.properties;
  const meta = SHOWCASE_SCHEMA.properties.meta.properties;
  const caption = scene.captions.items.properties;

  it("for scenes, metas and captions", () => {
    for (const [name, spec] of Object.entries(EDITABLE_FIELDS.scene)) {
      /* A field written elsewhere (tiktok → media.tiktok) is checked there. */
      const home = spec.path
        ? spec.path.reduce((at, key) => at.properties[key], { properties: scene })
        : scene[name];
      expect(home, `scene.${name}`).toBeDefined();
      if (spec.kind === "map") {
        for (const key of Object.keys(spec.map))
          expect(home.properties[key], `scene.${name}.${key}`).toBeDefined();
      }
    }
    for (const [name, spec] of Object.entries(EDITABLE_FIELDS.meta)) {
      expect(meta[name], `meta.${name}`).toBeDefined();
      if (spec.kind === "map") {
        for (const key of Object.keys(spec.map))
          expect(meta[name].properties[key], `meta.${name}.${key}`).toBeDefined();
      }
    }
    for (const name of Object.keys(EDITABLE_FIELDS.caption))
      expect(caption[name], `caption.${name}`).toBeDefined();
  });

  /* And the other way: every field of showcase.yaml can be set with
   * edit_showcase, so a session never has to edit the file by hand.
   * Captions are edited with caption.set / insert / delete. */
  it("cover every field of the schema", () => {
    const editable = (fields, where, skip = []) =>
      Object.keys(fields)
        .filter((name) => !skip.includes(name))
        .filter((name) => !(name in EDITABLE_FIELDS[where]))
        .map((name) => `${where}.${name}`);
    expect([
      ...editable(scene, "scene", ["captions"]),
      ...editable(meta, "meta"),
      ...editable(caption, "caption"),
    ]).toEqual([]);
  });
});

describe("scene.set media", () => {
  const set = (value, sceneId = "intro") =>
    applySceneEdit(DOC, { sceneId, field: "scene.set", name: "media", value });

  it("changes one key and leaves the others and the comments alone", () => {
    const out = set({ motion: "zoom-in", fit: "contain" });
    expect(out).toBe(
      DOC.replace(
        "      alt: The first screenshot\n",
        "      alt: The first screenshot\n      motion: zoom-in\n      fit: contain\n",
      ),
    );
  });

  it("removes a key given as null", () => {
    expect(set({ alt: null })).not.toContain("The first screenshot");
  });

  it("swaps an image for a graphic in one edit", () => {
    const out = set({ kind: "graphic", asset: null, graphic: "flow", alt: null });
    expect(out).toContain("kind: graphic\n      graphic: flow");
    expect(out).not.toContain("shot-one");
  });

  it("refuses a key media doesn't take, a bad value, or speed on an image", () => {
    expect(() => set({ zoom: 2 })).toThrow(/scene.media.zoom is not a field — .*motion/);
    expect(() => set({ motion: "spin" })).toThrow(/media.motion/);
    expect(() => set({ speed: 2 })).toThrow(/speed applies to a video/);
    expect(() => set({ kind: null })).toThrow(/needs a kind/);
  });

  it("removes the whole media mapping with null", () => {
    expect(set(null)).not.toContain("shot-one");
  });
});

describe("inserts are checked against the schema", () => {
  it("refuses a scene with a field showcase.yaml doesn't have, or a value of the wrong type", () => {
    const insert = (scene) =>
      applySceneEdit(DOC, { field: "scene.insert", index: 1, scene: { id: "mid", ...scene } });
    expect(() => insert({ theme: "feature", clip: true })).toThrow(
      /The inserted scene doesn't fit showcase.yaml: .*clip/,
    );
    expect(() => insert({ theme: "feature", captions: "one line" })).toThrow(/captions/);
    expect(insert({ theme: "feature", title: "Middle" })).toContain("id: mid");
  });

  it("refuses a caption with a field a caption doesn't have", () => {
    expect(() =>
      applySceneEdit(DOC, {
        sceneId: "intro",
        field: "caption.insert",
        captionIndex: 0,
        caption: { text: "Hi", duration: 900 },
      }),
    ).toThrow(/The inserted caption doesn't fit showcase.yaml: .*duration/);
  });
});

describe("meta.set for the fields without a rule file of their own", () => {
  const set = (name, value) => applySceneEdit(DOC, { field: "meta.set", name, value });

  it("sets a recorded pitch's source, checked against the schema", () => {
    expect(set("source", { video: "take-1", speed: 1.5 })).toMatch(
      /source:\n {4}video: take-1\n {4}speed: 1.5/,
    );
    expect(() => set("source", { speed: 9 })).toThrow(/meta.source.speed: 9 is outside 0.5 to 2/);
  });

  it("sets who the video is for and what it is for, and refuses a goal that isn't one", () => {
    expect(set("audience", "  developers who already use the product ")).toContain(
      "audience: developers who already use the product",
    );
    expect(set("goal", "teach")).toContain("goal: teach");
    expect(
      applySceneEdit(set("goal", "teach"), { field: "meta.set", name: "goal", value: null }),
    ).toBe(DOC);
    expect(() => set("goal", "inspire")).toThrow(
      "meta.goal must be one of: persuade, explain, teach, report",
    );
  });

  it("sets meta.theme overrides and refuses a name theme.yaml doesn't have", () => {
    expect(set("theme", { primary: "#4ade80" })).toContain('primary: "#4ade80"');
    expect(() => set("theme", { glow: "red" })).toThrow(/glow/);
  });

  it("only removes an obsolete scene field", () => {
    const edit = (value) =>
      applySceneEdit(DOC, { sceneId: "intro", field: "scene.set", name: "titleDurationMs", value });
    expect(() => edit(1200)).toThrow(/obsolete .* pass null to remove it/);
    expect(edit(null)).toBe(DOC);
  });
});
