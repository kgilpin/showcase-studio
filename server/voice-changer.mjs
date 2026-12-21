/* A recorded showcase in another voice (issue #114): ElevenLabs' Voice
 * Changer (speech to speech) takes the voiceover cut from the recording
 * and says it again in an ElevenLabs voice, keeping the speaker's timing
 * and delivery. Only the voice changes, so the scene pins, the clips and
 * the karaoke words cut from the recording all still fit.
 *
 *   meta:
 *     source: { video: Interview.MOV, ... }   the recording, as always
 *     voiceover:
 *       elevenlabs:
 *         voice: JBFqnCBsd6RMkjVDRZzb          an ElevenLabs voice id
 *         voiceChanger: true                   change the recording's voice
 *         model: eleven_multilingual_sts_v2    optional (this is the default)
 *
 *   recording ──► build-media.mjs cuts and joins the voiceover, as always
 *                       │  (kept in .studio/build/voice-changer/<showcase>/)
 *                       ▼
 *                 POST /v1/voice-changer/<voice>       one request
 *                       │  wav_24000
 *                       ▼
 *                 padded or trimmed to the cut's exact length
 *                       ▼
 *                 assets/<voiceover>.mp3
 *
 * The block takes voice, model and voiceChanger. Nothing else in
 * meta.voiceover applies (track, say, scenes, timing are for captions
 * read aloud), so any of it is refused, and so is a scene's or a
 * caption's own voiceover: one request makes the whole track, in one
 * voice. ElevenLabs takes at most five
 * minutes in one request; a longer voiceover is refused before anything
 * is sent. The key is found as for the text-to-speech voice
 * (elevenlabs-key.mjs) and never written anywhere. A changed voice or
 * model, or a changed cut, makes the voiceover again: they are in its
 * print in build-media.mjs. */
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runFfmpeg } from "./ffmpeg.mjs";
import { elevenLabsKeyOrThrow, elevenLabsRefusal } from "./voiceover.mjs";

/** The model when the block names none: the one ElevenLabs recommends,
 *  for English too. */
export const VOICE_CHANGER_DEFAULT_MODEL = "eleven_multilingual_sts_v2";
/** The longest audio ElevenLabs converts in one request. */
export const VOICE_CHANGER_MAX_SECONDS = 300;
const URL_BASE = "https://api.elevenlabs.io/v1/voice-changer";
const OUTPUT_FORMAT = "wav_24000";
const OWN_SETTINGS = ["voice", "model", "voiceChanger"];
const RATE = 24000;

/** How many samples a sound file holds at 24 kHz mono, by decoding it:
 *  an mp3's header only estimates its length. */
export async function samplesOf(file, { signal } = {}) {
  const pcm = `${file}.samples.pcm`;
  try {
    await runFfmpeg(
      ["-v", "error", "-y", "-i", file, "-f", "s16le", "-ac", "1", "-ar", String(RATE), pcm],
      { signal },
    );
    return statSync(pcm).size / 2;
  } finally {
    if (existsSync(pcm)) unlinkSync(pcm);
  }
}

/** Reads a recorded showcase's voice changer: undefined when it has none
 *  (no meta.source, or no elevenlabs.voiceChanger: true), else
 *  `{ok: true, voice, model}` or `{ok: false, errors}`. */
