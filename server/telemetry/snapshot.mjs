/* A snapshot: how a showcase differs from the template it started from
 * (docs/telemetry.md, "The snapshot"). Taken when a video or draft
 * export starts and when a post link is recorded, and sent as the data
 * of a `snapshot` event.
 *
 * Pure, apart from pluginVersionFrom: it takes the parsed files and the
 * showcase's record (server/telemetry/scenes.mjs) and returns plain
 * data. No user text goes in it: titles, captions and theme values
 * become counts, key names and template scene ids. A scene is named by
 * its `from`, never by its own id.
 *
 * Ported from the prototype (scripts/telemetry/snapshot.mjs), which had
 * no record and guessed `from` by id and position; here `from` is known. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { resolveCover } from "../../src/content/cover-rules.mjs";
import { showcaseStatus } from "../../src/content/status-rules.mjs";
import { resolveSceneTiming } from "../../src/content/timing.mjs";
import { playerView } from "../../src/lib/export-kinds.mjs";

const words = (text) => (String(text ?? "").match(/\S+/g) || []).length;

/** Which snapshot an export kind takes (SNAPSHOT_REASONS), or undefined
 *  for an export that isn't a video (screenshots, slides, a frame). */
export function snapshotReason(exportKind) {
  if (exportKind === "video" || exportKind === "video-43") return exportKind;
  if (exportKind === "video-draft" || exportKind === "video-43-draft") return "video-draft";
  return undefined;
}

/** The plugin's version, when the studio was started by the
 *  showcase-studio plugin (its folder is CLAUDE_PLUGIN_ROOT). */
export function pluginVersionFrom(env = process.env) {
  const root = env.CLAUDE_PLUGIN_ROOT;
  if (!root) return null;
  try {
    const file = path.join(root, ".claude-plugin", "plugin.json");
    if (!existsSync(file)) return null;
    const version = JSON.parse(readFileSync(file, "utf8"))?.version;
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

/** The key paths a theme.yaml sets, two levels down ("colors.accent"),
 *  never their values. */
function keyPaths(value, prefix = "", depth = 0) {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth > 1) {
    return prefix ? [prefix] : [];
  }
  return Object.entries(value).flatMap(([key, inner]) =>
    keyPaths(inner, prefix ? `${prefix}.${key}` : key, depth + 1),
  );
}

function mediaKind(scene) {
  const media = scene.media;
  if (!media || typeof media !== "object") return "none";
  return typeof media.kind === "string" ? media.kind : "picture";
}

/* As status-rules.mjs's isTitleCard: a statement slide with a title and
 * a picture needs no captions. */
const isTitleCard = (scene) =>
  scene.theme === "statement" && Boolean(scene.title) && mediaKind(scene) !== "none";

/** The ids of the checks still failing, from showcase.yaml and the
 *  server's half of the status (server/showcase-status.mjs): each
 *  check's kind, and `step:<key>` for each step not done. The page's
 *  own warnings (a missing picture) need a loaded page, so they're
 *  left out. */
export function checksLeftOf({ showcase, cover }, serverFacts = {}) {
  try {
    const meta = showcase?.meta ?? {};
    const scenes = Array.isArray(showcase?.scenes) ? showcase.scenes : [];
    const view = playerView(meta.view) ?? "tiktok";
    const destination = view === "embed" ? "youtube43" : "tiktok";
    const made = cover ? resolveCover(cover, destination) : null;
    const content = {
      durationMs: scenes.reduce((sum, s) => sum + resolveSceneTiming(s, meta.pace).durationMs, 0),
      targetMs: meta.targetMs ?? null,
      lengthWarning: null,
      warnings: [],
      view,
      cover: { destination, made: Boolean(made?.picture || made?.headline) },
      scenes: scenes.map((scene, index) => ({
        id: String(scene?.id ?? index),
        number: index + 1,
        title: scene?.title ?? null,
        captions: Array.isArray(scene?.captions) ? scene.captions.length : 0,
        titleCard: isTitleCard(scene ?? {}),
        warnings: [],
        missing: [],
      })),
    };
    const status = showcaseStatus(content, serverFacts ?? {});
    const ids = [
      ...status.checks.map((check) => check.kind),
      ...status.steps
        .filter((step) => step.state !== "ok" && step.key !== "posted")
        .map((step) => `step:${step.key}`),
    ];
    return [...new Set(ids)];
  } catch {
    return null;
  }
}

/** The snapshot itself (the table in docs/telemetry.md):
 *
 *   reason, startedFrom, template, templateVersion, pluginVersion,
 *   goal, view, scenes, dropped, length, themeOverrides, cover, checksLeft
 *
 *  `from` is the record's map of scene id to its `from`; `startTemplate`
 *  is the template the showcase started from, as loaded now (its scenes
 *  are the ones that can be dropped); `currentTemplate` is the one it
 *  names now, for the length target. */
export function buildSnapshot({
  reason,
  showcase,
  theme,
  cover,
  from = {},
  startedFrom = null,
  template = { template: "other" },
  startTemplate,
  currentTemplate,
  pluginVersion = null,
  checksLeft = null,
}) {
  const meta = showcase?.meta ?? {};
  const scenes = (Array.isArray(showcase?.scenes) ? showcase.scenes : []).filter(
    (scene) => scene && typeof scene === "object",
  );
  const list = scenes.map((scene) => {
    const captions = Array.isArray(scene.captions) ? scene.captions : [];
    const origin = from[scene.id];
    return {
      from: typeof origin === "string" ? origin : "added",
      theme: typeof scene.theme === "string" ? scene.theme : null,
      captions: captions.length,
      words: captions.reduce((sum, caption) => sum + words(caption?.text), 0),
      media: mediaKind(scene),
      ms: resolveSceneTiming(scene, meta.pace).durationMs,
    };
  });
  const present = new Set(list.map((scene) => scene.from));
  const dropped = (startTemplate?.scenes ?? [])
    .map((scene) => scene.id)
    .filter((id) => !present.has(id));
  const view = playerView(meta.view) ?? "tiktok";
  const coverDestination = view === "embed" ? "youtube43" : "tiktok";
  const themeKeys = theme && typeof theme === "object" ? theme : {};
  return {
    reason,
    startedFrom,
    template: template.template,
    templateVersion: template.version ?? null,
    pluginVersion,
    goal: typeof meta.goal === "string" ? meta.goal : null,
    view,
    scenes: list,
    dropped,
    length: {
      ms: list.reduce((sum, scene) => sum + scene.ms, 0),
      targetMs: Number.isFinite(meta.targetMs) ? meta.targetMs : null,
      templateTargetMs: currentTemplate?.meta?.targetMs ?? startTemplate?.meta?.targetMs ?? null,
    },
    themeOverrides: keyPaths(themeKeys).filter((key) => key !== "extends"),
    ...(themeKeys.extends ? { themeExtends: true } : {}),
    cover: cover ? { layout: resolveCover(cover, coverDestination).layout } : null,
    checksLeft,
  };
}
