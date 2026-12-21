/* Timing known caption text against the audio (issue #113). The words
 * and times here are the shapes whisper really produced on a dialogue of
 * short lines with pauses between them: first words placed in the pause
 * before their line, words sharing a start, short lines misheard. */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  alignCut,
  alignKnownText,
  assignSpeech,
  detectSilences,
  fitRun,
  matchWords,
  parseSilences,
  similarity,
  speechBetween,
} from "./align-words.mjs";
import { runFfmpeg } from "./ffmpeg.mjs";

const w = (text, startMs, endMs) => ({ text: ` ${text}`, startMs, endMs });

describe("matchWords", () => {
  it("matches the same words one for one", () => {
    const { matches, found } = matchWords(["Scan", "it."], [w("Scan", 0, 1), w("it.", 1, 2)]);
    expect(found).toBe(2);
    expect(matches.map((m) => m.from)).toEqual([0, 1]);
  });

  it("matches a misheard word to the word in its place", () => {
    const { matches, found } = matchWords(
      ["Scan", "the", "code"],
      [w("Scam", 0, 1), w("the", 1, 2), w("code", 2, 3)],
    );
    expect(found).toBe(3);
    expect(matches[0]).toEqual({ from: 0, to: 1, share: [0, 1] });
  });

  it("shares one heard word between two caption words heard as one", () => {
    /* "Earn it" was heard as "ARNIT". */
    const { matches, found } = matchWords(["Earn", "it."], [w("ARNIT.", 0, 600)]);
    expect(found).toBe(2);
    expect(matches[0]).toEqual({ from: 0, to: 1, share: [0, 4 / 6] });
    expect(matches[1]).toEqual({ from: 0, to: 1, share: [4 / 6, 1] });
  });

  it("gives one caption word both of the words it was heard as", () => {
    const { matches } = matchWords(["Pankuri"], [w("Pan", 0, 300), w("curry", 300, 700)]);
    expect(matches[0]).toEqual({ from: 0, to: 2, share: [0, 1] });
  });

  it("skips words that were heard but aren't in the caption", () => {
    const { matches } = matchWords(
      ["share", "it"],
      [w("um", 0, 100), w("share", 100, 300), w("it", 300, 400)],
    );
    expect(matches.map((m) => m.from)).toEqual([1, 2]);
  });
});

describe("similarity", () => {
  it("is 1 for the same letters and less for others", () => {
    expect(similarity("scan", "scan")).toBe(1);
    expect(similarity("scan", "scam")).toBe(0.75);
    expect(similarity("", "x")).toBe(0);
  });
});

describe("speechBetween", () => {
  it("is what the silences leave, inside the window", () => {
    const silences = [
      { startMs: 0, endMs: 1258 },
      { startMs: 1775, endMs: 3072 },
    ];
    expect(speechBetween(silences, 1000, 4000)).toEqual([
      { startMs: 1258, endMs: 1775 },
      { startMs: 3072, endMs: 4000 },
    ]);
    expect(speechBetween([], 0, 500)).toEqual([{ startMs: 0, endMs: 500 }]);
  });
});

describe("assignSpeech", () => {
  const speech = [
    { startMs: 1258, endMs: 1775 },
    { startMs: 3072, endMs: 3321 },
    { startMs: 4921, endMs: 6590 },
  ];

  it("keeps a word whisper put in the pause with its own line", () => {
    /* "it." of "Earn it." was heard at 4.25s, nearer the next line's
     * speech than its own. It belongs with "Earn". */
    const words = [
      { text: "Earn", startMs: 3000, endMs: 3880 },
      { text: "it.", startMs: 4250, endMs: 4680, lineEnd: true },
      { text: "Then", startMs: 5000, endMs: 5250 },
    ];
    expect(assignSpeech(words, speech)).toEqual([1, 1, 2]);
  });

  it("splits a line across a pause when its words say so", () => {
    const words = [
      { text: "Then", startMs: 3080, endMs: 3200 },
      { text: "share", startMs: 3200, endMs: 3300 },
      { text: "the", startMs: 5000, endMs: 5200 },
      { text: "video", startMs: 5200, endMs: 5600 },
      { text: "with", startMs: 5600, endMs: 5800 },
      { text: "everyone.", startMs: 5800, endMs: 6400, lineEnd: true },
    ];
    expect(assignSpeech(words, speech)).toEqual([1, 1, 2, 2, 2, 2]);
  });

  it("moves to the next span of a cut for free", () => {
    /* The gap between two spans is a cut the author made: the word after
     * it is placed by where it was heard, with no pause to pay for. */
    const words = [
      { text: "seven", startMs: 6000, endMs: 6900 },
      { text: "eight", startMs: 8500, endMs: 9400 },
    ];
    const spans = [
      { startMs: 6000, endMs: 7500, group: 0 },
      { startMs: 8500, endMs: 10000, group: 1 },
    ];
    expect(assignSpeech(words, spans)).toEqual([0, 1]);
  });
});

describe("fitRun", () => {
  it("starts a word whisper put in the pause where the speech starts", () => {
    const fitted = fitRun([{ text: "Done.", startMs: 7000, endMs: 8000 }], {
      startMs: 7700,
      endMs: 8000,
    });
    expect(fitted[0]).toMatchObject({ startMs: 7700, endMs: 8000 });
  });

  it("leaves words already inside the speech alone", () => {
    const run = [
      { text: "Scan", startMs: 1300, endMs: 1400 },
      { text: "it.", startMs: 1400, endMs: 1700 },
    ];
    expect(fitRun(run, { startMs: 1258, endMs: 1775 })).toEqual(run);
  });

  it("shares the speech by length when a word would be left with no time", () => {
    const fitted = fitRun(
      [
        { text: "Earn", startMs: 3000, endMs: 3880 },
        { text: "it.", startMs: 4250, endMs: 4680 },
      ],
      { startMs: 3072, endMs: 3321 },
    );
    expect(fitted.map((x) => Math.round(x.startMs))).toEqual([3072, 3238]);
    expect(Math.round(fitted[1].endMs)).toBe(3321);
  });
});

