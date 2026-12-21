/* More than one synthesized voice in a showcase (issue #112): a scene or
 * a caption names its own voice, over meta.voiceover's. Stand-ins for
 * Polly, ElevenLabs and whisper only: nothing here calls a real voice. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { checkShowcase } from "../src/content/showcase-schema.mjs";
import { applySceneEdit } from "./edit-yaml.mjs";
import { runFfmpeg } from "./ffmpeg.mjs";
import {
  buildVoiceover,
  captionKey,
  planProviders,
  readVoiceOverride,
  readVoiceoverPlan,
  voiceoverStatus,
} from "./voiceover.mjs";

const AWS = { profiles: () => ["default"], regionOf: () => "us-west-2" };
const NO_ENV = {};
const WITH_KEY = { ELEVENLABS_API_KEY: "test-key-not-real" };

/** A clip of a tone as long as the text, in whatever format the file
 *  name asks for, as either provider's stand-in. */
async function tone(text, out) {
  await runFfmpeg([
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `sine=f=440:r=24000:d=${(0.4 + text.length * 0.02).toFixed(3)}`,
    "-ac",
    "1",
    "-f",
    out.includes(".wav") ? "wav" : "mp3",
    out,
  ]);
}

const DIALOGUE = `meta:
  title: Dialogue
  voiceover: { polly: { voice: Matthew, engine: neural } }
scenes:
  - id: him
    theme: statement
    captions:
      - text: Tired of slow builds?
  - id: her
    theme: statement
    voiceover: { polly: { voice: Joanna } }
    captions:
      - text: Try this.
      - text: It's twice as fast.
        voiceover: { polly: { voice: Ruth, engine: generative } }
`;

let library;
let calls;

const write = (text) => writeFileSync(path.join(library, "talk", "showcase.yaml"), text);

function build(options = {}) {
  return buildVoiceover({
    showcasesDir: library,
    showcaseId: "talk",
    synthesize: async (args) => {
      calls.push({
        text: args.text,
        voice: args.voice,
        engine: args.engine,
        model: args.model,
        provider: args.provider,
        file: path.basename(args.out),
      });
      await tone(args.text, args.out);
    },
    transcribe: async () => ({ segments: [] }),
    aws: AWS,
    env: NO_ENV,
    ...options,
  });
}

beforeEach(async () => {
  library = await mkdtemp(path.join(os.tmpdir(), "studio-voices-"));
  mkdirSync(path.join(library, "talk"));
  write(DIALOGUE);
  calls = [];
});

afterEach(async () => {
  await rm(library, { recursive: true, force: true });
});

