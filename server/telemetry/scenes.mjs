/* Where each scene came from, and the template events the studio writes
 * (docs/telemetry.md, section 2, "Template data").
 *
 * Each showcase has a record in <library>/.studio/telemetry/<id>.json,
 * never in showcase.yaml, so it never makes a commit:
 *
 *   {
 *     startedFrom: { template: "feature-explainer", version: 3 },
 *     template:    { template: "feature-explainer", version: 3 },  the template now
 *     from:        { "<scene id>": "point-1" | "added:<token>" },
 *     shape:       what each field held at the last write, as hashes
 *   }
 *
 * `from` is keyed by the scene's id, so a reorder keeps it. A rename or
 * a copy made by the studio (a change-log line naming the edit) carries
 * it over; a scene that appears any other way is added. So a scene
 * renamed in an editor outside the studio loses its `from`.
 *
 * Every write reaches this module one of two ways, and each becomes
 * `edit` events by comparing the files with the shape saved last time:
 *
 *   page edit, Claude's tool ─► change log line (source ui / mcp) ─┐
 *   editor, git, anything else ─► the studio's watcher (outside) ──┴─► noteWrite()
 *                                                                        │ compare with shape
 *                                                                        ▼
 *                                         edit, template_switched, custom_template ─► emit()
 *
 * Claude's edits reach the watcher too, but the change-log line comes
 * first and saves the new shape, so the watcher finds nothing left.
 *
 * Nothing here throws: telemetry must never break an edit. */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { cleanText, knownSecretValues } from "../../src/content/telemetry-clean.mjs";
import {
  OTHER_TEMPLATE,
  findTemplate,
  starterOrigins,
  templateSource,
} from "../showcase-templates.mjs";
import { emit as emitToOutbox, makeEvent } from "./outbox.mjs";
import { buildSnapshot, checksLeftOf, pluginVersionFrom } from "./snapshot.mjs";

/** The folder in a library that holds the records. */
export const RECORDS_DIR = path.join(".studio", "telemetry");
/** The record of the library's own templates already sent. */
/* Starts with a dot: no showcase id does, so it never meets a record. */
const CUSTOM_SENT = ".custom-templates-sent.json";
/** Most characters of a library's own template sent (EVENT_TYPES' limit). */
const CUSTOM_MAX_CHARS = 30000;

export const recordFile = (library, showcaseId) =>
  path.join(library, RECORDS_DIR, `${showcaseId}.json`);

const hash = (value) =>
  createHash("sha256")
    .update(JSON.stringify(value ?? null))
    .digest("hex")
    .slice(0, 16);

/** A new `from` for a scene the user added: a random token, so the
 *  scene's own id (the user's text) is never sent, and a rename keeps it. */
export const addedOrigin = () => `added:${randomBytes(6).toString("hex")}`;
const isAdded = (origin) => typeof origin === "string" && origin.startsWith("added");

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:@/#-]{0,127}$/;
/** A field path as the edit event's `name` field takes it. Paths come
 *  from YAML keys, which an outside editor can make anything. */
