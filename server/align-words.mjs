/* Caption word times from the audio, when the caption text is known.
 *
 * Whisper is good at hearing what was said and poor at saying exactly
 * when: on short lines with pauses between them it puts the first word
 * up to a second early, gives several words the same start, and mishears
 * short clips ("scan" as "scam"). On a recorded pitch the captions are
 * what was said, so the transcript only has to say roughly where each
 * caption word is. The audio says exactly where:
 *
 *   caption words ──┐
 *                   ├─ 1. match words ──► each caption word, roughly timed
 *   whisper words ──┘    (matchWords)
 *                                              │
 *   the recording ──► silencedetect ──► speech │ 2. each word goes to the
 *                     (detectSilences)  spans ─┴─► stretch of speech it is
 *                                                  in or nearest, lines kept
 *                                                  together (assignSpeech)
 *                                              │
 *                                              ▼
 *                                3. each stretch's words are fitted inside
 *                                   it: a word whisper put in a pause moves
 *                                   to where the speech starts (fitRun)
 *
 * The spelling always comes from the caption, so the player matches
 * every caption word to a word here. Only ffmpeg (already bundled) and
 * the whisper transcript are needed: nothing new ships with the app.
 *
 * alignKnownText returns undefined when the caption and what whisper
 * heard disagree too much (fewer than half the caption's words found).
 * The caller then keeps whisper's own words for that stretch. */
import { runFfmpeg } from "./ffmpeg.mjs";

/** A word's letters and digits, lower-cased: what two spellings of one
 *  word have in common. */
export const lettersOf = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** How alike two words are, 0 to 1, by edit distance over their letters. */
export function similarity(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

/* What a step of the word match costs. Matching two words costs how
 * unlike they are; leaving a word out costs GAP. Two words heard as one
 * ("Earn it" as "ARNIT") or one heard as two ("Pankuri" as "Pan curry")
 * is matched as a pair, so neither side is left with a gap. */
const GAP = 0.7;
/** What matching as a pair costs on top, so a heard word that isn't in
 *  the caption ("um") is left out rather than joined to its neighbour. */
const PAIR = 0.3;
/** Words at least this alike count as found when deciding whether the
 *  caption and the transcript agree. */
const FOUND = 0.5;

/** Matches known words to heard words, in order (each a string or a
 *  {text}). Returns, for each known
 *  word, `{from, to, share}`: the heard words [from, to) it was matched
 *  to, and which part of their time is its own (share: [start, end) as
 *  fractions). A known word with no heard word gets undefined. Also
 *  returns how many known words were found. */
export function matchWords(known, heard) {
  const textOf = (word) => (typeof word === "string" ? word : word?.text);
  const k = known.map((word) => lettersOf(textOf(word)));
  const h = heard.map((word) => lettersOf(textOf(word)));
  const n = k.length;
  const m = h.length;
  const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  const step = Array.from({ length: n + 1 }, () => new Array(m + 1));
  cost[0][0] = 0;
  const offer = (i, j, value, move) => {
    if (value < cost[i][j]) {
      cost[i][j] = value;
      step[i][j] = move;
    }
  };
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      const here = cost[i][j];
      if (here === Infinity) continue;
      if (i < n) offer(i + 1, j, here + GAP, "known");
      if (j < m) offer(i, j + 1, here + GAP, "heard");
      if (i < n && j < m) offer(i + 1, j + 1, here + 1 - similarity(k[i], h[j]), "one");
      if (i + 1 < n && j < m) {
        offer(
          i + 2,
          j + 1,
          here + PAIR + 2 * (1 - similarity(k[i] + k[i + 1], h[j])),
          "twoHeardAsOne",
        );
      }
      if (i < n && j + 1 < m) {
        offer(
          i + 1,
          j + 2,
          here + PAIR + 2 * (1 - similarity(k[i], h[j] + h[j + 1])),
          "oneHeardAsTwo",
        );
      }
    }
  }
  const out = new Array(n);
  let found = 0;
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const move = step[i][j];
    if (move === "known") {
      i -= 1;
    } else if (move === "heard") {
      j -= 1;
    } else if (move === "one") {
      i -= 1;
      j -= 1;
      out[i] = { from: j, to: j + 1, share: [0, 1] };
      if (similarity(k[i], h[j]) >= FOUND) found += 1;
    } else if (move === "twoHeardAsOne") {
      i -= 2;
      j -= 1;
      const total = k[i].length + k[i + 1].length || 1;
      const cut = k[i].length / total;
      out[i] = { from: j, to: j + 1, share: [0, cut] };
      out[i + 1] = { from: j, to: j + 1, share: [cut, 1] };
      if (similarity(k[i] + k[i + 1], h[j]) >= FOUND) found += 2;
    } else {
      i -= 1;
      j -= 2;
      out[i] = { from: j, to: j + 2, share: [0, 1] };
      if (similarity(k[i], h[j] + h[j + 1]) >= FOUND) found += 1;
    }
  }
  return { matches: out, found };
}

