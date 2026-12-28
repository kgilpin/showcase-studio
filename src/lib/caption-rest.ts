/* Where each animation stands after a step to a caption with the player
 * paused: the caption's own parts are shown, though its start is the
 * moment they only begin to appear.
 *
 *   caption        1 ──────────┬─ 2 ──────────────┬─ 3 ────
 *   stepped to                 ▲
 *   part of 1        ▓▓▓       │                  │          finished
 *   parts of 2                 ▓▓▓  ▓▓▓           │          finished
 *   part of 3                  │                  ▓▓▓        still hidden
 *   slow zoom      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓    at 2's start
 *
 * All times are from the scene's start, in milliseconds. */

/** An animation's times, as getComputedTiming gives them. */
export type AnimationTimes = { delay: number; activeMs: number; endMs: number };

/** Caption starts reach a graphic rounded to whole milliseconds
 *  (caption-starts-rules.mjs), so the next caption's parts can begin just
 *  under its start. */
const ROUNDING_MS = 1;

/** The time to put an animation at. One that is as long as the caption is
 *  a motion that goes on (a slow zoom), and one that loops never
 *  finishes: both stay at the caption's start. */
export function restingMs(
  { delay, activeMs, endMs }: AnimationTimes,
  caption: { startMs: number; endMs: number },
): number {
  const later = delay >= caption.endMs - ROUNDING_MS;
  const goesOn = !Number.isFinite(endMs) || activeMs >= caption.endMs - caption.startMs;
  return later || goesOn ? caption.startMs : Math.max(caption.startMs, endMs);
}

/** `restingMs` for a live animation. */
export function animationRestingMs(
  animation: Animation,
  caption: { startMs: number; endMs: number },
): number {
  const timing = animation.effect?.getComputedTiming();
  if (!timing) return caption.startMs;
  const at = restingMs(
    {
      delay: Number(timing.delay ?? 0),
      activeMs: Number(timing.activeDuration ?? 0),
      endMs: Number(timing.endTime ?? 0),
    },
    caption,
  );
  /* An animation that keeps nothing after its end is gone from the page
   * once it finishes, and play couldn't start it again. */
  const keepsEnd = timing.fill === "both" || timing.fill === "forwards";
  return at > caption.startMs && !keepsEnd ? at - 1 : at;
}
