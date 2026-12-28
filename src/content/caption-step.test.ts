import { describe, expect, it } from "vitest";
import { BACK_RESTARTS_AFTER_MS, nextStep, previousStep, stepWindow } from "./caption-step";

const scene = (...lengths: number[]) => ({
  durationMs: lengths.reduce((sum, ms) => sum + ms, 0) || 3500,
  captions: lengths.map((durationMs, i) => ({ text: `Line ${i + 1}`, durationMs })),
});

/* Scene 0: three captions, at 0, 2000 and 5000. Scene 1: one caption.
 * Scene 2: none. Scene 3: two, at 0 and 4000. */
const scenes = [scene(2000, 3000, 4000), scene(4000), scene(), scene(4000, 2000)];

describe("nextStep", () => {
  it("goes to the next caption in the scene, from its start or partway", () => {
    expect(nextStep(scenes, { index: 0, atMs: 0 })).toEqual({ index: 0, atMs: 2000 });
    expect(nextStep(scenes, { index: 0, atMs: 1999 })).toEqual({ index: 0, atMs: 2000 });
    expect(nextStep(scenes, { index: 0, atMs: 2000 })).toEqual({ index: 0, atMs: 5000 });
  });

  it("goes from the last caption to the next scene's first", () => {
    expect(nextStep(scenes, { index: 0, atMs: 5000 })).toEqual({ index: 1, atMs: 0 });
  });

  it("takes a scene with one caption, or none, as one step", () => {
    expect(nextStep(scenes, { index: 1, atMs: 0 })).toEqual({ index: 2, atMs: 0 });
    expect(nextStep(scenes, { index: 2, atMs: 1500 })).toEqual({ index: 3, atMs: 0 });
  });

  it("has nowhere to go from the last step", () => {
    expect(nextStep(scenes, { index: 3, atMs: 4000 })).toBeUndefined();
    expect(nextStep(scenes, { index: 3, atMs: 6000 })).toBeUndefined();
  });

  it("splits a scene's time between captions with no time of their own", () => {
    const split = { durationMs: 10000, captions: [{ text: "a" }, { text: "b" }, { text: "c" }] };
    const second = nextStep([split], { index: 0, atMs: 0 })!;
    const third = nextStep([split], second)!;
    expect(second.atMs).toBeCloseTo(10000 / 3);
    expect(third.atMs).toBeCloseTo(20000 / 3);
    expect(nextStep([split], third)).toBeUndefined();
  });

  it("passes over captions that are never on screen", () => {
    const full = { durationMs: 3000, captions: [{ text: "a", durationMs: 3000 }, { text: "b" }] };
    expect(nextStep([full, scene(1000)], { index: 0, atMs: 0 })).toEqual({ index: 1, atMs: 0 });
    expect(previousStep([full, scene(1000)], { index: 1, atMs: 0 })).toEqual({ index: 0, atMs: 0 });
  });
});

describe("previousStep", () => {
  it("goes to the caption before", () => {
    expect(previousStep(scenes, { index: 0, atMs: 5000 })).toEqual({ index: 0, atMs: 2000 });
    expect(previousStep(scenes, { index: 0, atMs: 2000 })).toEqual({ index: 0, atMs: 0 });
  });

  it("goes from a scene's first caption to the last one of the scene before", () => {
    expect(previousStep(scenes, { index: 1, atMs: 0 })).toEqual({ index: 0, atMs: 5000 });
  });

  it("takes a scene with one caption, or none, as one step", () => {
    expect(previousStep(scenes, { index: 3, atMs: 0 })).toEqual({ index: 2, atMs: 0 });
    expect(previousStep(scenes, { index: 2, atMs: 0 })).toEqual({ index: 1, atMs: 0 });
  });

  it("returns to the caption's start when pressed partway through it", () => {
    expect(previousStep(scenes, { index: 0, atMs: 3500 })).toEqual({ index: 0, atMs: 2000 });
    expect(previousStep(scenes, { index: 1, atMs: 3000 })).toEqual({ index: 1, atMs: 0 });
  });

  it("still moves back when pressed again just after landing", () => {
    const soon = BACK_RESTARTS_AFTER_MS - 1;
    expect(previousStep(scenes, { index: 0, atMs: 5000 + soon })).toEqual({ index: 0, atMs: 2000 });
    expect(previousStep(scenes, { index: 1, atMs: soon })).toEqual({ index: 0, atMs: 5000 });
  });

  it("stays at the start of the showcase", () => {
    expect(previousStep(scenes, { index: 0, atMs: 0 })).toEqual({ index: 0, atMs: 0 });
    expect(previousStep(scenes, { index: 0, atMs: 500 })).toEqual({ index: 0, atMs: 0 });
  });
});

describe("stepWindow", () => {
  it("ends at the next caption, or with the scene", () => {
    expect(stepWindow(scenes[0]!, 2000)).toEqual({ startMs: 2000, endMs: 5000 });
    expect(stepWindow(scenes[0]!, 5000)).toEqual({ startMs: 5000, endMs: 9000 });
    expect(stepWindow(scenes[2]!, 0)).toEqual({ startMs: 0, endMs: 3500 });
  });
});