/** Rough times for each known word from what it was matched to. A word
 *  with no match shares the time between its matched neighbours by its
 *  length (or takes a beat beyond them at either end). */
function roughTimes(known, heard, matches) {
  const times = matches.map((match) => {
    if (!match) return undefined;
    const startMs = heard[match.from].startMs;
    const endMs = Math.max(heard[match.to - 1].endMs, startMs);
    const length = endMs - startMs;
    return {
      startMs: startMs + length * match.share[0],
      endMs: startMs + length * match.share[1],
    };
  });
  const BEAT_MS = 300;
  for (let i = 0; i < times.length;) {
    if (times[i]) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < times.length && !times[j]) j += 1;
    const count = j - i;
    const from = i > 0 ? times[i - 1].endMs : (times[j]?.startMs ?? 0) - BEAT_MS * count;
    const to = j < times.length ? times[j].startMs : from + BEAT_MS * count;
    const letters = known.slice(i, j).map((word) => Math.max(1, lettersOf(word).length));
    const total = letters.reduce((a, b) => a + b, 0);
    let used = 0;
    for (let x = i; x < j; x += 1) {
      const startMs = from + (Math.max(0, to - from) * used) / total;
      used += letters[x - i];
      times[x] = { startMs, endMs: from + (Math.max(0, to - from) * used) / total };
    }
    i = j;
  }
  return times;
}

/* What it costs, in milliseconds of distance, to put a line break of
 * speech (a pause) between two words. A pause between two captions is
 * free; after a comma or a full stop it is cheap; inside a phrase it is
 * dear, so a word whisper put in the pause after it stays with its
 * phrase rather than jumping to the next one. */
const PAUSE_IN_PHRASE_MS = 1000;
const PAUSE_AT_PUNCTUATION_MS = 300;

/** Puts each word in a stretch of speech: in order, close to its rough
 *  time, and without splitting a phrase across a pause unless the times
 *  say so. A stretch can carry a `group`: moving to a stretch in a later
 *  group is free, because the gap there is a cut the author made, not a
 *  pause in the speech. Returns each word's stretch index. */