describe("alignKnownText", () => {
  /* What whisper heard for four short lines with pauses between them,
   * and where the speech really is. */
  const heard = [
    w("Scan", 1250, 1330),
    w("it.", 1330, 3000),
    w("Earn", 3000, 3880),
    w("it.", 4250, 4680),
    w("Then", 5000, 5250),
    w("share", 5250, 5560),
    w("the", 5560, 5740),
    w("video.", 5740, 6810),
    w("Done.", 7000, 8000),
  ];
  const speech = speechBetween(
    [
      { startMs: 0, endMs: 1258 },
      { startMs: 1775, endMs: 3072 },
      { startMs: 3321, endMs: 4921 },
      { startMs: 6590, endMs: 7700 },
    ],
    0,
    8000,
  );
  const lines = ["Scan it.", "Earn it.", "Then share the video.", "Done."];

  it("times every caption word inside the speech, spelled as the caption", () => {
    const words = alignKnownText({ lines, heard, speech });
    expect(words.map((x) => x.text)).toEqual([
      " Scan",
      " it.",
      " Earn",
      " it.",
      " Then",
      " share",
      " the",
      " video.",
      " Done.",
    ]);
    for (const word of words) {
      expect(speech.some((s) => word.startMs >= s.startMs && word.endMs <= s.endMs)).toBe(true);
    }
    /* The line whisper started 0.7s early starts with its speech. */
    expect(words.at(-1)).toMatchObject({ startMs: 7700, endMs: 8000 });
  });

  it("takes the caption's spelling over a mishearing", () => {
    const misheard = heard.map((x) => (x.text === " Scan" ? w("Scam", x.startMs, x.endMs) : x));
    const words = alignKnownText({ lines, heard: misheard, speech });
    expect(words[0]).toMatchObject({ text: " Scan", startMs: 1258 });
  });

  it("gives words whisper started together a start each", () => {
    const words = alignKnownText({
      lines: ["one two three"],
      heard: [w("one", 0, 600), w("two", 0, 600), w("three", 0, 600)],
    });
    const starts = words.map((x) => x.startMs);
    expect(new Set(starts).size).toBe(3);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("gives up when the caption isn't what was said", () => {
    expect(
      alignKnownText({ lines: ["something else entirely here"], heard, speech }),
    ).toBeUndefined();
    expect(alignKnownText({ lines: [], heard, speech })).toBeUndefined();
    expect(alignKnownText({ lines, heard: [], speech })).toBeUndefined();
  });
});

describe("alignCut", () => {
  it("aligns a scene's captions within its spans, in the order they play", () => {
    const words = [w("one", 1000, 1400), w("two", 5000, 5400), w("three", 9000, 9400)];
    const aligned = alignCut({
      cut: {
        spans: [
          { from: 8, to: 10 },
          { from: 4, to: 6 },
        ],
      },
      lines: ["three two"],
      words,
      silences: [],
    });
    expect(aligned.map((x) => x.text)).toEqual([" three", " two"]);
    expect(aligned[0].startMs).toBe(9000);
  });

  it("is undefined for a scene with no captions or no take", () => {
    expect(alignCut({ cut: { spans: [{ from: 0, to: 1 }] }, lines: [], words: [] })).toBe(
      undefined,
    );
    expect(alignCut({ cut: { silence: 2 }, lines: ["x"], words: [] })).toBeUndefined();
  });
});

describe("parseSilences", () => {
  it("reads ffmpeg's report, closing a silence still open at the end", () => {
    const report = [
      "[silencedetect @ 0x1] silence_start: 0",
      "[silencedetect @ 0x1] silence_end: 1.26 | silence_duration: 1.26",
      "[silencedetect @ 0x1] silence_start: 6.57488",
    ].join("\n");
    expect(parseSilences(report, { endMs: 8000 })).toEqual([
      { startMs: 0, endMs: 1260 },
      { startMs: 6575, endMs: 8000 },
    ]);
  });
});

describe("detectSilences", () => {
  it("finds the pauses in a real recording", async () => {
    /* Half a second of tone, a second of quiet, half a second of tone. */
    const work = await mkdtemp(path.join(os.tmpdir(), "studio-align-"));
    try {
      const file = path.join(work, "a.wav");
      await runFfmpeg([
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=f=440:d=0.5",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=mono:d=1",
        "-f",
        "lavfi",
        "-i",
        "sine=f=440:d=0.5",
        "-filter_complex",
        "[0:a]aformat=sample_rates=44100:channel_layouts=mono[a];" +
          "[1:a]atrim=duration=1[b];" +
          "[2:a]aformat=sample_rates=44100:channel_layouts=mono[c];" +
          "[a][b][c]concat=n=3:v=0:a=1",
        file,
      ]);
      const silences = await detectSilences(file, { durationMs: 2000 });
      expect(silences).toHaveLength(1);
      expect(silences[0].startMs).toBeGreaterThan(450);
      expect(silences[0].startMs).toBeLessThan(550);
      expect(silences[0].endMs).toBeGreaterThan(1450);
      expect(silences[0].endMs).toBeLessThan(1550);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }, 30_000);

  it("is undefined when ffmpeg finds no sound to measure", async () => {
    const run = async () => "no audio here";
    expect(await detectSilences("x.mp4", { run })).toBeUndefined();
  });
});
