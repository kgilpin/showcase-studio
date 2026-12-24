/* For collect-retro.mjs: a snapshot rebuilt from a showcase's files, in
 * the shape docs/telemetry.md gives ("The snapshot"), and which fields
 * changed between two versions of a showcase. Pure: takes parsed YAML,
 * returns records. No user text goes in them: titles, captions and theme
 * values become counts and key names, and each scene is named by its
 * `from` (the template scene it came from), never by its id. */

const WORDS_PER_SECOND = 2.6;

const words = (s) => (String(s ?? "").match(/\S+/g) || []).length;

function sceneMs(scene) {
  if (Number.isFinite(scene.durationMs)) return scene.durationMs;
  const captions = scene.captions || [];
  const timed = captions.reduce(
    (sum, c) => sum + (Number.isFinite(c.durationMs) ? c.durationMs : 0),
    0,
  );
  if (timed) return timed;
  const w = captions.reduce((sum, c) => sum + words(c.text), 0);
  return Math.round((w / WORDS_PER_SECOND) * 1000);
}

/** Top two levels of a theme.yaml's keys: "colors.accent", not values. */
function keyPaths(obj, prefix = "", depth = 0) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj) || depth > 1)
    return prefix ? [prefix] : [];
  return Object.entries(obj).flatMap(([k, v]) =>
    keyPaths(v, prefix ? `${prefix}.${k}` : k, depth + 1),
  );
}

/** The snapshot object of a snapshot event. fromOf(sceneId) gives a
 *  scene's `from`: a template scene's id, or "added". */
export function buildSnapshot({
  showcase,
  template,
  templateId,
  templateVersion,
  startedFrom,
  startScenes,
  theme,
  cover,
  reason,
  pluginVersion,
  exportedMs,
  fromOf,
}) {
  const meta = showcase.meta || {};
  const scenes = (showcase.scenes || []).map((s) => ({
    from: fromOf(s.id),
    theme: s.theme ?? null,
    media: s.media?.kind ?? (s.media ? "picture" : "none"),
    captions: (s.captions || []).length,
    words: (s.captions || []).reduce((sum, c) => sum + words(c.text), 0),
    ms: sceneMs(s),
  }));
  const present = new Set(scenes.map((s) => s.from));
  return {
    reason,
    startedFrom,
    template: templateId,
    templateVersion,
    ...(pluginVersion && { pluginVersion }),
    goal: meta.goal ?? null,
    view: meta.view ?? null,
    scenes,
    dropped: startScenes.filter((f) => !present.has(f)),
    length: {
      ms: scenes.reduce((sum, s) => sum + s.ms, 0),
      ...(Number.isFinite(exportedMs) && { exportedMs }),
      targetMs: meta.targetMs ?? null,
      templateTargetMs: template?.meta?.targetMs ?? null,
    },
    themeOverrides: keyPaths(theme?.extends ? { ...theme, extends: "(another showcase)" } : theme),
    cover: cover ? (cover.layout ?? cover.default?.layout ?? null) : null,
    // The studio's status rules aren't rebuilt after the fact.
    checksLeft: [],
  };
}

/** Which fields changed between two versions of a showcase, per scene id,
 *  as names only: { "scene:<id>": ["title", "captions"], meta: [...],
 *  scenes: ["order"] }. A scene that appears has field "added"; one that
 *  goes, "removed". */
export function diffFields(before, after) {
  const out = {};
  const add = (key, field) => (out[key] ||= new Set()).add(field);
  const bMeta = before?.meta || {};
  const aMeta = after?.meta || {};
  for (const k of new Set([...Object.keys(bMeta), ...Object.keys(aMeta)])) {
    if (JSON.stringify(bMeta[k]) !== JSON.stringify(aMeta[k])) add("meta", k);
  }
  const bScenes = new Map((before?.scenes || []).map((s) => [s.id, s]));
  const aScenes = new Map((after?.scenes || []).map((s) => [s.id, s]));
  for (const [id, s] of aScenes) {
    const b = bScenes.get(id);
    if (!b) {
      add(`scene:${id}`, "added");
      continue;
    }
    for (const k of new Set([...Object.keys(b), ...Object.keys(s)])) {
      if (k === "durationMs") continue;
      if (k === "captions") {
        const strip = (cs) => JSON.stringify((cs || []).map(({ durationMs, ...c }) => c));
        if (strip(b.captions) !== strip(s.captions)) add(`scene:${id}`, "captions");
      } else if (JSON.stringify(b[k]) !== JSON.stringify(s[k])) add(`scene:${id}`, k);
    }
  }
  for (const id of bScenes.keys()) if (!aScenes.has(id)) add(`scene:${id}`, "removed");
  const order = (d) =>
    (d?.scenes || [])
      .map((s) => s.id)
      .filter((id) => bScenes.has(id) && aScenes.has(id))
      .join();
  if (order(before) !== order(after)) add("scenes", "order");
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
}

/** Each scene's `from` after a change, from the map before it: a scene
 *  keeps its own; a new id at the position of a scene that went away
 *  takes that scene's (a rename); any other new scene is "added", unless
 *  its id is one of the starting template's scenes. */
export function carryFrom(before, after, fromBefore, templateIds) {
  const bScenes = before?.scenes || [];
  const aIds = new Set((after?.scenes || []).map((s) => s.id));
  const next = new Map();
  (after?.scenes || []).forEach((s, i) => {
    if (fromBefore.has(s.id)) next.set(s.id, fromBefore.get(s.id));
    else if (bScenes[i] && !aIds.has(bScenes[i].id) && fromBefore.has(bScenes[i].id))
      next.set(s.id, fromBefore.get(bScenes[i].id));
    else next.set(s.id, templateIds.includes(s.id) ? s.id : "added");
  });
  return next;
}
