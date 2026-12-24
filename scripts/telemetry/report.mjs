#!/usr/bin/env node
/* npm run telemetry:report — step 2 of the analysis (docs/telemetry.md,
 * section 6). Reads events (sent form, each checked with eventProblem),
 * and writes, in the private folder:
 *
 *   <out>/numbers.md          the numbers per template and starting version,
 *                             with each template's scenes as they were
 *   <out>/numbers.json        the same numbers, for comparing runs
 *   <out>/diagnostics.md      errors, failed exports and features (Q6)
 *   <out>/histories/<template>@<version>/<showcaseKey>.md
 *                             one per showcase: prompts (direct or context),
 *                             tool calls, edits and snapshots in time order
 *   <out>/custom-templates/<hash>.txt   a library's own templates
 *
 * Usage:
 *   npm run telemetry:report [-- --root <folder>] [--events <file> …]
 *                            [--out <folder>] [--repo <checkout>]
 *                            [--known-features <file>]
 *
 *   --root     the private folder (default ~/showcase-telemetry). Without
 *              --events, every <root>/<date>/events.jsonl is read, so a
 *              showcase's whole history is there.
 *   --events   read only these files
 *   --out      default <root>/<today>/report
 *   --repo     the checkout whose git history has the templates (default:
 *              this folder)
 *   --known-features  a file of feature names, one a line; those no
 *              feature_used event names are listed as unused
 *
 * The devices in <root>/team-devices.txt are left out of everything.
 * The output holds raw prompts: it never goes in the repo. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { analyze } from "./analyze.mjs";
import { renderDiagnostics, renderHistory, renderNumbers } from "./report-markdown.mjs";
import {
  allEventFiles,
  DEFAULT_ROOT,
  readEventFiles,
  teamDevices,
  today,
} from "./private-folder.mjs";

const { values: args } = parseArgs({
  options: {
    root: { type: "string", default: DEFAULT_ROOT },
    events: { type: "string", multiple: true },
    out: { type: "string" },
    repo: { type: "string", default: process.cwd() },
    "known-features": { type: "string" },
  },
});
const root = path.resolve(args.root);
const out = path.resolve(args.out ?? path.join(root, today(), "report"));
const repo = path.resolve(args.repo);
if (out === repo || out.startsWith(`${repo}${path.sep}`)) {
  console.error("--out is inside the repo. The report holds raw prompts: write it outside.");
  process.exit(2);
}

const files = args.events?.map((f) => path.resolve(f)) ?? allEventFiles(root);
const { events, problems } = readEventFiles(files);
const team = teamDevices(root);
const knownFeatures = args["known-features"]
  ? readFileSync(args["known-features"], "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
  : [];
const result = analyze(events, { teamDevices: team, knownFeatures });

/* A template as it was at one version. A version is the template file's
 * `version` field; the commit that set it is the newest one whose file
 * has it. A version that looks like a commit (the retro tool's) is used
 * as one. */
const git = (...a) => {
  try {
    return execFileSync("git", ["-C", repo, ...a], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
};
function templateAt(id, version) {
  const file = `server/templates/${id}.yaml`;
  const read = (rev) => {
    const text = git("show", `${rev}:${file}`);
    try {
      return text ? parse(text) : null;
    } catch {
      return null;
    }
  };
  if (/^[0-9a-f]{7,40}$/.test(String(version))) {
    const t = read(version);
    if (t) return { rev: version, template: t };
  }
  for (const rev of git("log", "--format=%h", "--", file).split("\n").filter(Boolean)) {
    const t = read(rev);
    if (t && String(t.version) === String(version)) return { rev, template: t };
  }
  return null;
}

mkdirSync(out, { recursive: true, mode: 0o700 });
// A rerun replaces what this script wrote before, and nothing else.
for (const sub of ["histories", "custom-templates"]) {
  rmSync(path.join(out, sub), { recursive: true, force: true });
}

const templates = {};
for (const key of Object.keys(result.numbers)) {
  const at = key.lastIndexOf("@");
  templates[key] = templateAt(key.slice(0, at), key.slice(at + 1));
}

writeFileSync(
  path.join(out, "numbers.md"),
  renderNumbers({ result, templates, files, problems, teamCount: team.size }),
);
writeFileSync(path.join(out, "numbers.json"), `${JSON.stringify(result.numbers, null, 2)}\n`);
writeFileSync(path.join(out, "diagnostics.md"), renderDiagnostics(result.diagnostics));

for (const h of result.histories.values()) {
  const dir = path.join(out, "histories", h.group.replace(/[/\\]/g, "_"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${h.key}.md`), renderHistory(h));
}
if (result.customTemplates.size) {
  const dir = path.join(out, "custom-templates");
  mkdirSync(dir, { recursive: true });
  for (const [hash, e] of result.customTemplates) {
    writeFileSync(path.join(dir, `${hash.replace(/[^A-Za-z0-9_-]/g, "_")}.txt`), e.data.text);
  }
}

const bad = Object.values(problems).reduce((a, b) => a + b, 0);
console.log(
  `${result.events.length} events (${result.left.teamEvents} from team devices left out${bad ? `, ${bad} that don't fit the contract skipped` : ""}), ` +
    `${result.histories.size} showcases in ${Object.keys(result.numbers).length} template versions → ${out}`,
);
if (!existsSync(path.join(root, "team-devices.txt"))) {
  console.log(`No ${path.join(root, "team-devices.txt")}: no device is left out.`);
}
