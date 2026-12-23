/* Step 2 of the analysis (docs/telemetry.md, section 6): from checked
 * events, one history per showcase, the numbers per template and the
 * version a showcase started from, and the diagnostics summary.
 *
 *   events ──► leave out team devices
 *          ──► attributePrompts (direct / context)
 *          ──► histories: one per showcaseKey, everything in time order
 *          ──► numbers per <template>@<starting version>     (Q1–Q4)
 *          ──► diagnostics per app version                   (Q6)
 *
 * Pure: no files, no git. report.mjs writes the results.
 *
 * Scene numbers count each scene by its `from` (the template scene it
 * came from, kept through renames), never by its id. "After the first
 * draft" means after the showcase's first snapshot. */
import { attributePrompts } from "./attribute-prompts.mjs";

/** The snapshot object inside a snapshot event. The studio writes it
 *  (docs/telemetry.md, "The snapshot"); every field is read with care,
 *  since older studios may leave some out. */
const snap = (event) => event.data.snapshot ?? {};

const isAdded = (from) => !from || from === "added" || String(from).startsWith("added:");

/** "template@version" from a template name and version. */
export const versionKey = (template, version) => `${template ?? "unknown"}@${version ?? "?"}`;

/** Where a showcase started: the template and version it was made from.
 *  A showcase made blank (`other`) that took a template before its first
 *  draft started from that template: "other" only says no template was
 *  picked yet. */
function startedFrom(h) {
  const firstDraft = h.snapshots[0]?.at ?? "9999";
  if (h.created) {
    const { template, templateVersion } = h.created.data;
    const picked =
      template === "other" &&
      h.switches.find((e) => e.data.fromTemplate === "other" && e.at < firstDraft);
    if (picked) {
      return { template: picked.data.toTemplate, version: picked.data.toVersion, bySwitch: true };
    }
    return { template, version: templateVersion };
  }
  const first = h.snapshots[0] && snap(h.snapshots[0]);
  const s = first?.startedFrom;
  if (s && typeof s === "object")
    return { template: s.template, version: s.version ?? s.templateVersion };
  if (typeof s === "string") {
    const [template, version] = s.split("@");
    return { template, version };
  }
  if (first) return { template: first.template, version: first.templateVersion };
  if (h.switches[0])
    return { template: h.switches[0].data.fromTemplate, version: h.switches[0].data.fromVersion };
  return { template: undefined, version: undefined };
}

/** One history per showcase: { key, device, startedFrom, group, created,
 *  switches, snapshots, edits, toolCalls, prompts: [{ prompt, how }],
 *  shares, timeline } with timeline every event in time order. */
