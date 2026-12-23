/* A snapshot: how a showcase differs from its template at one export
 * (docs/telemetry.md, "Snapshots"). Pure: it takes parsed YAML and
 * returns the record. No user text goes in it: titles, captions and
 * theme values become ids, counts and key names.
 *
 * A scene "from the template" has a template scene's id. A scene added
 * at the same position, with the same theme, as a template scene that
 * is gone is marked `likelyFrom` that scene: the author renamed it
 * (point-1 → knows-your-app) rather than replacing it. */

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

export function buildSnapshot({
  showcase,
  template,
  theme,
  cover,
  at,
  kind,
  edits,
  name = (id) => id,
}) {
  const meta = showcase.meta || {};
  const scenes = showcase.scenes || [];
  const tScenes = template?.scenes || [];
  const tIds = tScenes.map((s) => s.id);
  const ids = scenes.map((s) => s.id);
  const dropped = tIds.filter((id) => !ids.includes(id));

  const list = scenes.map((s, i) => {
    const fromTemplate = tIds.includes(s.id);
    const t = tScenes[i];
    const likelyFrom =
      !fromTemplate && t && dropped.includes(t.id) && (t.theme ?? null) === (s.theme ?? null)
        ? t.id
        : undefined;
    return {
      id: fromTemplate ? s.id : name(s.id),
      ...(fromTemplate ? {} : { added: true }),
      ...(likelyFrom ? { likelyFrom } : {}),
      theme: s.theme ?? null,
      themeChanged: fromTemplate
        ? (tScenes.find((x) => x.id === s.id)?.theme ?? null) !== (s.theme ?? null)
        : undefined,
      media: s.media?.kind ?? (s.media ? "picture" : "none"),
      captions: (s.captions || []).length,
      captionWords: (s.captions || []).map((c) => words(c.text)),
      titleWords: words(s.title),
      hasCta: Boolean(s.cta),
      ms: sceneMs(s),
    };
  });
  const keptOrder = ids.filter((id) => tIds.includes(id));
  const templateOrder = tIds.filter((id) => ids.includes(id));
  const totalMs = list.reduce((sum, s) => sum + s.ms, 0);

  return {
    at,
    kind,
    template: meta.template || "other",
    goal: meta.goal ?? null,
    view: meta.view ?? null,
    scenes: list,
    dropped,
    reordered: keptOrder.join() !== templateOrder.join(),
    length: {
      ms: totalMs,
      targetMs: meta.targetMs ?? null,
      templateTargetMs: template?.meta?.targetMs ?? null,
    },
    sceneMaxMs: { showcase: meta.sceneMaxMs ?? null, template: template?.meta?.sceneMaxMs ?? null },
    themeOverrides: keyPaths(theme?.extends ? { ...theme, extends: "(another showcase)" } : theme),
    cover: cover
      ? {
          layout: cover.layout ?? cover.default?.layout ?? null,
          overrides: Object.keys(cover).filter((k) => k !== "default" && k !== "layout"),
        }
      : null,
    voiceover: meta.voiceover ? Object.keys(meta.voiceover).filter((k) => k !== "track") : [],
    checksLeft: null, // needs the studio's status rules; not rebuilt after the fact
    edits,
  };
}

/** Which fields changed between two versions of a showcase, per scene,
 *  as names only: { "scene:<id>": ["title", "captions"], meta: [...] }.
 *  Ids are mapped through `name` so added scenes aren't named. */
export function diffFields(before, after, name = (id) => id) {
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
      add(`scene:${name(id)}`, "(added)");
      continue;
    }
    for (const k of new Set([...Object.keys(b), ...Object.keys(s)])) {
      if (k === "durationMs") continue;
      if (k === "captions") {
        const strip = (cs) => JSON.stringify((cs || []).map(({ durationMs, ...c }) => c));
        if (strip(b.captions) !== strip(s.captions)) add(`scene:${name(id)}`, "captions");
      } else if (JSON.stringify(b[k]) !== JSON.stringify(s[k])) add(`scene:${name(id)}`, k);
    }
  }
  for (const id of bScenes.keys()) if (!aScenes.has(id)) add(`scene:${name(id)}`, "(removed)");
  const order = (d) =>
    (d?.scenes || [])
      .map((s) => s.id)
      .filter((id) => bScenes.has(id) && aScenes.has(id))
      .join();
  if (order(before) !== order(after)) add("scenes", "(reordered)");
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
}
