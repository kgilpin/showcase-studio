/* Where the player's Back and Forward buttons (and the left and right
 * arrow keys) go: one caption at a time, across scenes.
 *
 *   scene 1 ─ caption 1 ─ caption 2 ─┬─ scene 2 ─ caption 1 ─ …
 *             ◄── Back    Forward ──►
 *
 * A scene with one caption, or none, is one step: its start. */
import { captionTimeline } from "./timing.mjs";
import type { Scene } from "./showcases";

type SteppedScene = Pick<Scene, "captions" | "durationMs">;

/** A moment in the showcase: a scene, and the time into it. */
export type Moment = { index: number; atMs: number };

/** Back, pressed later than this into a caption, returns to that
 *  caption's start. Sooner, it goes to the caption before, so pressing
 *  it again and again during playback keeps moving back. */
export const BACK_RESTARTS_AFTER_MS = 1000;

/** The start of each step in a scene. A caption that gets no time of its
 *  own (the ones before it fill the scene) is never on screen, so it
 *  isn't a step. */
function stepStarts(scene: SteppedScene): number[] {
  const starts = captionTimeline(scene)
    .filter((entry) => entry.durationMs > 0 && entry.startMs < scene.durationMs)
    .map((entry) => entry.startMs);
  return starts.length > 0 ? starts : [0];
}

/** When the step that starts at `startMs` begins and ends: at the scene's
 *  next step, or with the scene. */
export function stepWindow(
  scene: SteppedScene,
  startMs: number,
): { startMs: number; endMs: number } {
  return { startMs, endMs: stepStarts(scene).find((ms) => ms > startMs) ?? scene.durationMs };
}

/** Where Forward goes, or undefined at the showcase's last step. */
export function nextStep(scenes: readonly SteppedScene[], from: Moment): Moment | undefined {
  const scene = scenes[from.index];
  const start = scene && stepStarts(scene).find((ms) => ms > from.atMs);
  if (start != null) return { index: from.index, atMs: start };
  return from.index + 1 < scenes.length ? { index: from.index + 1, atMs: 0 } : undefined;
}

/** Where Back goes. At the showcase's first step, that step's start. */
export function previousStep(scenes: readonly SteppedScene[], from: Moment): Moment {
  const scene = scenes[from.index];
  const passed = scene ? stepStarts(scene).filter((ms) => ms <= from.atMs) : [];
  const current = passed.at(-1) ?? 0;
  if (from.atMs - current > BACK_RESTARTS_AFTER_MS) return { index: from.index, atMs: current };
  const before = passed.at(-2);
  if (before != null) return { index: from.index, atMs: before };
  const previous = scenes[from.index - 1];
  if (!previous) return { index: 0, atMs: 0 };
  return { index: from.index - 1, atMs: stepStarts(previous).at(-1) ?? 0 };
}