export function assignSpeech(words, speech) {
  const n = words.length;
  const s = speech.length;
  const distance = (word, span) =>
    Math.max(0, span.startMs - word.endMs) + Math.max(0, word.startMs - span.endMs);
  /* best[i][k]: the cheapest way to place words 0..i with word i in
   * stretch k. The stretches only go forward. */
  const best = Array.from({ length: n }, () => new Array(s).fill(Infinity));
  const from = Array.from({ length: n }, () => new Array(s).fill(-1));
  for (let k = 0; k < s; k += 1) best[0][k] = distance(words[0], speech[k]);
  for (let i = 1; i < n; i += 1) {
    const prev = words[i - 1];
    const breakCost = prev.lineEnd
      ? 0
      : /[,.;:?!—–-]["'”’)]*$/.test(prev.text)
        ? PAUSE_AT_PUNCTUATION_MS
        : PAUSE_IN_PHRASE_MS;
    /* The cheapest place for the word before, among the stretches
     * before k: in k's own group (a pause: breakCost) and in earlier
     * groups (a cut: free). */
    const same = { cost: Infinity, at: -1 };
    const earlier = { cost: Infinity, at: -1 };
    for (let k = 0; k < s; k += 1) {
      if (k > 0 && (speech[k].group ?? 0) !== (speech[k - 1].group ?? 0)) {
        if (same.cost < earlier.cost) Object.assign(earlier, same);
        Object.assign(same, { cost: Infinity, at: -1 });
      }
      const here = distance(words[i], speech[k]);
      const offer = (cost, at) => {
        if (cost + here < best[i][k]) {
          best[i][k] = cost + here;
          from[i][k] = at;
        }
      };
      offer(best[i - 1][k], k);
      offer(same.cost + breakCost, same.at);
      offer(earlier.cost, earlier.at);
      if (best[i - 1][k] < same.cost) Object.assign(same, { cost: best[i - 1][k], at: k });
    }
  }
  let k = 0;
  for (let x = 1; x < s; x += 1) if (best[n - 1][x] < best[n - 1][k]) k = x;
  const out = new Array(n);
  for (let i = n - 1; i >= 0; i -= 1) {
    out[i] = k;
    k = from[i][k];
  }
  return out;
}

/** The shortest a word may be and still keep whisper's times for it. */
const SHORTEST_WORD_MS = 40;

/** Fits a run of words (all in one stretch of speech) inside it. Each
 *  word is pulled into the stretch: one whisper placed in the pause
 *  before it starts where the speech starts. When that leaves a word
 *  with almost no time (whisper put it deep in a pause), the run shares
 *  the part of the stretch it covers by the words' lengths instead — or
 *  the whole stretch, when it covers almost none of it. */
export function fitRun(run, span) {
  const clamp = (t) => Math.min(Math.max(t, span.startMs), span.endMs);
  const pulled = run.map((word) => ({
    ...word,
    startMs: clamp(word.startMs),
    endMs: clamp(Math.max(word.endMs, word.startMs)),
  }));
  if (pulled.every((word) => word.endMs - word.startMs >= SHORTEST_WORD_MS)) return pulled;
  let at = pulled[0].startMs;
  let to = Math.max(pulled.at(-1).endMs, at);
  if (to - at < SHORTEST_WORD_MS * run.length) {
    at = span.startMs;
    to = span.endMs;
  }
  const letters = run.map((word) => Math.max(1, lettersOf(word.text).length));
  const total = letters.reduce((a, b) => a + b, 0);
  let used = 0;
  return run.map((word, i) => {
    const startMs = at + ((to - at) * used) / total;
    used += letters[i];
    return { ...word, startMs, endMs: at + ((to - at) * used) / total };
  });
}

/** Words whisper gave the same start share the time up to the next word
 *  by their length, so each one lights up on its own. */
function spreadTies(words) {
  for (let i = 0; i < words.length;) {
    let j = i + 1;
    while (j < words.length && words[j].startMs <= words[i].startMs) j += 1;
    if (j - i > 1) {
      const from = words[i].startMs;
      const to = Math.max(
        j < words.length ? words[j].startMs : words[j - 1].endMs,
        ...words.slice(i, j).map((w) => w.endMs),
      );
      const letters = words.slice(i, j).map((w) => Math.max(1, lettersOf(w.text).length));
      const total = letters.reduce((a, b) => a + b, 0);
      let used = 0;
      for (let x = i; x < j; x += 1) {
        words[x].startMs = from + ((to - from) * used) / total;
        used += letters[x - i];
        words[x].endMs = from + ((to - from) * used) / total;
      }
    }
    i = j;
  }
  return words;
}

/** The stretches of speech in [fromMs, toMs): what is left once the
 *  silences are taken out. */
export function speechBetween(silences, fromMs, toMs) {
  const out = [];
  let at = fromMs;
  for (const silence of [...silences].sort((a, b) => a.startMs - b.startMs)) {
    if (silence.endMs <= at || silence.startMs >= toMs) continue;
    if (silence.startMs > at) out.push({ startMs: at, endMs: silence.startMs });
    at = Math.max(at, silence.endMs);
  }
  if (at < toMs) out.push({ startMs: at, endMs: toMs });
  return out;
}

/** Times known caption text against the audio.
 *
 *  lines    the captions, in the order they are spoken (strings)
 *  heard    whisper's words for the same stretch: [{text, startMs, endMs}]
 *  speech   the stretches of speech there, in order: [{startMs, endMs}]
 *           (speechBetween); empty or missing means the audio said
 *           nothing usable, and whisper's rough times are kept
 *
 *  Returns [{text, startMs, endMs}] — one word per caption word, in the
 *  caption's spelling with a leading space, as the transcript has it —
 *  or undefined when fewer than half the caption's words were heard. */
export function alignKnownText({ lines, heard, speech = [] }) {
  const known = [];
  for (const line of lines ?? []) {
    const words = String(line ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    words.forEach((text, i) => known.push({ text, lineEnd: i === words.length - 1 }));
  }
  const usable = known.filter((word) => lettersOf(word.text));
  if (usable.length === 0 || !heard?.length) return undefined;
  const { matches, found } = matchWords(
    known.map((word) => word.text),
    heard,
  );
  if (found < Math.ceil(usable.length / 2)) return undefined;
  const rough = roughTimes(
    known.map((word) => word.text),
    heard,
    matches,
  ).map((time, i) => ({ ...known[i], ...time }));
  let words = rough;
  if (speech.length > 0) {
    const where = assignSpeech(rough, speech);
    words = [];
    for (let i = 0; i < rough.length;) {
      let j = i + 1;
      while (j < rough.length && where[j] === where[i]) j += 1;
      words.push(...fitRun(rough.slice(i, j), speech[where[i]]));
      i = j;
    }
  }
  return spreadTies(words).map((word) => ({
    text: ` ${word.text}`,
    startMs: Math.round(word.startMs),
    endMs: Math.round(Math.max(word.endMs, word.startMs)),
  }));
}

const MEAN_VOLUME = /mean_volume:\s*(-?[\d.]+|-inf)\s*dB/;

/** Reads silencedetect's report out of ffmpeg's stderr. A silence still
 *  open at the end of the file runs to `endMs`. */
export function parseSilences(stderr, { endMs = Infinity } = {}) {
  const out = [];
  let open;
  for (const line of String(stderr).split("\n")) {
    const start = /silence_start:\s*(-?[\d.]+)/.exec(line);
    if (start) open = Math.max(0, Number(start[1]) * 1000);
    const end = /silence_end:\s*([\d.]+)/.exec(line);
    if (end && open != null) {
      out.push({ startMs: Math.round(open), endMs: Math.round(Number(end[1]) * 1000) });
      open = undefined;
    }
  }
  if (open != null && Number.isFinite(endMs)) out.push({ startMs: Math.round(open), endMs });
  return out;
}

/** How far below the recording's average loudness counts as silence,
 *  and the shortest pause worth finding. The threshold follows the
 *  recording, so a quiet room and a noisy one both work. */
const BELOW_MEAN_DB = 15;
const MIN_SILENCE_S = 0.25;

/** The silences in a recording's sound, [{startMs, endMs}], found by
 *  ffmpeg's silencedetect. Undefined when ffmpeg can't say (no sound).
 *  `run` is for the tests. */
export async function detectSilences(file, { signal, run = runFfmpeg, durationMs } = {}) {
  const probe = async (args) => {
    try {
      return await run(["-hide_banner", "-i", file, "-vn", ...args, "-f", "null", "-"], {
        signal,
      });
    } catch (error) {
      signal?.throwIfAborted();
      return String(error?.message ?? "");
    }
  };
  const mean = MEAN_VOLUME.exec(await probe(["-af", "volumedetect"]))?.[1];
  if (mean == null || mean === "-inf") return undefined;
  const noise = Math.min(-30, Math.max(-60, Number(mean) - BELOW_MEAN_DB));
  const report = await probe(["-af", `silencedetect=noise=${noise}dB:d=${MIN_SILENCE_S}`]);
  return parseSilences(report, { endMs: durationMs });
}

/** One scene of a recorded pitch: its caption words timed against the
 *  master recording, or undefined when they can't be (no captions, or
 *  they don't match what whisper heard there). `cut` is the scene's
 *  spans in seconds; `words` the transcript's words and `silences` the
 *  recording's pauses (detectSilences), both in recording milliseconds.
 *  Without silences each span counts as one stretch of speech. */
export function alignCut({ cut, lines, words, silences }) {
  const spans = (cut?.spans ?? []).map((span) => ({
    fromMs: span.from * 1000,
    toMs: span.to * 1000,
  }));
  if (spans.length === 0 || !lines?.length) return undefined;
  /* In the order the spans play, which need not be the recording's. */
  const heard = spans.flatMap((span) =>
    (words ?? []).filter((word) => word.startMs >= span.fromMs && word.startMs < span.toMs),
  );
  const speech = spans.flatMap((span, group) =>
    speechBetween(silences ?? [], span.fromMs, span.toMs).map((stretch) => ({
      ...stretch,
      group,
    })),
  );
  return alignKnownText({ lines, heard, speech });
}