export function readVoiceChanger(doc) {
  const raw = doc?.meta?.voiceover;
  if (doc?.meta?.source == null || raw?.elevenlabs?.voiceChanger !== true) return undefined;
  const errors = [];
  for (const key of Object.keys(raw)) {
    if (key !== "elevenlabs") {
      errors.push(
        `meta.voiceover.${key} doesn't apply to a recording's changed voice — the voice ` +
          "changer takes only the elevenlabs block (voice, model, voiceChanger)",
      );
    }
  }
  const block = raw.elevenlabs;
  for (const key of Object.keys(block)) {
    if (!OWN_SETTINGS.includes(key)) {
      errors.push(
        `meta.voiceover.elevenlabs.${key} isn't a voice changer setting — use: ` +
          OWN_SETTINGS.join(", "),
      );
    }
  }
  /* One request makes the whole track, so it is one voice: a scene's
   * or a caption's own voice (issue #112) is for captions read aloud. */
  for (const [i, scene] of (Array.isArray(doc.scenes) ? doc.scenes : []).entries()) {
    const name = typeof scene?.id === "string" && scene.id ? scene.id : `Scene ${i + 1}`;
    if (scene?.voiceover != null) {
      errors.push(
        `${name} has its own voiceover, and the voice changer gives the whole recording one ` +
          "voice (meta.voiceover.elevenlabs.voice) — take the scene's voiceover out",
      );
    }
    for (const [j, caption] of (Array.isArray(scene?.captions) ? scene.captions : []).entries()) {
      if (caption?.voiceover != null) {
        errors.push(
          `${name} caption ${j + 1} has its own voiceover, and the voice changer gives the ` +
            "whole recording one voice (meta.voiceover.elevenlabs.voice) — take it out",
        );
      }
    }
  }
  const text = (key) =>
    typeof block[key] === "string" && block[key].trim() ? block[key].trim() : undefined;
  const voice = text("voice");
  if (!voice) {
    errors.push(
      "meta.voiceover.elevenlabs.voice is required — an ElevenLabs voice id (the user's voice " +
        "library lists them)",
    );
  }
  if (block.model != null && !text("model")) {
    errors.push("meta.voiceover.elevenlabs.model must be text");
  }
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, voice, model: text("model") ?? VOICE_CHANGER_DEFAULT_MODEL };
}

/** Sends `input` (the recording's cut voiceover) through the Voice
 *  Changer and writes the result to `out` as mp3, exactly as long as
 *  `input`. `fetch` is replaceable for tests. Resolves {inputSeconds,
 *  changedSeconds}: how long the voice ElevenLabs sent back was, before
 *  it was fitted. */
export async function changeVoice({
  input,
  out,
  voice,
  model,
  signal,
  fetch = globalThis.fetch,
  env = process.env,
  showcasesDir,
}) {
  const key = elevenLabsKeyOrThrow({ env, showcasesDir });
  const inputSamples = await samplesOf(input, { signal });
  const inputSeconds = inputSamples / RATE;
  if (inputSeconds > VOICE_CHANGER_MAX_SECONDS) {
    throw new Error(
      `The voiceover is ${inputSeconds.toFixed(1)} s long, and ElevenLabs' Voice Changer takes ` +
        `at most ${VOICE_CHANGER_MAX_SECONDS / 60} minutes in one request`,
    );
  }
  const form = new FormData();
  form.append(
    "audio",
    new Blob([readFileSync(input)], { type: "audio/mpeg" }),
    path.basename(input),
  );
  form.append("model_id", model);
  let response;
  try {
    response = await fetch(
      `${URL_BASE}/${encodeURIComponent(voice)}?output_format=${OUTPUT_FORMAT}`,
      {
        method: "POST",
        headers: { "xi-api-key": key, accept: "audio/wav" },
        body: form,
        signal,
      },
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    const said = String(error?.message ?? error)
      .split(key)
      .join("[ELEVENLABS_API_KEY]");
    throw new Error(`ElevenLabs couldn't be reached: ${said}`);
  }
  if (!response.ok) {
    throw await elevenLabsRefusal(response, key, { voiceAt: "meta.voiceover.elevenlabs.voice" });
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length === 0) throw new Error("ElevenLabs answered with no audio");
  const changed = `${out}.changed.wav`;
  try {
    writeFileSync(changed, audio);
    const changedSeconds = (await samplesOf(changed, { signal })) / RATE;
    /* Padded with silence, then cut, to the input's own length: the scene
     * pins were measured on the recording's cut. */
    await runFfmpeg(
      [
        "-v",
        "error",
        "-y",
        "-i",
        changed,
        "-af",
        `aresample=${RATE},apad,atrim=end_sample=${inputSamples}`,
        "-ac",
        "1",
        "-b:a",
        "192k",
        "-f",
        "mp3",
        out,
      ],
      { signal },
    );
    return { inputSeconds, changedSeconds };
  } finally {
    if (existsSync(changed)) unlinkSync(changed);
  }
}
