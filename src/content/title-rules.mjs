/* How long a slide title should be (issue #127).
 *
 * A title tells the viewer where they are in the story: "Before",
 * "After", "How to check it". The picture and the narration do the
 * explaining. A title that tries to sum up the slide becomes a sentence,
 * wraps to two lines in the 4:3 view, and is the hardest thing on the
 * slide to read.
 *
 * Shared by the loader (a warning on each scene, which the page and the
 * validate tool both show) and check_titles (which marks the long ones).
 * Types: title-rules.d.mts.
 */

/** About as many characters as fit on one line of a title in the 4:3
 *  view. A rough limit: the point is a few words, not an exact count. */
export const TITLE_MAX_CHARS = 40;

const oneLine = (title) =>
  String(title ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** True when a title is longer than one line. */
export function titleTooLong(title) {
  return oneLine(title).length > TITLE_MAX_CHARS;
}

/** The loader's warning for a title longer than one line, or undefined. */
export function titleLengthWarning(title) {
  const length = oneLine(title).length;
  if (length <= TITLE_MAX_CHARS) return undefined;
  return (
    `title is ${length} characters, so it wraps to two lines in the 4:3 view. ` +
    `Cut it to a few words (${TITLE_MAX_CHARS} characters at most) that say where the viewer is ` +
    `in the story. The picture and the captions do the explaining.`
  );
}
