import { describe, expect, it } from "vitest";
import { animationRestingMs, restingMs } from "./caption-rest";

/* The second of three captions. */
const caption = { startMs: 4000, endMs: 9000 };
const part = (delay: number, activeMs: number) => ({ delay, activeMs, endMs: delay + activeMs });

describe("restingMs", () => {
  it("finishes the caption's parts, staggered ones too", () => {
    expect(restingMs(part(4000, 450), caption)).toBe(4450);
    expect(restingMs(part(5600, 500), caption)).toBe(6100);
  });

  it("finishes a part that begins in the caption and runs past its end", () => {
    expect(restingMs(part(8800, 500), caption)).toBe(9300);
  });

  it("keeps an earlier caption's parts finished", () => {
    expect(restingMs(part(1000, 500), caption)).toBe(4000);
    expect(restingMs(part(3900, 500), caption)).toBe(4400);
  });

  it("leaves later captions' parts hidden, at a start rounded either way", () => {
    expect(restingMs(part(9000, 450), caption)).toBe(4000);
    expect(restingMs(part(3333, 450), { startMs: 0, endMs: 10000 / 3 })).toBe(0);
    expect(restingMs(part(6667, 450), { startMs: 3333.3, endMs: 20000 / 3 })).toBe(3333.3);
  });

  it("leaves a slow motion and a loop at the caption's start", () => {
    expect(restingMs(part(0, 12000), caption)).toBe(4000);
    expect(restingMs(part(0, 5000), { startMs: 0, endMs: 5000 })).toBe(0);
    expect(restingMs({ delay: 4500, activeMs: Infinity, endMs: Infinity }, caption)).toBe(4000);
  });
});

describe("animationRestingMs", () => {
  const animation = (fill: FillMode) =>
    ({
      effect: {
        getComputedTiming: () => ({ delay: 4000, activeDuration: 500, endTime: 4500, fill }),
      },
    }) as unknown as Animation;

  it("stops just short of the end when the animation keeps nothing after it", () => {
    expect(animationRestingMs(animation("both"), caption)).toBe(4500);
    expect(animationRestingMs(animation("none"), caption)).toBe(4499);
  });
});