function fieldName(parts) {
  const text = parts.join(".").replace(/[^A-Za-z0-9_.:@/#-]/g, "_");
  const name = /^[A-Za-z0-9]/.test(text) ? text : `x${text}`;
  return name.slice(0, 128);
}

/* ---------- reading the files ---------- */

function readYaml(file) {
  try {
    return existsSync(file) ? (parse(readFileSync(file, "utf8")) ?? null) : null;
  } catch {
    return undefined; // half-written or broken: wait for the next write
  }
}

/** The three files a showcase is made of, parsed. showcase is undefined
 *  when it doesn't parse. */
export function readShowcaseFiles(library, showcaseId) {
  const dir = path.join(library, showcaseId);
  return {
    showcase: readYaml(path.join(dir, "showcase.yaml")),
    theme: readYaml(path.join(dir, "theme.yaml")),
    cover: readYaml(path.join(dir, "cover.yaml")),
  };
}

/** Each key path of a mapping, `depth` levels down, with the value's
 *  hash: { "media.asset": "<hash>" }. Lists are one value. */
function fieldHashes(value, depth, prefix = []) {
  const out = {};
  const walk = (v, parts, level) => {
    if (v && typeof v === "object" && !Array.isArray(v) && level < depth) {
      for (const [key, inner] of Object.entries(v)) walk(inner, [...parts, key], level + 1);
    } else if (parts.length > 0) {
      out[fieldName(parts)] = hash(v);
    }
  };
  walk(value, prefix, 0);
  return out;
}

/* A slide's length, and its captions' own, are written by the build
 * (showcase-schema.mjs): not the author's edit. */
function withoutDerived(scene) {
  const { durationMs: _d, ...rest } = scene ?? {};
  if (Array.isArray(rest.captions)) {
    rest.captions = rest.captions.map((caption) => {
      if (!caption || typeof caption !== "object") return caption;
      const { durationMs: _c, ...line } = caption;
      return line;
    });
  }
  return rest;
}

/** What each field of a showcase holds, as hashes: the record's `shape`.
 *  Scenes with no text id are left out (they can't be edited either). */
export function shapeOf({ showcase, theme, cover }) {
  const doc = showcase && typeof showcase === "object" ? showcase : {};
  const scenes = {};
  const order = [];
  for (const scene of Array.isArray(doc.scenes) ? doc.scenes : []) {
    if (!scene || typeof scene.id !== "string" || !scene.id || scenes[scene.id]) continue;
    const { id: _id, ...rest } = withoutDerived(scene);
    scenes[scene.id] = fieldHashes(rest, 2);
    order.push(scene.id);
  }
  const { scenes: _s, ...top } = doc;
  return {
    order,
    scenes,
    meta: fieldHashes(top, 2),
    theme: fieldHashes(theme ?? {}, 2, ["theme"]),
    cover: fieldHashes(cover ?? {}, 3, ["cover"]),
  };
}

const sameFields = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if (a[key] !== b[key]) return false;
  return true;
};

/** The fields that differ between two shapes, as edit events' data
 *  without the source: [{ scene, field }]. `from` names each scene. */
export function changedFields(before, after, from) {
  const out = [];
  const seen = new Set();
  const add = (scene, field) => {
    const key = `${scene}\n${field}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ scene, field });
    }
  };
  const diff = (scene, a = {}, b = {}) => {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[key] !== b[key]) add(scene, key);
    }
  };
  diff("meta", before.meta, after.meta);
  diff("meta", before.theme, after.theme);
  diff("meta", before.cover, after.cover);
  for (const id of after.order) {
    const origin = from[id];
    if (!before.scenes[id]) add(origin, "scene.added");
    else diff(origin, before.scenes[id], after.scenes[id]);
  }
  for (const id of before.order) {
    if (!after.scenes[id] && from[id]) add(from[id], "scene.removed");
  }
  const kept = (shape, other) => shape.order.filter((id) => other.scenes[id]);
  if (kept(before, after).join("\n") !== kept(after, before).join("\n")) {
    add("meta", "scenes.order");
  }
  return out;
}

/* ---------- the record ---------- */

export function readRecord(library, showcaseId) {
  try {
    const file = recordFile(library, showcaseId);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  } catch {
    return null;
  }
}

export function writeRecord(library, showcaseId, record) {
  try {
    const file = recordFile(library, showcaseId);
    mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, `${JSON.stringify(record, null, 2)}\n`);
    renameSync(temp, file);
  } catch {
    // a record that can't be written costs one showcase's data, nothing else
  }
}

/** The template a showcase names, as events name it:
 *  { template: "<id>", version } for a shipped one, "custom:<hash>" for
 *  the library's own (with `text`, the file, for custom_template), and
 *  "other" for none. An id with no file any more stays as it is. */
export function templateNamed(library, id) {
  if (id == null || id === "" || id === OTHER_TEMPLATE) return { template: OTHER_TEMPLATE };
  const source = templateSource(library, String(id));
  if (!source) return { template: fieldName([String(id)]) };
  if (source.source === "library") {
    const digest = createHash("sha256").update(source.text).digest("hex").slice(0, 16);
    return { template: `custom:${digest}`, hash: digest, text: source.text };
  }
  const version = findTemplate(library, String(id))?.version;
  return { template: String(id), ...(version !== undefined ? { version } : {}) };
}

const versionName = (version) => (version === undefined ? undefined : String(version));
const plainTemplate = ({ template, version }) => ({
  template,
  ...(version !== undefined ? { version } : {}),
});

/** A record for a showcase that has none: one made before telemetry, or
 *  whose record was lost. Scenes whose id is one of its template's are
 *  taken to come from it, the best that can be done without its history;
 *  the rest are added. Where it started is unknown. */
export function recordFromFiles(
  library,
  showcaseId,
  files = readShowcaseFiles(library, showcaseId),
) {
  const meta = files.showcase?.meta ?? {};
  const named = templateNamed(library, meta.template);
  const templateIds = new Set(
    (findTemplate(library, String(meta.template ?? ""))?.scenes ?? []).map((s) => s.id),
  );
  const shape = shapeOf(files);
  const from = {};
  for (const id of shape.order) from[id] = templateIds.has(id) ? id : addedOrigin();
  return { startedFrom: null, template: plainTemplate(named), from, shape };
}

/* ---------- carrying `from` through the studio's own edits ---------- */

/** Applies a change-log line's edits to `from` and to the old shape,
 *  so a rename compares the scene with itself, and a copy gets its
 *  source's `from`. Edits are in edit_showcase's form (editForLog). */
function followEdits(record, edits) {
  const { from } = record;
  const shape = record.shape;
  for (const edit of Array.isArray(edits) ? edits : []) {
    if (!edit || typeof edit !== "object") continue;
    if (edit.field === "scene.set" && edit.name === "id" && typeof edit.value === "string") {
      const old = edit.sceneId;
      const next = edit.value;
      if (typeof old !== "string" || !old || old === next) continue;
      if (from[old] !== undefined) from[next] = from[old];
      delete from[old];
      if (shape.scenes[old]) {
        shape.scenes[next] = shape.scenes[old];
        delete shape.scenes[old];
        shape.order = shape.order.map((id) => (id === old ? next : id));
      }
    } else if (edit.field === "scene.insert" && typeof edit.scene?.id === "string") {
      const id = edit.scene.id;
      /* Put back by an undo: it still has its `from`. */
      if (from[id] !== undefined) continue;
      const { id: _id, ...rest } = withoutDerived(edit.scene);
      const fields = fieldHashes(rest, 2);
      const source = shape.order.find((other) => sameFields(shape.scenes[other], fields));
      from[id] = source && from[source] !== undefined ? from[source] : addedOrigin();
    }
  }
}

/* ---------- the events ---------- */

/** The template events of one studio. `getLibrary()` names the library
 *  (it can switch); `appVersion` is the studio's. `emit(event)` writes
 *  one event and returns null or why not (the outbox's emit, by
 *  default); `env` is where the plugin's folder and secrets are read.
 *  Every method returns the events it wrote, for the tests. */
export function createTemplateEvents({
  getLibrary,
  appVersion,
  emit = (event) => emitToOutbox(event),
  env = process.env,
  log = () => {},
}) {
  const send = (type, showcase, data) => {
    const event = makeEvent(type, { appVersion, showcase, data });
    const problem = emit(event);
    if (problem && problem !== "not allowed") log(`telemetry: ${type} not written (${problem})`);
    return problem ? [] : [event];
  };

  /** custom_template, once per version of a library's own template. */
  function sendCustom(named) {
    if (!named.hash) return [];
    const library = getLibrary();
    const file = path.join(library, RECORDS_DIR, CUSTOM_SENT);
    let sent = [];
    try {
      sent = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
    } catch {
      sent = [];
    }
    if (sent.includes(named.hash)) return [];
    const dotenv = [path.join(library, ".env")]
      .filter((f) => existsSync(f))
      .map((f) => {
        try {
          return readFileSync(f, "utf8");
        } catch {
          return "";
        }
      });
    const knownValues = knownSecretValues(env, dotenv);
    /* The cut's own note ("[truncated N chars]") has to fit in the limit
     * too, and so does every byte of the event. */
    let maxChars = CUSTOM_MAX_CHARS - 40;
    let events = [];
    for (let tries = 0; tries < 4 && events.length === 0; tries++) {
      const { text } = cleanText(named.text, { knownValues, maxChars });
      events = send("custom_template", undefined, { hash: named.hash, text });
      maxChars = Math.floor(maxChars / 2);
    }
    if (events.length > 0) {
      try {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, `${JSON.stringify([...sent, named.hash])}\n`);
      } catch {
        // sent again next time: rare, and harmless
      }
    }
    return events;
  }

  /** A showcase was just made (create_showcase, or New in the page).
   *  `template` is the template it was made from (showcase-templates.mjs),
   *  undefined for "other". */
  function created(showcaseId, template) {
    try {
      const library = getLibrary();
      const files = readShowcaseFiles(library, showcaseId);
      const named = templateNamed(library, template?.id);
      const shape = shapeOf(files);
      const origins = starterOrigins(template);
      const from = {};
      shape.order.forEach((id, i) => {
        from[id] = origins[i] === "added" || origins[i] === undefined ? addedOrigin() : origins[i];
      });
      const start = plainTemplate(named);
      writeRecord(library, showcaseId, { startedFrom: start, template: start, from, shape });
      return [
        ...sendCustom(named),
        ...send("showcase_created", showcaseId, {
          template: named.template,
          ...(named.version !== undefined ? { templateVersion: versionName(named.version) } : {}),
          scenes: shape.order.map((id) => (isAdded(from[id]) ? "added" : from[id])),
        }),
      ];
    } catch (error) {
      log(`telemetry: couldn't record a new showcase (${error.message})`);
      return [];
    }
  }

  /** A write to a showcase's files. `source` is ui, mcp or outside;
   *  `edits` is the change-log line's list, when there is one. */
  function noteWrite(showcaseId, source, edits) {
    try {
      const library = getLibrary();
      if (!showcaseId || !existsSync(path.join(library, showcaseId, "showcase.yaml"))) return [];
      const files = readShowcaseFiles(library, showcaseId);
      if (files.showcase === undefined) return [];
      const record = readRecord(library, showcaseId);
      if (!record) {
        /* No shape to compare with: start one now. This write is lost,
         * the ones after it aren't. */
        writeRecord(library, showcaseId, recordFromFiles(library, showcaseId, files));
        return [];
      }
      followEdits(record, edits);
      const shape = shapeOf(files);
      for (const id of shape.order) record.from[id] ??= addedOrigin();
      const events = [];
      for (const { scene, field } of changedFields(record.shape, shape, record.from)) {
        events.push(...send("edit", showcaseId, { scene, field, source }));
      }
      const named = templateNamed(library, files.showcase?.meta?.template);
      const was = record.template ?? { template: OTHER_TEMPLATE };
      if (named.template !== was.template) {
        events.push(...sendCustom(named));
        events.push(
          ...send("template_switched", showcaseId, {
            fromTemplate: was.template,
            ...(was.version !== undefined ? { fromVersion: versionName(was.version) } : {}),
            toTemplate: named.template,
            ...(named.version !== undefined ? { toVersion: versionName(named.version) } : {}),
          }),
        );
      }
      /* Scenes no longer in the showcase keep their `from`, so an undo
       * that puts one back finds it. */
      writeRecord(library, showcaseId, { ...record, template: plainTemplate(named), shape });
      return events;
    } catch (error) {
      log(`telemetry: couldn't note an edit (${error.message})`);
      return [];
    }
  }

  /** A change-log line (server/change-log.mjs): a write by the page or
   *  by Claude's tools to one of a showcase's YAML files. */
  function noteChange(entry) {
    if (entry?.source !== "ui" && entry?.source !== "mcp") return [];
    if (!["showcase.yaml", "theme.yaml", "cover.yaml"].includes(entry.file)) return [];
    return noteWrite(entry.showcaseId, entry.source, entry.file === "showcase.yaml" && entry.edits);
  }

  /** Files of a showcase changed outside the studio (its watcher). */
  const noteOutside = (showcaseId) => noteWrite(showcaseId, "outside");

  /** How the showcase differs from its template now, for `reason`
   *  (SNAPSHOT_REASONS). `serverFacts` is the server's half of its status
   *  (showcase-status.mjs), for checksLeft. */
  function snapshot(showcaseId, reason, { serverFacts } = {}) {
    try {
      const library = getLibrary();
      const files = readShowcaseFiles(library, showcaseId);
      if (!files.showcase) return [];
      let record = readRecord(library, showcaseId);
      if (!record) {
        record = recordFromFiles(library, showcaseId, files);
        writeRecord(library, showcaseId, record);
      }
      const meta = files.showcase.meta ?? {};
      const named = templateNamed(library, meta.template);
      const startId = record.startedFrom?.template;
      const started =
        startId && !String(startId).startsWith("custom:") && startId !== OTHER_TEMPLATE
          ? findTemplate(library, startId)
          : undefined;
      const current = findTemplate(library, String(meta.template ?? ""));
      const snap = buildSnapshot({
        reason,
        showcase: files.showcase,
        theme: files.theme,
        cover: files.cover,
        from: record.from,
        startedFrom: record.startedFrom,
        template: plainTemplate(named),
        startTemplate: started ?? current,
        currentTemplate: current,
        pluginVersion: pluginVersionFrom(env),
        checksLeft: checksLeftOf(files, serverFacts),
      });
      return [...sendCustom(named), ...send("snapshot", showcaseId, { reason, snapshot: snap })];
    } catch (error) {
      log(`telemetry: couldn't take a snapshot (${error.message})`);
      return [];
    }
  }

  /** A post link was recorded: which platform, and a snapshot. */
  function shareRecorded(showcaseId, platform, options) {
    return [
      ...send("share_recorded", showcaseId, { platform }),
      ...snapshot(showcaseId, "post", options),
    ];
  }

  return { created, noteChange, noteOutside, snapshot, shareRecorded };
}