describe("reading each caption's voice", () => {
  const plan = (meta, scenes) => readVoiceoverPlan({ meta: { voiceover: meta }, scenes });
  const voices = (result) => result.scenes.flatMap((s) => s.captions.map((c) => c.voice));

  it("takes the caption's voice, else the scene's, else the showcase's", () => {
    const result = plan({ polly: { voice: "Matthew", engine: "neural" } }, [
      { id: "a", captions: [{ text: "One" }] },
      {
        id: "b",
        voiceover: { polly: { voice: "Joanna" } },
        captions: [{ text: "Two" }, { text: "Three", voiceover: { polly: { voice: "Ruth" } } }],
      },
    ]);
    expect(result.ok).toBe(true);
    expect(voices(result)).toEqual([
      { provider: "polly", voice: "Matthew", engine: "neural" },
      { provider: "polly", voice: "Joanna", engine: "neural" },
      { provider: "polly", voice: "Ruth", engine: "neural" },
    ]);
  });

  it("starts from the other provider's defaults when the provider changes", () => {
    const result = plan({ elevenlabs: { voice: "el-1", model: "eleven_v4" } }, [
      { id: "a", voiceover: { polly: {} }, captions: [{ text: "One" }] },
      { id: "b", voiceover: { elevenlabs: { voice: "el-2" } }, captions: [{ text: "Two" }] },
    ]);
    expect(voices(result)).toEqual([
      { provider: "polly", voice: "Matthew", engine: "generative" },
      { provider: "elevenlabs", voice: "el-2", model: "eleven_v4" },
    ]);
    const switched = plan({ polly: {} }, [
      { id: "a", voiceover: { elevenlabs: { voice: "el-1" } }, captions: [{ text: "One" }] },
    ]);
    expect(voices(switched)).toEqual([
      { provider: "elevenlabs", voice: "el-1", model: "eleven_multilingual_v2" },
    ]);
  });

  it("refuses a voice block that doesn't read, saying what to write", () => {
    const errors = (voiceover) => {
      const list = [];
      readVoiceOverride(voiceover, { provider: "polly", voice: "Matthew" }, "a voiceover", list);
      return list.join("\n");
    };
    expect(errors({})).toBe("a voiceover names no voice — e.g. {polly: {voice: Joanna}}");
    expect(errors("Joanna")).toMatch(/must be a map/);
    expect(errors({ voice: "Joanna" })).toMatch(/a voiceover.voice goes in a voice block/);
    expect(errors({ track: "x" })).toMatch(/The rest stays in meta.voiceover/);
    expect(errors({ polly: { voice: "A" }, elevenlabs: { voice: "B" } })).toMatch(
      /has polly and elevenlabs/,
    );
    expect(errors({ polly: { profile: "work" } })).toMatch(
      /a voiceover.polly.profile: the AWS profile isn't a showcase setting/,
    );
    expect(errors({ polly: { engine: "loud" } })).toMatch(/engine must be one of/);
    expect(errors({ polly: { voice: "" } })).toMatch(/voice must be text/);
    expect(errors({ elevenlabs: {} })).toMatch(/a voiceover.elevenlabs.voice is required/);
  });

  it("names the scene or caption in the plan's errors, and only for scenes it reads", () => {
    const result = plan({ polly: {}, scenes: ["a"] }, [
      { id: "a", captions: [{ text: "One", voiceover: { polly: { engine: "loud" } } }] },
      { id: "b", voiceover: "nonsense", captions: [{ text: "Two" }] },
    ]);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      "a caption 1 voiceover.polly.engine must be one of: generative, neural, standard, long-form",
    ]);
  });

  it("keeps the showcase voice's clip keys, so nothing cached is made again", () => {
    const result = plan({ polly: { voice: "Joanna" } }, [{ id: "a", captions: [{ text: "Hi" }] }]);
    const [caption] = result.scenes[0].captions;
    expect(captionKey(caption.voice, "Hi")).toBe(captionKey(result.settings, "Hi"));
  });

  it("lists the providers the spoken captions use", () => {
    const result = plan({ polly: {} }, [
      { id: "a", voiceover: { elevenlabs: { voice: "el" } }, captions: [{ text: "One" }] },
    ]);
    expect(planProviders(result)).toEqual(["elevenlabs"]);
  });
});

