/* The private folder the analysis keeps its data in (docs/telemetry.md,
 * section 6). It is outside the repo on purpose: pulled events hold
 * raw prompts, and the repo is public.
 *
 *   ~/showcase-telemetry/
 *   ├── config.json          where the events table is (see pull.mjs)
 *   ├── pull-state.json      where the last pull stopped, per kind
 *   ├── team-devices.txt     device ids left out of every number, one a line
 *   └── <yyyy-mm-dd>/        one folder per run
 *       ├── events.jsonl     the events that pull brought in, sent form
 *       ├── report/          what telemetry:report wrote
 *       └── findings.md      what the skill found (step 3)
 *
 * Every function takes the folder (`root`), so tests use a temporary one. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventProblem } from "../../src/content/telemetry-rules.mjs";

export const DEFAULT_ROOT = path.join(os.homedir(), "showcase-telemetry");
export const EVENTS_FILE = "events.jsonl";
export const TEAM_DEVICES_FILE = "team-devices.txt";

/** Today's date in UTC, yyyy-mm-dd. */
export const today = (now = new Date()) => now.toISOString().slice(0, 10);

/** The dated run folders under root, oldest first. */
export function runFolders(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name))
    .map((d) => d.name)
    .sort()
    .map((name) => path.join(root, name));
}

/** Device ids in team-devices.txt. A line's text after # is a comment. */
export function teamDevices(root) {
  const file = path.join(root, TEAM_DEVICES_FILE);
  if (!existsSync(file)) return new Set();
  return new Set(
    readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.replace(/#.*/, "").trim())
      .filter(Boolean),
  );
}

/** Reads events from JSON-lines files. Each is checked against the
 *  contract (sent form); a repeat of an id already read is skipped, since
 *  runs can overlap. Returns { events, problems }, where problems counts
 *  each kind of bad line. */
export function readEventFiles(files) {
  const seen = new Set();
  const events = [];
  const problems = {};
  const note = (why) => (problems[why] = (problems[why] || 0) + 1);
  for (const file of files) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (!line.trim()) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        note("not JSON");
        continue;
      }
      const problem = eventProblem(event, { form: "sent" });
      if (problem) {
        note(problem);
        continue;
      }
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      events.push(event);
    }
  }
  events.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  return { events, problems };
}

/** Every events.jsonl under root, oldest run first. */
export const allEventFiles = (root) => runFolders(root).map((dir) => path.join(dir, EVENTS_FILE));
