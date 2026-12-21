import { describe, expect, it } from "vitest";
import { TITLE_MAX_CHARS, titleLengthWarning, titleTooLong } from "./title-rules.mjs";

describe("title length", () => {
  it("lets a title of a few words through", () => {
    expect(titleTooLong("Before")).toBe(false);
    expect(titleLengthWarning("How to check it")).toBeUndefined();
    expect(titleLengthWarning("x".repeat(TITLE_MAX_CHARS))).toBeUndefined();
  });

  it("warns about a title that wraps to two lines", () => {
    const sentence = "Saving a draft again should update it, but creates a copy";
    expect(titleTooLong(sentence)).toBe(true);
    expect(titleLengthWarning(sentence)).toContain(
      `title is ${sentence.length} characters, so it wraps to two lines`,
    );
  });

  it("counts the title as it is shown, on one line", () => {
    expect(titleTooLong(`  How   to\n check it  `)).toBe(false);
  });
});