describe("building a dialogue", () => {
  it("reads each caption in its own voice, on one track", async () => {
    const result = await build();
    expect(result).toMatchObject({ ok: true, synthesized: 3, reused: 0 });
    expect(calls.map(({ text, voice, engine }) => ({ text, voice, engine }))).toEqual([
      { text: "Tired of slow builds?", voice: "Matthew", engine: "neural" },
      { text: "Try this.", voice: "Joanna", engine: "neural" },
      { text: "It's twice as fast.", voice: "Ruth", engine: "generative" },
    ]);
    const words = JSON.parse(
      readFileSync(path.join(library, "talk", "assets", "voiceover.words.json"), "utf8"),
    );
    expect(words.source).toMatch(
      /^AWS Polly neural Matthew, AWS Polly neural Joanna, AWS Polly generative Ruth, built/,
    );
    expect(
      voiceoverStatus({ showcasesDir: library, showcaseId: "talk", aws: AWS, env: NO_ENV }),
    ).toMatchObject({ ok: true, upToDate: true });
  });

  it("makes only the changed scene's clips again when its voice changes", async () => {
    await build();
    calls = [];
    write(
      DIALOGUE.replace(
        "voiceover: { polly: { voice: Joanna } }",
        "voiceover: { polly: { voice: Kendra } }",
      ),
    );
    const status = voiceoverStatus({
      showcasesDir: library,
      showcaseId: "talk",
      aws: AWS,
      env: NO_ENV,
    });
    expect(status.stale).toContain("her caption 1 (to voice)");
    expect(await build()).toMatchObject({ ok: true, synthesized: 1, reused: 2 });
    expect(calls.map((c) => c.voice)).toEqual(["Kendra"]);
  });

  it("mixes providers, and needs each one's setup before it builds", async () => {
    write(
      DIALOGUE.replace(
        "voiceover: { polly: { voice: Joanna } }",
        "voiceover: { elevenlabs: { voice: el-voice } }",
      ),
    );
    const without = voiceoverStatus({
      showcasesDir: library,
      showcaseId: "talk",
      aws: AWS,
      env: NO_ENV,
    });
    expect(without).toMatchObject({
      ok: false,
      problem: expect.stringMatching(/ELEVENLABS_API_KEY/),
    });
    expect(await build()).toMatchObject({ ok: false, error: expect.stringMatching(/ElevenLabs/) });
    expect(calls).toEqual([]);

    const result = await build({ env: WITH_KEY });
    expect(result).toMatchObject({ ok: true, synthesized: 3 });
    expect(
      calls.map(({ provider, voice, file }) => [
        provider,
        voice,
        path.extname(file.replace(/\.partial$/, "")),
      ]),
    ).toEqual([
      [undefined, "Matthew", ".mp3"],
      ["elevenlabs", "el-voice", ".wav"],
      [undefined, "Ruth", ".mp3"],
    ]);
    const cache = readdirSync(path.join(library, ".studio", "build", "voiceover", "talk"));
    expect(cache.filter((f) => f.endsWith(".wav"))).toHaveLength(1);
  });
});

describe("the field", () => {
  it("is in the schema on scenes and captions, with the voice blocks only", () => {
    const doc = {
      meta: { title: "T", voiceover: { polly: {} } },
      scenes: [
        {
          id: "a",
          voiceover: { polly: { voice: "Joanna" } },
          captions: [{ text: "Hi", voiceover: { elevenlabs: { voice: "el" } } }],
        },
      ],
    };
    expect(checkShowcase(doc)).toEqual([]);
    doc.scenes[0].voiceover.polly.region = "eu-west-1";
    expect(checkShowcase(doc).map((p) => p.path)).toEqual(["scenes[0].voiceover.polly.region"]);
  });

  it("is set with scene.set and caption.set", () => {
    const text = "meta:\n  title: T\nscenes:\n  - id: a\n    captions:\n      - text: Hi\n";
    const scene = applySceneEdit(text, {
      field: "scene.set",
      sceneId: "a",
      name: "voiceover",
      value: { polly: { voice: "Joanna" } },
    });
    expect(scene).toContain("voiceover:");
    expect(scene).toContain("voice: Joanna");
    const caption = applySceneEdit(text, {
      field: "caption.set",
      sceneId: "a",
      captionIndex: 0,
      name: "voiceover",
      value: { elevenlabs: { voice: "el" } },
    });
    expect(caption).toMatch(/- text: Hi\n\s+voiceover:/);
    expect(() =>
      applySceneEdit(text, {
        field: "caption.set",
        sceneId: "a",
        captionIndex: 0,
        name: "voiceover",
        value: { polly: { profile: "work" } },
      }),
    ).toThrow(/caption\.voiceover\.polly/);
  });
});
