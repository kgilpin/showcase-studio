/* What a telemetry event may hold (docs/telemetry.md, section 2). Shared
 * by everything that writes, sends, stores or reads one: the studio and
 * the plugin hooks (through the outbox, server/telemetry/outbox.mjs), the
 * telemetry Lambda (cdk/lambda-telemetry), and the analysis scripts
 * (scripts/telemetry). Plain JavaScript with no imports, so each of them
 * can load it.
 *
 * An event has two forms:
 *
 *   outbox form (on this computer)           sent form (on the wire, stored)
 *   { id, at, type, appVersion,              { id, at, type, kind, appVersion,
 *     session?, showcase?, data }              device, session?, showcaseKey?, data }
 *
 * The outbox holds the showcase's own id, which the hooks and the studio
 * know. The sender (server/telemetry) replaces it with showcaseKey =
 * sha256(device + id), adds the device and the kind, and only then sends:
 * a showcase id is the user's own text, so it never leaves the computer.
 * A tool_call's data.showcases is turned into keys the same way.
 *
 * A new event type, or a new field, goes in EVENT_TYPES here first; the
 * Lambda refuses anything this file doesn't know. */

export const TELEMETRY_KINDS = ["templates", "diagnostics"];

/** Most events in one POST /telemetry. */
export const MAX_BATCH = 100;
/** Largest event, as JSON, in bytes. */
export const MAX_EVENT_BYTES = 32 * 1024;
/** How long the server keeps each kind (its TTL), in days. */
export const KEEP_DAYS = { templates: 395, diagnostics: 90 };

export const SNAPSHOT_REASONS = ["video", "video-43", "video-draft", "post"];
export const EDIT_SOURCES = ["ui", "mcp", "outside"];
export const STUDIO_MODES = ["desktop", "plugin", "browser", "linux"];
export const SHARE_PLATFORMS = ["tiktok", "instagram", "youtube", "youtube43"];

/* Field types:
 *   text      a string, at most `max` characters (cleaned before it gets here)
 *   name      a short identifier: a tool, template, field, scene's `from`, code
 *   names     a list of names
 *   count     a whole number, 0 or more
 *   enum      one of `values`
 *   object    any JSON object (a snapshot); MAX_EVENT_BYTES bounds it
 *   showcases a list of showcase ids (outbox) or showcase keys (sent)
 * A field marked optional may be left out. */
const text = (max) => ({ type: "text", max });
const name = { type: "name" };
const names = { type: "names" };
const count = { type: "count" };
const oneOf = (values) => ({ type: "enum", values });
const optional = (field) => ({ ...field, optional: true });

/** Every event type: its kind, who sends it, whether it belongs to a
 *  Claude session or a showcase, and its data fields. */
export const EVENT_TYPES = {
  /* ---------- template data: free users only ---------- */
  prompt: {
    kind: "templates",
    from: "hook",
    session: true,
    data: { text: text(1000), redactions: count },
  },
  tool_call: {
    kind: "templates",
    from: "hook",
    session: true,
    /* fields: what the call changed, as field names without any scene's id
     * ("captions", "title", "meta.targetMs"): a scene id is the user's own
     * text, and the hook can't know a scene's `from`. The studio's own
     * edit events say which scene. */
    data: { tool: name, showcases: { type: "showcases" }, fields: names },
  },
  showcase_created: {
    kind: "templates",
    from: "studio",
    showcase: true,
    /* scenes: each scene's `from`, in order: a template scene id, or "added". */
    data: { template: name, templateVersion: optional(name), scenes: names },
  },
  template_switched: {
    kind: "templates",
    from: "studio",
    showcase: true,
    data: {
      fromTemplate: name,
      fromVersion: optional(name),
      toTemplate: name,
      toVersion: optional(name),
    },
  },
  edit: {
    kind: "templates",
    from: "studio",
    showcase: true,
    /* scene: the scene's `from`, "added:<hash>" for one the user added, or
     * "meta" for a showcase-wide field. field: the field's path, names only. */
    data: { scene: name, field: name, source: oneOf(EDIT_SOURCES) },
  },
  snapshot: {
    kind: "templates",
    from: "studio",
    showcase: true,
    data: { reason: oneOf(SNAPSHOT_REASONS), snapshot: { type: "object" } },
  },
  share_recorded: {
    kind: "templates",
    from: "studio",
    showcase: true,
    data: { platform: oneOf(SHARE_PLATFORMS) },
  },
  custom_template: {
    kind: "templates",
    from: "studio",
    /* hash: of the file's text, as other events name it ("custom:<hash>").
     * text: the whole file, cleaned. */
    data: { hash: name, text: text(30000) },
  },

  /* ---------- diagnostics: free users, and subscribers who leave it on ---------- */
  studio_started: {
    kind: "diagnostics",
    from: "studio",
    data: { pluginVersion: optional(name), os: name, arch: name, mode: oneOf(STUDIO_MODES) },
  },
  export_finished: {
    kind: "diagnostics",
    from: "studio",
    data: { exportKind: name, ms: count },
  },
  export_failed: {
    kind: "diagnostics",
    from: "studio",
    data: {
      exportKind: name,
      step: name,
      code: name,
      message: text(500),
      cancelled: optional(count),
    },
  },
  build_failed: {
    kind: "diagnostics",
    from: "studio",
    data: { step: name, provider: optional(name), code: name, message: text(500) },
  },
  error: {
    kind: "diagnostics",
    from: "studio",
    /* where: "page" or a server module's name. */
    data: { where: name, code: name, message: text(500) },
  },
  feature_used: {
    kind: "diagnostics",
    from: "studio",
    /* At most once per feature per day (the studio keeps the dates). */
    data: { feature: name },
  },
};

