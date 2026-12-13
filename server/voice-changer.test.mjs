/* ElevenLabs for a recording (issue #114): the Voice Changer, the IPA
 * forms ElevenLabs reads, and the key in a .env file. ElevenLabs is
 * stood in for: no network, no key. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parse } from "yaml";
import { buildMedia, recordingStatus } from "./build-media.mjs";
import { clearElevenLabsKeyCache, findElevenLabsKey, keyInEnvText } from "./elevenlabs-key.mjs";
import { runFfmpeg } from "./ffmpeg.mjs";
import { VOICE_CHANGER_DEFAULT_MODEL, readVoiceChanger, samplesOf } from "./voice-changer.mjs";
import { readVoiceoverPlan, resolveElevenLabs } from "./voiceover.mjs";
import { sayCaption } from "./voiceover-say.mjs";

/* Not a real key: a string to look for in everything the build leaves. */
const KEY = "sk_test_not_a_real_key_0123456789";
const WITH_KEY = { ELEVENLABS_API_KEY: KEY };
const VOICE = "JBFqnCBsd6RMkjVDRZzb";

let library;
beforeEach(async () => {
  library = await mkdtemp(path.join(os.tmpdir(), "studio-voice-changer-"));
  clearElevenLabsKeyCache();
});
afterEach(async () => {
  await rm(library, { recursive: true, force: true });
});

const recorded = (voiceover) => ({
  meta: { source: { audio: "take.wav" }, voiceover },
  scenes: [{ id: "a", take: { from: 0, to: 1 }, captions: [{ text: "Hi." }] }],
});

