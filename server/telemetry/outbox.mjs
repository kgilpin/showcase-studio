/* The telemetry outbox: one file per computer where every event waits
 * until a studio sends it (docs/telemetry.md, section 3).
 *
 *   plugin hooks ─┐
 *   studio ───────┴─► emit() ─► <data dir>/telemetry/outbox.jsonl
 *                                    │  one event per line, outbox form
 *                                    │  (src/content/telemetry-rules.mjs)
 *                                    ▼
 *                     the sender (server/telemetry/sender.mjs):
 *                       1. renames outbox.jsonl to sending-<pid>-<time>.jsonl,
 *                          so two studios never send the same events and
 *                          new events start a fresh outbox
 *                       2. turns each event into its sent form
 *                       3. POST /telemetry, in batches of MAX_BATCH
 *                       4. deletes the file when every batch is confirmed;
 *                          a file left by a failed or crashed send is
 *                          picked up again on the next round
 *
 * The data folder is the studio's (server/settings.mjs studioDataDir), so
 * every studio on the computer and the hooks share one outbox. Events in
 * it hold showcase ids, which never leave the computer: the sender swaps
 * them for showcase keys.
 *
 * Whether an event may be written at all is the policy (telemetryPolicy),
 * from settings.json: what the plan allows, and the subscriber's own
 * switch. emit() drops an event its policy doesn't allow, so callers
 * don't check. Nothing here throws: telemetry must never break the app. */
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { eventProblem, kindOf } from "../../src/content/telemetry-rules.mjs";
import { isCi } from "../license.mjs";
import { loadSettings, studioDataDir } from "../settings.mjs";

export const OUTBOX_FILE = "outbox.jsonl";
/** Files the sender has claimed: sending-<pid>-<time>.jsonl. */
export const SENDING_PREFIX = "sending-";

/** The folder telemetry keeps its files in. */
export const telemetryDir = (dataDir = studioDataDir()) => path.join(dataDir, "telemetry");

/** What may be written, from the settings (settings.json) and the
 *  environment:
 *
 *              templates   diagnostics
 *    CI        no          no
 *    subscriber no         settings.telemetry.diagnostics (default yes)
 *    free      yes         yes
 *
 *  A subscriber is a saved key whose last check was good, the same test
 *  server/license.mjs uses. A computer with no settings yet is free. */
export function telemetryPolicy(settings = loadSettings(), env = process.env) {
  if (isCi(env)) return { templates: false, diagnostics: false };
  const license = settings?.license;
  const subscriber = Boolean(license?.key && license?.lastCheck?.valid);
  if (!subscriber) return { templates: true, diagnostics: true };
  return { templates: false, diagnostics: settings?.telemetry?.diagnostics !== false };
}

/** A new event in outbox form. showcase and session only for the types
 *  that take them (EVENT_TYPES). */
export function makeEvent(type, { appVersion, session, showcase, data = {}, now = new Date() }) {
  return {
    id: randomUUID(),
    at: now.toISOString(),
    type,
    appVersion: String(appVersion ?? "0.0.0"),
    ...(session !== undefined && { session }),
    ...(showcase !== undefined && { showcase }),
    data,
  };
}

/** Writes one event to the outbox. Returns null when written, else why
 *  not ("not allowed", or the event's problem, which is a bug in the
 *  caller: tests should see it). */
export function emit(event, { dir = telemetryDir(), policy = telemetryPolicy() } = {}) {
  const kind = kindOf(event?.type);
  if (kind && !policy[kind]) return "not allowed";
  const problem = eventProblem(event, { form: "outbox" });
  if (problem) return problem;
  try {
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, OUTBOX_FILE), `${JSON.stringify(event)}\n`);
    return null;
  } catch (error) {
    return `couldn't write the outbox: ${error.message}`;
  }
}

/** The events in one outbox file, in order. A line that isn't a good
 *  event (a half-written last line, an older format) is skipped. */
export function readEvents(file) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const events = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (!eventProblem(event, { form: "outbox" })) events.push(event);
    } catch {
      // a half-written line
    }
  }
  return events;
}
