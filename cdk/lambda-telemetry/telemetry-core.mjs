/* The rules of POST /telemetry (docs/telemetry.md, section 4), apart
 * from DynamoDB so they can be tested (telemetry.mjs wires them up).
 *
 *   POST /telemetry  { events: [ … up to MAX_BATCH ] }
 *     400 { error }                  the whole batch: not JSON, no events
 *                                    list, or more than MAX_BATCH events
 *     200 { ok, ids, rejected }      ids: the ids the server now holds,
 *                                    new or already there (a retry);
 *                                    rejected: [{ id, reason }] for events
 *                                    it will never take. The sender
 *                                    (server/telemetry) drops every event
 *                                    not in ids and never retries it
 *
 * Each event, in order:
 *
 *   eventProblem() (sent form) ──► problem? ── rejected
 *            │
 *   cleaning checks on every string in data ──► still matches? ── rejected, logged
 *            │                                  (nothing is rewritten)
 *   template event from a device with an active license? ── rejected
 *            │
 *   conditional put ──► stored (a repeat id is left as it is)
 *
 * The shared files are imported by the same relative path on a computer
 * and in the Lambda: the Lambda's asset is the repo's top folder with
 * only these files left in (cdk/lib/license-stack.ts). */
import { cleanText } from "../../src/content/telemetry-clean.mjs";
import {
  eventProblem,
  EVENT_TYPES,
  KEEP_DAYS,
  MAX_BATCH,
} from "../../src/content/telemetry-rules.mjs";

const DAY_S = 24 * 60 * 60;

/* ---------- is this device's license active? ----------
 * The same rule as licenseStatus() in cdk/lambda-license/license-core.mjs,
 * which this Lambda's asset doesn't hold. A test checks the two agree. */
const GOOD_STATUSES = new Set(["active", "trialing", "past_due"]);
const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export const licenseIsActive = (license, now) =>
  !!license &&
  GOOD_STATUSES.has(license.status) &&
  license.validUntil != null &&
  now < license.validUntil + GRACE_MS;

/* ---------- the cleaning checks ---------- */

/** Every string in a value, object keys included. */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      strings(v, out);
    }
  }
  return out;
}

const tags = (text) => text.match(/\[REDACTED:[a-z-]+/g) ?? [];

/** What the cleaning would still take out of an event's data: the kinds
 *  found (["email", "aws-key"]), or [] when it's clean. A client cleans
 *  before it sends, so a match means an older or broken client. Text the
 *  client already cleaned ("[REDACTED:email]") doesn't match again. */
export function leftovers(data) {
  const found = new Set();
  for (const s of strings(data)) {
    const { text, redactions } = cleanText(s, { maxChars: Infinity });
    if (redactions === 0) continue;
    const before = tags(s);
    const after = tags(text);
    const added = after.filter((t) => {
      const i = before.indexOf(t);
      if (i === -1) return true;
      before.splice(i, 1);
      return false;
    });
    if (added.length === 0) found.add("personal");
    for (const t of added) found.add(t.slice("[REDACTED:".length));
  }
  return [...found];
}

/* ---------- the stored item ---------- */

/** The DynamoDB item for a good event (docs/telemetry.md, "The events
 *  table"). TTL counts from when it arrived. */
export function eventItem(event, now) {
  return {
    ...event,
    pk: event.device,
    sk: `${event.at}#${event.id}`,
    dayKey: `${event.kind}#${event.at.slice(0, 10)}`,
    ...(event.showcaseKey && { typeAt: `${event.type}#${event.at}` }),
    receivedAt: now,
    expiresAt: Math.floor(now / 1000) + KEEP_DAYS[event.kind] * DAY_S,
  };
}

/* ---------- POST /telemetry ----------
 *
 * store: {
 *   putEvent(item)          → "stored", or "duplicate" when an item with
 *                             the same pk and sk is already there
 *   licensesForDevice(dev)  → the license keys this device has exported
 *                             with (USE rows, index byDevice)
 *   getLicense(key)         → the license item, or null
 * }
 */
export async function receive(payload, { store, now, log = console.log }) {
  const events = payload?.events;
  if (!Array.isArray(events)) return [400, { error: "send { events: [...] }" }];
  if (events.length > MAX_BATCH) {
    return [400, { error: `at most ${MAX_BATCH} events in one batch` }];
  }

  const licensed = new Map();
  const deviceLicensed = async (device) => {
    if (!licensed.has(device)) {
      licensed.set(
        device,
        (async () => {
          for (const key of await store.licensesForDevice(device)) {
            if (licenseIsActive(await store.getLicense(key), now)) return true;
          }
          return false;
        })(),
      );
    }
    return licensed.get(device);
  };

  const stored = [];
  const rejected = [];
  for (const event of events) {
    const id = typeof event?.id === "string" ? event.id.slice(0, 64) : null;
    const problem = eventProblem(event, { form: "sent" });
    if (problem) {
      rejected.push({ id, reason: problem });
      continue;
    }
    const found = leftovers(event.data);
    if (found.length) {
      // Never the text itself: only what kind of thing was found.
      log(
        JSON.stringify({
          telemetry: "dropped",
          id,
          type: event.type,
          appVersion: event.appVersion,
          found,
        }),
      );
      rejected.push({ id, reason: `still holds ${found.join(", ")} after cleaning` });
      continue;
    }
    if (EVENT_TYPES[event.type].kind === "templates" && (await deviceLicensed(event.device))) {
      rejected.push({ id, reason: "template data isn't taken from a device with a license" });
      continue;
    }
    await store.putEvent(eventItem(event, now));
    stored.push(id);
  }
  return [200, { ok: true, ids: stored, rejected }];
}