export function buildHistories(events, attributed) {
  const histories = new Map();
  const get = (key, device) => {
    if (!histories.has(key)) {
      histories.set(key, {
        key,
        device,
        created: null,
        switches: [],
        snapshots: [],
        edits: [],
        toolCalls: [],
        prompts: [],
        shares: [],
        timeline: [],
      });
    }
    return histories.get(key);
  };
  for (const e of events) {
    if (e.showcaseKey) {
      const h = get(e.showcaseKey, e.device);
      h.timeline.push({ event: e });
      if (e.type === "showcase_created") h.created ??= e;
      else if (e.type === "template_switched") h.switches.push(e);
      else if (e.type === "snapshot") h.snapshots.push(e);
      else if (e.type === "edit") h.edits.push(e);
      else if (e.type === "share_recorded") h.shares.push(e);
    } else if (e.type === "tool_call") {
      for (const key of e.data.showcases) {
        const h = get(key, e.device);
        h.toolCalls.push(e);
        h.timeline.push({ event: e });
      }
    }
  }
  for (const { prompt, showcaseKey, how } of attributed) {
    const h = get(showcaseKey, prompt.device);
    h.prompts.push({ prompt, how });
    h.timeline.push({ event: prompt, how });
  }
  for (const h of histories.values()) {
    h.timeline.sort((a, b) => a.event.at.localeCompare(b.event.at));
    h.startedFrom = startedFrom(h);
    h.group = versionKey(h.startedFrom.template, h.startedFrom.version);
    h.firstDraftAt = h.snapshots[0]?.at ?? null;
    h.lastSnapshot = h.snapshots.length ? snap(h.snapshots[h.snapshots.length - 1]) : null;
  }
  return histories;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const bump = (obj, key, n = 1) => (obj[key] = (obj[key] || 0) + n);

/** The template's scenes as one showcase got them: the `from` of each
 *  scene at creation, without the added ones. For a showcase that took
 *  its template after creation, the scenes its first snapshot names, kept
 *  or dropped. */
function templateScenes(h) {
  if (h.created && !h.startedFrom.bySwitch) {
    return h.created.data.scenes.filter((f) => !isAdded(f));
  }
  const first = h.snapshots[0] && snap(h.snapshots[0]);
  const named = [...(first?.scenes ?? []).map((x) => x.from), ...(first?.dropped ?? [])];
  return [...new Set(named.filter((f) => !isAdded(f)))];
}

/** The numbers for one group of showcases (one template and starting
 *  version). Each count is of showcases unless it says otherwise. */
export function groupNumbers(list) {
  const withSnapshot = list.filter((h) => h.lastSnapshot);
  const scenes = [];
  for (const h of list) for (const f of templateScenes(h)) if (!scenes.includes(f)) scenes.push(f);

  const dropped = {};
  const added = {};
  for (const h of withSnapshot) {
    const s = h.lastSnapshot;
    const present = new Set((s.scenes ?? []).map((x) => x.from));
    const gone = Array.isArray(s.dropped)
      ? s.dropped
      : templateScenes(h).filter((f) => !present.has(f));
    for (const f of new Set(gone)) bump(dropped, f);
    (s.scenes ?? []).forEach((x, i) => {
      if (isAdded(x.from)) bump(added, `${x.theme ?? "no theme"} at ${i + 1}`);
    });
  }

  const rewritten = {};
  const handEdits = {};
  const handEditShowcases = {};
  for (const h of list) {
    const after = {};
    const byHand = new Set();
    for (const e of h.edits) {
      const scene = isAdded(e.data.scene) ? "added" : e.data.scene;
      if (h.firstDraftAt && e.at > h.firstDraftAt) bump(after, scene);
      if (e.data.source === "ui") {
        bump(handEdits, scene);
        byHand.add(scene);
      }
    }
    for (const [scene, n] of Object.entries(after)) if (n >= 3) bump(rewritten, scene);
    for (const scene of byHand) bump(handEditShowcases, scene);
  }

  const promptsAfterDraft = withSnapshot.map(
    (h) => h.prompts.filter((p) => p.how === "direct" && p.prompt.at > h.firstDraftAt).length,
  );

  let over = 0;
  let measured = 0;
  const overBy = [];
  const checksLeft = {};
  for (const h of withSnapshot) {
    const len = h.lastSnapshot.length ?? {};
    const target = len.targetMs ?? len.templateTargetMs;
    const ms = len.exportedMs ?? len.ms;
    if (Number.isFinite(target) && Number.isFinite(ms) && target > 0) {
      measured++;
      if (ms > target) {
        over++;
        overBy.push(Math.round((100 * (ms - target)) / target));
      }
    }
    for (const id of h.lastSnapshot.checksLeft ?? []) bump(checksLeft, id);
  }

  const switches = {};
  for (const h of list)
    for (const e of h.switches) bump(switches, `${e.data.fromTemplate} → ${e.data.toTemplate}`);

  return {
    showcases: list.length,
    devices: new Set(list.map((h) => h.device)).size,
    withSnapshot: withSnapshot.length,
    scenes,
    dropped,
    added,
    rewritten,
    handEdits,
    handEditShowcases,
    promptsAfterDraft: {
      total: promptsAfterDraft.reduce((a, b) => a + b, 0),
      median: median(promptsAfterDraft),
    },
    overLength: { over, measured, medianOverPercent: median(overBy) },
    checksLeft,
    switches,
    goals: countBy(list, (h) => h.lastSnapshot?.goal),
    views: countBy(list, (h) => h.lastSnapshot?.view),
  };
}

function countBy(list, fn) {
  const out = {};
  for (const x of list) {
    const v = fn(x);
    if (v != null) bump(out, v);
  }
  return out;
}

/** Diagnostics (Q6), per app version: how many devices, exports that
 *  finished and failed, builds that failed, errors; and each feature with
 *  the devices that used it. knownFeatures: names to list as unused when
 *  no event names them. */
export function diagnostics(events, { knownFeatures = [] } = {}) {
  const versions = {};
  const features = {};
  const v = (e) =>
    (versions[e.appVersion] ??= {
      devices: new Set(),
      started: 0,
      exportsFinished: 0,
      exportsFailed: {},
      buildsFailed: {},
      errors: {},
      examples: {},
    });
  for (const e of events) {
    if (e.kind !== "diagnostics") continue;
    const row = v(e);
    row.devices.add(e.device);
    const d = e.data;
    const example = (key) => (row.examples[key] ??= d.message);
    if (e.type === "studio_started") row.started++;
    else if (e.type === "export_finished") row.exportsFinished++;
    else if (e.type === "export_failed") {
      const key = `${d.exportKind} / ${d.step} / ${d.code}${d.cancelled ? " (cancelled)" : ""}`;
      bump(row.exportsFailed, key);
      example(`export:${key}`);
    } else if (e.type === "build_failed") {
      const key = `${d.step} / ${d.provider ?? "–"} / ${d.code}`;
      bump(row.buildsFailed, key);
      example(`build:${key}`);
    } else if (e.type === "error") {
      const key = `${d.where} / ${d.code}`;
      bump(row.errors, key);
      example(`error:${key}`);
    } else if (e.type === "feature_used") {
      (features[d.feature] ??= new Set()).add(e.device);
    }
  }
  const perVersion = Object.fromEntries(
    Object.entries(versions)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([version, row]) => {
        const failed = Object.values(row.exportsFailed).reduce((a, b) => a + b, 0);
        const all = failed + row.exportsFinished;
        return [
          version,
          {
            ...row,
            devices: row.devices.size,
            exportsFailedTotal: failed,
            exportFailShare: all ? failed / all : null,
          },
        ];
      }),
  );
  const used = Object.fromEntries(
    Object.entries(features)
      .map(([f, devices]) => [f, devices.size])
      .sort((a, b) => a[1] - b[1]),
  );
  return {
    perVersion,
    features: used,
    unused: knownFeatures.filter((f) => !(f in used)).sort(),
  };
}

/** Everything step 2 works out. teamDevices: device ids to leave out. */
export function analyze(events, { teamDevices = new Set(), knownFeatures = [] } = {}) {
  const kept = events.filter((e) => !teamDevices.has(e.device));
  const { attributed, unattributed } = attributePrompts(kept);
  const histories = buildHistories(kept, attributed);
  const groups = new Map();
  for (const h of histories.values()) {
    if (!groups.has(h.group)) groups.set(h.group, []);
    groups.get(h.group).push(h);
  }
  const numbers = Object.fromEntries(
    [...groups]
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([key, list]) => [key, groupNumbers(list)]),
  );
  const customTemplates = new Map();
  for (const e of kept) if (e.type === "custom_template") customTemplates.set(e.data.hash, e);
  return {
    left: { teamEvents: events.length - kept.length },
    events: kept,
    attributed,
    unattributed,
    histories,
    numbers,
    customTemplates,
    diagnostics: diagnostics(kept, { knownFeatures }),
  };
}