/** The kind of an event type, or undefined for one this file doesn't know. */
export const kindOf = (type) => EVENT_TYPES[type]?.kind;

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:@/#-]{0,127}$/;
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function checkField(key, spec, value, form) {
  if (value === undefined) return spec.optional ? null : `data.${key} is missing`;
  switch (spec.type) {
    case "text":
      return typeof value === "string" && value.length <= spec.max
        ? null
        : `data.${key} must be text of at most ${spec.max} characters`;
    case "name":
      return typeof value === "string" && NAME.test(value) ? null : `data.${key} must be a name`;
    case "names":
      return Array.isArray(value) && value.every((v) => typeof v === "string" && NAME.test(v))
        ? null
        : `data.${key} must be a list of names`;
    case "count":
      return Number.isInteger(value) && value >= 0 ? null : `data.${key} must be a whole number`;
    case "enum":
      return spec.values.includes(value) ? null : `data.${key} must be ${spec.values.join(", ")}`;
    case "object":
      return value && typeof value === "object" && !Array.isArray(value)
        ? null
        : `data.${key} must be an object`;
    case "showcases":
      return Array.isArray(value) &&
        value.every((v) => typeof v === "string" && (form === "sent" ? ID.test(v) : v.length > 0))
        ? null
        : `data.${key} must be a list of showcase ${form === "sent" ? "keys" : "ids"}`;
    default:
      return `data.${key} has an unknown field type`;
  }
}

/** Checks one event. form: "outbox" (on this computer) or "sent" (on the
 *  wire and stored). Returns null when it's good, else the first problem
 *  in plain words. */
export function eventProblem(event, { form = "sent" } = {}) {
  if (!event || typeof event !== "object" || Array.isArray(event)) return "not an object";
  const spec = EVENT_TYPES[event.type];
  if (!spec) return `unknown type ${JSON.stringify(event.type)}`;
  if (typeof event.id !== "string" || !ID.test(event.id))
    return "id must be 8-64 letters, digits, - or _";
  if (typeof event.at !== "string" || !ISO.test(event.at)) return "at must be an ISO time in UTC";
  if (typeof event.appVersion !== "string" || !NAME.test(event.appVersion)) {
    return "appVersion must be a version";
  }
  const allowed = new Set(["id", "at", "type", "appVersion", "data"]);
  if (spec.session) {
    allowed.add("session");
    if (typeof event.session !== "string" || !ID.test(event.session)) return "session is missing";
  }
  if (form === "sent") {
    for (const key of ["kind", "device"]) allowed.add(key);
    if (event.kind !== spec.kind) return `kind must be ${spec.kind}`;
    if (typeof event.device !== "string" || !ID.test(event.device)) return "device is missing";
  }
  if (spec.showcase) {
    const key = form === "sent" ? "showcaseKey" : "showcase";
    allowed.add(key);
    const value = event[key];
    const good = typeof value === "string" && (form === "sent" ? ID.test(value) : value.length > 0);
    if (!good) return `${key} is missing`;
  }
  for (const key of Object.keys(event)) {
    if (!allowed.has(key)) return `${key} isn't a field of a ${event.type} event`;
  }
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return "data must be an object";
  for (const key of Object.keys(data)) {
    if (!(key in spec.data)) return `data.${key} isn't a field of a ${event.type} event`;
  }
  for (const [key, field] of Object.entries(spec.data)) {
    const problem = checkField(key, field, data[key], form);
    if (problem) return problem;
  }
  if (new TextEncoder().encode(JSON.stringify(event)).length > MAX_EVENT_BYTES) {
    return `larger than ${MAX_EVENT_BYTES} bytes`;
  }
  return null;
}
