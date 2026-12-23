/* Step 1 of the analysis (docs/telemetry.md, section 6): every event
 * stored since the last pull, read from the events table's byDay index.
 *
 *   byDay index:  pk = <kind>#<yyyy-mm-dd>   sk = <at>#<id>
 *
 *   for each kind (templates, diagnostics):
 *     for each day from the day the last pull stopped to today:
 *       Query pk = <kind>#<day> and sk > where the last pull stopped
 *
 * The first pull goes back as far as the table keeps that kind
 * (KEEP_DAYS). The queries go through the aws command, which signs them
 * as whatever profile the user has set (AWS_PROFILE or the default): this
 * code never names a profile. `runAws` is passed in, so tests don't call
 * AWS. */
import { KEEP_DAYS, TELEMETRY_KINDS } from "../../src/content/telemetry-rules.mjs";

/** The table settings, from config.json in the private folder. Only
 *  `table` is required. `region` is passed to the aws command when set;
 *  `otherKeys` names the other attributes the table adds to an item
 *  (another index's keys), which are not part of the event. */
export const DEFAULT_CONFIG = {
  index: "byDay",
  dayKey: "dayKey",
  daySortKey: "sk",
  /* The table's own attributes beside the event's (cdk/lambda-telemetry):
   * typeAt is the byShowcase index's sort key, receivedAt when the server
   * stored the event. */
  otherKeys: ["typeAt", "receivedAt"],
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Each day from `from` to `to`, both yyyy-mm-dd, inclusive. */
export function daysBetween(from, to) {
  const days = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

/** A DynamoDB attribute value ({ S: "x" }, { N: "1" }, { M: {…} }, …) as
 *  plain JSON. */
export function fromAttribute(value) {
  const [type, v] = Object.entries(value)[0] ?? [];
  switch (type) {
    case "S":
      return v;
    case "N":
      return Number(v);
    case "BOOL":
      return v;
    case "NULL":
      return null;
    case "L":
      return v.map(fromAttribute);
    case "M":
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromAttribute(x)]));
    case "SS":
      return [...v];
    case "NS":
      return v.map(Number);
    default:
      return undefined;
  }
}

/** One stored item as the event it holds, in sent form. An item either
 *  keeps the event as JSON text in `event`, or keeps its fields as
 *  attributes beside the table's own keys, which are dropped. */
export function itemToEvent(item, config = DEFAULT_CONFIG) {
  const plain = Object.fromEntries(Object.entries(item).map(([k, v]) => [k, fromAttribute(v)]));
  if (typeof plain.event === "string") return JSON.parse(plain.event);
  if (plain.event && typeof plain.event === "object") return plain.event;
  const own = new Set([
    "pk",
    "sk",
    "expiresAt",
    config.dayKey,
    config.daySortKey,
    ...(config.otherKeys ?? []),
  ]);
  return Object.fromEntries(Object.entries(plain).filter(([k]) => !own.has(k)));
}

/** The arguments to `aws dynamodb query` for one day of one kind. */
export function queryArgs({ config, kind, day, after }) {
  const values = { ":p": { S: `${kind}#${day}` } };
  let condition = "#p = :p";
  if (after) {
    values[":s"] = { S: after };
    condition += " AND #s > :s";
  }
  return [
    "dynamodb",
    "query",
    "--table-name",
    config.table,
    "--index-name",
    config.index,
    "--key-condition-expression",
    condition,
    "--expression-attribute-names",
    JSON.stringify(
      after ? { "#p": config.dayKey, "#s": config.daySortKey } : { "#p": config.dayKey },
    ),
    "--expression-attribute-values",
    JSON.stringify(values),
    ...(config.region ? ["--region", config.region] : []),
    "--output",
    "json",
  ];
}

/** Pulls every event since `state` (the sort key each kind last stopped
 *  at). runAws(args) returns the parsed JSON the aws command printed; it
 *  pages through results itself. Returns { events, state }, the new
 *  state to save once the events are written. */
export async function pullEvents({ config, state = {}, runAws, now = new Date() }) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  if (!cfg.table) throw new Error("config.json has no `table`: the events table's name");
  const end = now.toISOString().slice(0, 10);
  const events = [];
  const next = { ...state };
  for (const kind of TELEMETRY_KINDS) {
    const after = state[kind];
    const start = after
      ? after.slice(0, 10)
      : new Date(now.getTime() - KEEP_DAYS[kind] * DAY_MS).toISOString().slice(0, 10);
    for (const day of daysBetween(start, end)) {
      const out = await runAws(
        queryArgs({ config: cfg, kind, day, after: after?.startsWith(day) ? after : undefined }),
      );
      for (const item of out?.Items ?? []) {
        const event = itemToEvent(item, cfg);
        events.push(event);
        const sk = `${event.at}#${event.id}`;
        if (!next[kind] || sk > next[kind]) next[kind] = sk;
      }
    }
  }
  return { events, state: next };
}
