/* What each item on the showcase's rail says about the work: the status
 * summary (src/content/status-rules.mjs) split up by where you'd deal
 * with it.
 *
 *   Script     ✓ / ○ 2      slides still without captions
 *   Video      ✓ / ! 1      problems to fix: pictures, framing, warnings,
 *                           the length, a voice or recording build that's
 *                           out of date or won't build
 *   Cover      ✓ / ○        the cover for the format's destination
 *   Share      ✓ / ○        exported and posted
 *
 * The marks on Script and Video name the scene their first item is
 * about, so clicking the item can open it. */
import type { ShowcaseStatus, StatusStep, StepState } from "@/content/status-rules.mjs";

export type RailMark = {
  state: StepState;
  /** How many things are left; 0 shows the state alone. */
  count: number;
  /** The hover text: what's left, or what done means. */
  tip: string;
  /** The scene the first thing left is about, when there is one. */
  sceneId?: string | undefined;
};

export type RailMarks = {
  script: RailMark;
  player: RailMark;
  cover: RailMark;
  share: RailMark;
};

export function railMarks(status: ShowcaseStatus): RailMarks {
  const step = (key: StatusStep["key"]) => status.steps.find((s) => s.key === key);

  const script = step("script");
  const unwritten = status.checks.filter((check) => check.kind === "captions");

  const problems = status.checks.filter((check) => check.level === "warn");
  const firstProblem = problems.find((check) => check.sceneId) ?? problems[0];

  const exported = step("exported");
  const posted = step("posted");
  const cover = step("cover");

  return {
    script: {
      state: script?.state ?? "ok",
      count: unwritten.length,
      tip: script?.tip ?? "",
      sceneId: unwritten[0]?.sceneId,
    },
    player: {
      state: problems.length > 0 ? "warn" : "ok",
      count: problems.length,
      tip:
        problems.length === 0
          ? "Nothing to fix in the video"
          : `${problems.length} to fix. Next: ${firstProblem?.message ?? ""}`,
      sceneId: firstProblem?.sceneId || undefined,
    },
    cover: {
      state: cover?.state ?? "todo",
      count: 0,
      tip: cover?.tip ?? "",
    },
    share: {
      state: posted?.state === "ok" ? "ok" : "todo",
      count: 0,
      tip: [
        `Exported: ${exported?.state === "ok" ? "yes" : (exported?.text ?? "not yet")}`,
        `Posted: ${posted?.state === "ok" ? posted.text : "not yet"}`,
      ].join("\n"),
    },
  };
}
