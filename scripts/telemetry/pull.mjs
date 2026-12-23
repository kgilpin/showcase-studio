#!/usr/bin/env node
/* npm run telemetry:pull — step 1 of the analysis (docs/telemetry.md,
 * section 6). Reads every event stored since the last pull into the
 * private folder, outside the repo:
 *
 *   ~/showcase-telemetry/<today>/events.jsonl   one event per line, sent form
 *   ~/showcase-telemetry/pull-state.json        where this pull stopped
 *
 * The table is named in ~/showcase-telemetry/config.json:
 *   { "table": "<events table name>", "region": "us-east-1" }
 * The name is the license stack's EventsTableName output. Use a profile
 * that assumes its TelemetryReaderRoleArn role, which can only query.
 * (the rest of its settings are in pull-events.mjs).
 *
 * AWS: the aws command runs as whatever profile you have set
 * (AWS_PROFILE, or the default). This script never picks one. Use a
 * profile that assumes the analysis's read-only role.
 *
 *   npm run telemetry:pull [-- --root <folder>] */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { eventProblem } from "../../src/content/telemetry-rules.mjs";
import { DEFAULT_ROOT, EVENTS_FILE, today } from "./private-folder.mjs";
import { pullEvents } from "./pull-events.mjs";

const { values: args } = parseArgs({
  options: { root: { type: "string", default: DEFAULT_ROOT } },
});
const root = path.resolve(args.root);
const configFile = path.join(root, "config.json");
const stateFile = path.join(root, "pull-state.json");

if (!existsSync(configFile)) {
  console.error(
    `No ${configFile}. Make it with the events table's name:\n  { "table": "<name>", "region": "<region>" }`,
  );
  process.exit(2);
}
const config = JSON.parse(readFileSync(configFile, "utf8"));
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};

const aws = (awsArgs) =>
  JSON.parse(execFileSync("aws", awsArgs, { encoding: "utf8", maxBuffer: 1 << 30 }));

let who;
try {
  who = aws(["sts", "get-caller-identity", "--output", "json"]).Arn;
} catch {
  console.error(
    "The aws command couldn't sign in. Set AWS_PROFILE to the profile you use for the analysis (its read-only role), then run this again.",
  );
  process.exit(1);
}
console.log(
  `Reading as ${who}${process.env.AWS_PROFILE ? ` (profile ${process.env.AWS_PROFILE})` : ""}.`,
);

const { events, state: next } = await pullEvents({ config, state, runAws: aws });

const dir = path.join(root, today());
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = path.join(dir, EVENTS_FILE);
if (events.length) {
  appendFileSync(file, events.map((e) => `${JSON.stringify(e)}\n`).join(""), { mode: 0o600 });
}
writeFileSync(stateFile, `${JSON.stringify(next, null, 2)}\n`);

const bad = events.filter((e) => eventProblem(e, { form: "sent" })).length;
const byKind = {};
for (const e of events) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
console.log(
  `${events.length} events (${
    Object.entries(byKind)
      .map(([k, n]) => `${n} ${k}`)
      .join(", ") || "none"
  })${bad ? `, ${bad} that don't fit the contract` : ""} → ${file}`,
);