describe("readVoiceChanger", () => {
  it("is nothing without a recording or without voiceChanger: true", () => {
    expect(readVoiceChanger({ meta: { voiceover: { elevenlabs: { voice: VOICE } } } })).toBe(
      undefined,
    );
    expect(readVoiceChanger(recorded({ elevenlabs: { voice: VOICE } }))).toBe(undefined);
  });

  it("reads the voice, with the speech-to-speech model by default", () => {
    expect(
      readVoiceChanger(recorded({ elevenlabs: { voice: VOICE, voiceChanger: true } })),
    ).toEqual({ ok: true, voice: VOICE, model: VOICE_CHANGER_DEFAULT_MODEL });
    expect(
      readVoiceChanger(
        recorded({
          elevenlabs: { voice: VOICE, voiceChanger: true, model: "eleven_english_sts_v2" },
        }),
      ).model,
    ).toBe("eleven_english_sts_v2");
  });

  it("refuses what doesn't apply to a changed recording", () => {
    const errors = readVoiceChanger(
      recorded({ elevenlabs: { voiceChanger: true, engine: "x" }, track: "t" }),
    ).errors.join("\n");
    expect(errors).toMatch(/meta.voiceover.track doesn't apply/);
    expect(errors).toMatch(/elevenlabs.engine isn't a voice changer setting/);
    expect(errors).toMatch(/elevenlabs.voice is required/);
  });

  it("refuses a scene's or a caption's own voice: the whole recording is one voice", () => {
    const doc = recorded({ elevenlabs: { voice: VOICE, voiceChanger: true } });
    doc.scenes[0].voiceover = { elevenlabs: { voice: "other" } };
    doc.scenes[0].captions[0].voiceover = { polly: { voice: "Joanna" } };
    const errors = readVoiceChanger(doc).errors.join("\n");
    expect(errors).toMatch(/^a has its own voiceover/m);
    expect(errors).toMatch(/^a caption 1 has its own voiceover/m);
  });

  it("is refused for a showcase with no recording", () => {
    const plan = readVoiceoverPlan({
      meta: { voiceover: { elevenlabs: { voice: VOICE, voiceChanger: true } } },
      scenes: [{ id: "a", captions: [{ text: "Hi." }] }],
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.join("\n")).toMatch(/voiceChanger changes the voice of a recording/);
  });
});

describe("an ipa say entry with ElevenLabs", () => {
  const lists = [
    [
      { key: "records", ipa: "rɪˈkɔːrdz" },
      { key: "GitHub", text: "Git Hub" },
    ],
    [],
  ];

  it("is an inline phoneme tag, or the IPA between slashes", () => {
    const say = sayCaption("GitHub records it.", lists);
    expect(say.tagged).toBe('Git Hub <phoneme alphabet="ipa" ph="rɪˈkɔːrdz">records</phoneme> it.');
    expect(say.slashed).toBe("Git Hub /rɪˈkɔːrdz/ it.");
  });

  const planFor = (model) =>
    readVoiceoverPlan(
      {
        meta: {
          voiceover: {
            elevenlabs: { voice: VOICE, model },
            say: { records: { ipa: "rɪˈkɔːrdz" } },
          },
        },
        scenes: [{ id: "a", captions: [{ text: "It records." }] }],
      },
      {},
    );

  it("goes to each model in the form it reads", () => {
    expect(planFor("eleven_flash_v2").scenes[0].captions[0].say.text).toBe(
      'It <phoneme alphabet="ipa" ph="rɪˈkɔːrdz">records</phoneme>.',
    );
    expect(planFor("eleven_flash_v2").warnings).toEqual([]);
    expect(planFor("eleven_v4").scenes[0].captions[0].say.text).toBe("It /rɪˈkɔːrdz/.");
  });

  it("follows a scene's own ElevenLabs model", () => {
    const plan = readVoiceoverPlan({
      meta: {
        voiceover: {
          elevenlabs: { voice: VOICE },
          say: { records: { ipa: "rɪˈkɔːrdz" } },
        },
      },
      scenes: [
        { id: "a", captions: [{ text: "It records." }] },
        {
          id: "b",
          voiceover: { elevenlabs: { voice: VOICE, model: "eleven_flash_v2" } },
          captions: [{ text: "It records." }],
        },
      ],
    });
    expect(plan.scenes.map((scene) => scene.captions[0].say.text)).toEqual([
      "It records.",
      'It <phoneme alphabet="ipa" ph="rɪˈkɔːrdz">records</phoneme>.',
    ]);
    expect(plan.warnings.join("\n")).toMatch(/ElevenLabs' eleven_multilingual_v2,/);
  });

  it("is the word as written for any other model, with a warning naming the ones that read IPA", () => {
    const plan = planFor("eleven_multilingual_v2");
    expect(plan.scenes[0].captions[0].say.text).toBe("It records.");
    expect(plan.warnings.join("\n")).toMatch(/eleven_multilingual_v2.*eleven_flash_v2, eleven_v4/s);
  });
});

describe("the key in a .env file", () => {
  const noGit = () => ({ top: undefined, ignored: false });

  it("reads the one line, in the shapes .env files use", () => {
    expect(keyInEnvText(`OTHER=1\nELEVENLABS_API_KEY=${KEY}\n`)).toBe(KEY);
    expect(keyInEnvText(`export ELEVENLABS_API_KEY="${KEY}"`)).toBe(KEY);
    expect(keyInEnvText(`ELEVENLABS_API_KEY='${KEY}'`)).toBe(KEY);
    expect(keyInEnvText(`ELEVENLABS_API_KEY=${KEY} # mine`)).toBe(KEY);
    expect(keyInEnvText("ELEVENLABS_API_KEY=")).toBe(undefined);
    expect(keyInEnvText("# ELEVENLABS_API_KEY=x")).toBe(undefined);
  });

  it("prefers the environment, then reads the library's .env", () => {
    writeFileSync(path.join(library, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    expect(
      findElevenLabsKey({ env: { ELEVENLABS_API_KEY: "from-env" }, showcasesDir: library }),
    ).toEqual({ key: "from-env", from: "ELEVENLABS_API_KEY" });
    expect(findElevenLabsKey({ env: {}, showcasesDir: library, git: noGit })).toEqual({
      key: KEY,
      from: path.join(library, ".env"),
    });
    expect(findElevenLabsKey({ env: {} })).toEqual({ key: undefined });
  });

  it("reads the git repository's top folder too, when git ignores the file", () => {
    const top = library;
    const showcases = path.join(top, "showcases");
    mkdirSync(showcases);
    writeFileSync(path.join(top, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    const git = () => ({ top, ignored: true });
    expect(findElevenLabsKey({ env: {}, showcasesDir: showcases, git }).key).toBe(KEY);
  });

  it("reads the main checkout's .env for a library in a git worktree", () => {
    const main = path.join(library, "main");
    const worktree = path.join(main, ".claude", "worktrees", "wt");
    const showcases = path.join(worktree, "showcases");
    mkdirSync(showcases, { recursive: true });
    writeFileSync(path.join(main, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    const git = (folder) => ({
      top: folder.startsWith(worktree) ? worktree : main,
      main: folder.startsWith(worktree) ? main : undefined,
      ignored: true,
    });
    expect(findElevenLabsKey({ env: {}, showcasesDir: showcases, git })).toEqual({
      key: KEY,
      from: path.join(main, ".env"),
    });
  });

  it("won't read a .env git would commit, and says so without the key", () => {
    writeFileSync(path.join(library, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    const git = () => ({ top: library, ignored: false });
    const found = findElevenLabsKey({ env: {}, showcasesDir: library, git });
    expect(found.key).toBe(undefined);
    expect(found.problem).toMatch(/git doesn't ignore that file/);
    expect(found.problem).not.toContain(KEY);
  });

  it("is found by the voice setup, against a real git repository", async () => {
    const { spawnSync } = await import("node:child_process");
    if (spawnSync("git", ["init", "-q"], { cwd: library }).status !== 0) return;
    writeFileSync(path.join(library, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    const refused = resolveElevenLabs({ env: {}, showcasesDir: library });
    expect(refused.ok).toBe(false);
    expect(refused.problem).toMatch(/\.gitignore/);
    clearElevenLabsKeyCache();
    writeFileSync(path.join(library, ".gitignore"), ".env\n");
    expect(resolveElevenLabs({ env: {}, showcasesDir: library })).toEqual({ ok: true });
  });

  it("is found from a real git worktree, in the main checkout", async () => {
    const { spawnSync } = await import("node:child_process");
    const run = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8" }).status === 0;
    const main = path.join(library, "main");
    mkdirSync(main);
    if (!run(["init", "-q"], main)) return;
    writeFileSync(path.join(main, ".gitignore"), ".env\n");
    run(["add", ".gitignore"], main);
    if (!run(["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "x"], main))
      return;
    const worktree = path.join(library, "wt");
    if (!run(["worktree", "add", "-q", worktree], main)) return;
    writeFileSync(path.join(main, ".env"), `ELEVENLABS_API_KEY=${KEY}\n`);
    const found = findElevenLabsKey({ env: {}, showcasesDir: worktree });
    expect(found.key).toBe(KEY);
    expect(await realpath(found.from)).toBe(await realpath(path.join(main, ".env")));
  });
});

describe("buildMedia with the Voice Changer", () => {
  const id = "pitch";
  const yamlFile = () => path.join(library, id, "showcase.yaml");
  const SHOWCASE = (voice = VOICE) => `meta:
  title: A recorded pitch
  description: Cut from one take.
  source:
    audio: take.wav
  voiceover:
    elevenlabs:
      voice: ${voice}
      voiceChanger: true

scenes:
  - id: open
    theme: statement
    title: Hello
    take: {from: 0.0, to: 1.5}
    captions:
      - text: one two
  - id: close
    theme: statement
    title: Bye
    take: {from: 2.0, to: 3.0}
    captions:
      - text: three
`;

  beforeEach(async () => {
    mkdirSync(path.join(library, id, "assets"), { recursive: true });
    writeFileSync(yamlFile(), SHOWCASE());
    await runFfmpeg([
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=f=300:r=24000:d=4",
      "-ac",
      "1",
      path.join(library, id, "assets", "take.wav"),
    ]);
  });

  /** ElevenLabs' Voice Changer, stood in for: answers with a WAV a little
   *  shorter than the 2.5 s it was sent. */
  function fakeFetch(requests) {
    return async (url, init) => {
      const form = init.body;
      const audio = form.get("audio");
      requests.push({
        url,
        headers: init.headers,
        model: form.get("model_id"),
        bytes: audio.size,
        name: audio.name,
      });
      const out = path.join(library, `changed-${requests.length}.wav`);
      await runFfmpeg([
        "-v",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=f=600:r=24000:d=2.4",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        out,
      ]);
      return new Response(readFileSync(out), { status: 200 });
    };
  }

  it("sends the cut voiceover once and writes it back as long as the cut", async () => {
    const requests = [];
    const result = await buildMedia({
      showcasesDir: library,
      showcaseId: id,
      env: WITH_KEY,
      fetch: fakeFetch(requests),
    });
    expect(result.ok).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      `https://api.elevenlabs.io/v1/voice-changer/${VOICE}?output_format=wav_24000`,
    );
    expect(requests[0].headers["xi-api-key"]).toBe(KEY);
    expect(requests[0].model).toBe(VOICE_CHANGER_DEFAULT_MODEL);
    expect(requests[0].bytes).toBeGreaterThan(0);

    const track = path.join(library, id, "assets", `${id}-voiceover.mp3`);
    expect(existsSync(track)).toBe(true);
    const own = path.join(library, ".studio", "build", "voice-changer", id, `${id}-voiceover.mp3`);
    /* An mp3 adds up to a frame (1152 samples at 24 kHz, 48 ms) of its own. */
    expect(Math.abs((await samplesOf(track)) - (await samplesOf(own)))).toBeLessThan(1200);
    expect(parse(readFileSync(yamlFile(), "utf8")).scenes.map((s) => s.durationMs)).toEqual([
      1500, 1000,
    ]);

    /* Nothing the build left holds the key. */
    const files = (dir) =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
      );
    for (const file of files(library)) {
      if (statSync(file).size < 1_000_000) expect(readFileSync(file, "latin1")).not.toContain(KEY);
    }
    expect(JSON.stringify(result)).not.toContain(KEY);

    /* Up to date: no second call. */
    const again = await buildMedia({
      showcasesDir: library,
      showcaseId: id,
      env: WITH_KEY,
      fetch: fakeFetch(requests),
    });
    expect(again.ok).toBe(true);
    expect(requests).toHaveLength(1);
    expect(recordingStatus({ showcasesDir: library, showcaseId: id, env: WITH_KEY }).upToDate).toBe(
      true,
    );
  });

  it("makes the voiceover again for another voice", async () => {
    const requests = [];
    await buildMedia({
      showcasesDir: library,
      showcaseId: id,
      env: WITH_KEY,
      fetch: fakeFetch(requests),
    });
    writeFileSync(yamlFile(), SHOWCASE("another-voice"));
    expect(
      recordingStatus({ showcasesDir: library, showcaseId: id, env: WITH_KEY }).stale,
    ).toContain(`${id}-voiceover.mp3`);
  });

  it("asks for the key before anything is built or sent", async () => {
    const requests = [];
    const status = recordingStatus({ showcasesDir: library, showcaseId: id, env: {} });
    expect(status.ok).toBe(false);
    expect(status.problem).toMatch(/No ElevenLabs API key/);
    const result = await buildMedia({
      showcasesDir: library,
      showcaseId: id,
      env: {},
      fetch: fakeFetch(requests),
    });
    expect(result.ok).toBe(false);
    expect(requests).toHaveLength(0);
    expect(existsSync(path.join(library, id, "assets", `${id}-voiceover.mp3`))).toBe(false);
  });

  it("leaves no voiceover when ElevenLabs refuses, and keeps the key out of the error", async () => {
    const refuse = async () =>
      new Response(JSON.stringify({ detail: { message: `voice not found ${KEY}` } }), {
        status: 404,
      });
    await expect(
      buildMedia({ showcasesDir: library, showcaseId: id, env: WITH_KEY, fetch: refuse }),
    ).rejects.toThrow(
      /ElevenLabs answered 404: voice not found \[ELEVENLABS_API_KEY\].*elevenlabs.voice/,
    );
    expect(existsSync(path.join(library, id, "assets", `${id}-voiceover.mp3`))).toBe(false);
  });
});
