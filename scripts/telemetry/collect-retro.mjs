#!/usr/bin/env node
/* Realistic test data for the analysis: the events one showcase would
 * have sent, rebuilt after the fact from what's on disk, in the
 * contract's sent form (src/content/telemetry-rules.mjs), one per line.
 * telemetry:report reads the file like a pulled one.
 *
 *   showcase_created   the first commit of showcase.yaml, against the
 *                      template as it was then
 *   template_switched  a commit that changes meta.template
 *   edit               every commit to showcase.yaml, diffed per scene and
 *                      field. Source `mcp` when a studio tool wrote to the
 *                      showcase in the 3 minutes before the commit, else
 *                      `ui` (the real studio's change log says exactly)
 *   snapshot           each export record in <library>/.studio/exports/<id>/
 *   prompt, tool_call  Claude Code transcripts, through the hooks' rule
 *                      (replay-hooks.mjs), prompts cleaned
 *                      (src/content/telemetry-clean.mjs)
 *
 * Each scene's `from` is followed through the commits: a scene renamed
 * in place keeps it (snapshot.mjs carryFrom). A template's version is
 * the commit of its file at the time (shipped templates had no version
 * field before telemetry); telemetry:report finds a version that looks
 * like a commit by that commit.
 *
 * The output holds raw prompts: write it outside the repo.
 *
 *   node scripts/telemetry/collect-retro.mjs --showcase built-on-your-code \
 *     --out ~/showcase-telemetry/retro/events.jsonl [--now]
 *
 *   --now          add a snapshot for an export right now
 *   --repo         the git checkout holding showcases/ and server/
 *                  (default: this folder). Transcripts are kept only for
 *                  sessions that worked in it or its worktrees.
 *   --library      the folder holding showcases and .studio/ (default:
 *                  <repo>/showcases)
 *   --transcripts  folder of Claude Code project folders
 *                  (default: ~/.claude/projects) */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { eventProblem, kindOf } from "../../src/content/telemetry-rules.mjs";
import { cleanPrompt, knownSecretValues } from "../../src/content/telemetry-clean.mjs";
import { hookEvents, studioWrites } from "./replay-hooks.mjs";
import { buildSnapshot, carryFrom, diffFields } from "./snapshot.mjs";

const { values: args } = parseArgs({
  options: {
    showcase: { type: "string" },
    out: { type: "string" },
    repo: { type: "string", default: process.cwd() },
    library: { type: "string" },
    transcripts: { type: "string", default: path.join(os.homedir(), ".claude", "projects") },
    now: { type: "boolean", default: false },
  },
});
if (!args.showcase || !args.out) {
  console.error(
    "usage: collect-retro.mjs --showcase <id> --out <file> [--now] [--repo <dir>] [--library <dir>]",
  );
  process.exit(2);
}
const id = args.showcase;
const repo = path.resolve(args.repo);
const library = path.resolve(args.library ?? path.join(repo, "showcases"));
const out = path.resolve(args.out);
if (out.startsWith(`${repo}${path.sep}`)) {
  console.error("--out is inside the repo. The events hold raw prompts: write them outside.");
  process.exit(2);
}
const rel = (file) => path.relative(repo, path.join(library, id, file));

const sha = (s, n = 32) => createHash("sha256").update(s).digest("hex").slice(0, n);
const device = sha(`device:${os.hostname()}`, 16);
const keyOf = (showcaseId) => sha(`${device}${showcaseId}`);
const showcaseKey = keyOf(id);
const addedName = (sceneId) => `added:${sha(`${showcaseKey}:${sceneId}`, 6)}`;

const git = (...a) => {
  try {
    return execFileSync("git", ["-C", repo, ...a], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};
const revBefore = (file, at) => git("rev-list", "-1", `--before=${at}`, "HEAD", "--", file);
const parsed = new Map();
const yamlAt = (rev, file) => {
  if (!rev) return null;
  const key = `${rev}:${file}`;
  if (!parsed.has(key)) {
    const text = git("show", key);
    parsed.set(key, text ? parse(text) : null);
  }
  return parsed.get(key);
};
const fileAt = (file, at) => yamlAt(revBefore(file, at), file);
const templateAt = (templateId, at) => {
  const file = `server/templates/${templateId}.yaml`;
  const rev = revBefore(file, at);
  return { rev: rev ? rev.slice(0, 7) : undefined, template: yamlAt(rev, file) };
};
const appVersionAt = (at) => fileAt("package.json", at)?.version ?? "0.0.0";
const pluginVersionAt = (at) =>
  fileAt("plugins/showcase-studio/.claude-plugin/plugin.json", at)?.version;

const events = [];
function push(type, at, fields, data) {
  events.push({
    id: sha(`${type}:${at}:${JSON.stringify(fields)}:${JSON.stringify(data)}`),
    at: new Date(at).toISOString(),
    type,
    kind: kindOf(type),
    appVersion: fields.appVersion ?? appVersionAt(at),
    device,
    ...(fields.session && { session: fields.session }),
    ...(fields.showcaseKey && { showcaseKey: fields.showcaseKey }),
    data,
  });
}

/* ---- the showcase's commits: creation, switches, edits ---- */
const yamlFile = rel("showcase.yaml");
const commits = git("log", "--reverse", "--format=%H %aI", "--", yamlFile) // author date: a rebase keeps it
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const [hash, at] = l.split(" ");
    return { hash, at: new Date(at).toISOString(), doc: yamlAt(hash, yamlFile) };
  })
  .filter((c) => c.doc);
if (!commits.length) {
  console.error(`${id}: no commits of ${yamlFile}.`);
  process.exit(1);
}

/* ---- transcripts ---- */
const files = [];
for (const dir of readdirSync(args.transcripts, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const full = path.join(args.transcripts, dir.name);
  for (const f of readdirSync(full).filter((f) => f.endsWith(".jsonl"))) {
    const file = path.join(full, f);
    const text = readFileSync(file, "utf8");
    if (!text.includes(id)) continue;
    // Only sessions working in this repository (or its worktrees): the
    // real hook writes into the library it ran in, so a rehearsal's
    // scratch library with the same showcase id is a different showcase.
    const cwd = text.match(/"cwd":"([^"]+)"/)?.[1] ?? "";
    if (cwd === repo || cwd.startsWith(`${repo}/`)) files.push(file);
  }
}
const writes = files.flatMap(studioWrites).filter((w) => w.showcaseId === id);
const byClaude = (at) => {
  const t = Date.parse(at);
  return writes.some((w) => Date.parse(w.at) <= t && t - Date.parse(w.at) <= 180_000);
};

/* ---- exports: one snapshot each, made below ---- */
const exportsDir = path.join(library, ".studio", "exports", id);
const reasonOf = (kind) =>
  /draft/.test(kind) ? "video-draft" : kind === "video-43" ? "video-43" : "video";
const points = existsSync(exportsDir)
  ? readdirSync(exportsDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(path.join(exportsDir, f), "utf8")))
      .map((e) => ({
        at: e.createdAt,
        reason: reasonOf(e.kind),
        appVersion: e.appVersion,
        ms: e.durationMs,
      }))
  : [];
if (args.now) points.push({ at: new Date().toISOString(), reason: "video-43" });
points.sort((a, b) => a.at.localeCompare(b.at));
const firstDraftAt = points[0]?.at ?? "9999";

const start = commits[0];
const startTemplateId = start.doc.meta?.template || "other";
const startTpl = templateAt(startTemplateId, start.at);
let startIds = (startTpl.template?.scenes || []).map((s) => s.id);
let startedFrom = { template: startTemplateId, version: startTpl.rev };
let fromMap = carryFrom(null, start.doc, new Map(), startIds);
const nameOf = (sceneId, map) => {
  const from = map.get(sceneId);
  return !from || from === "added" ? addedName(sceneId) : from;
};
push(
  "showcase_created",
  start.at,
  { showcaseKey },
  {
    template: startTemplateId,
    ...(startTpl.rev && { templateVersion: startTpl.rev }),
    scenes: (start.doc.scenes || []).map((s) => fromMap.get(s.id)),
  },
);

const history = [{ at: start.at, doc: start.doc, fromMap }];
for (let i = 1; i < commits.length; i++) {
  const before = commits[i - 1];
  const c = commits[i];
  let next = carryFrom(before.doc, c.doc, fromMap, startIds);
  const source = byClaude(c.at) ? "mcp" : "ui";
  const oldT = before.doc.meta?.template || "other";
  const newT = c.doc.meta?.template || "other";
  if (oldT !== newT) {
    const a = templateAt(oldT, c.at).rev;
    const b = templateAt(newT, c.at).rev;
    push(
      "template_switched",
      c.at,
      { showcaseKey },
      {
        fromTemplate: oldT,
        ...(a && { fromVersion: a }),
        toTemplate: newT,
        ...(b && { toVersion: b }),
      },
    );
    // A showcase made blank ("other") that takes a template before its
    // first draft started from that template (analyze.mjs reads it so).
    if (oldT === "other" && startedFrom.template === "other" && c.at < firstDraftAt) {
      startedFrom = { template: newT, version: b };
      startIds = (templateAt(newT, c.at).template?.scenes || []).map((s) => s.id);
      next = new Map([...next].map(([sid, from]) => [sid, startIds.includes(sid) ? sid : from]));
    }
  }
  for (const [where, fields] of Object.entries(diffFields(before.doc, c.doc))) {
    let scene = "meta";
    if (where.startsWith("scene:")) {
      const sid = where.slice(6);
      scene = nameOf(sid, next.has(sid) ? next : fromMap);
    }
    for (const field of fields) {
      if (where === "meta" && field === "template") continue; // the switch says so
      push("edit", c.at, { showcaseKey }, { scene, field, source });
    }
  }
  fromMap = next;
  history.push({ at: c.at, doc: c.doc, fromMap });
}

for (const point of points) {
  const state = [...history].reverse().find((h) => h.at <= point.at);
  if (!state) continue;
  const templateId = state.doc.meta?.template || "other";
  const { rev, template } = templateAt(templateId, point.at);
  const snapshot = buildSnapshot({
    showcase: state.doc,
    template,
    templateId,
    templateVersion: rev ?? null,
    startedFrom,
    startScenes: startIds,
    theme: fileAt(rel("theme.yaml"), point.at),
    cover: fileAt(rel("cover.yaml"), point.at),
    reason: point.reason,
    pluginVersion: pluginVersionAt(point.at),
    exportedMs: point.ms,
    fromOf: (sid) => nameOf(sid, state.fromMap),
  });
  push(
    "snapshot",
    point.at,
    { showcaseKey, ...(point.appVersion && { appVersion: point.appVersion }) },
    { reason: point.reason, snapshot },
  );
}

/* ---- prompts and tool calls, as the hooks would have written them ---- */
const dotenvs = [path.join(library, ".env"), path.join(repo, ".env")]
  .filter(existsSync)
  .map((f) => readFileSync(f, "utf8"));
const secrets = knownSecretValues(process.env, dotenvs);
const seen = new Set(); // a transcript copied into a worktree's folder
let redacted = 0;
for (const h of files.flatMap(hookEvents)) {
  const key = `${h.type}:${h.session}:${h.at}:${h.tool ?? ""}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const session = sha(h.session, 16);
  if (h.type === "prompt") {
    const { text, redactions } = cleanPrompt(h.text, { knownValues: secrets });
    redacted += redactions;
    push("prompt", h.at, { session }, { text, redactions });
  } else {
    push(
      "tool_call",
      h.at,
      { session },
      {
        tool: h.tool,
        showcases: h.showcases.map(keyOf),
        fields: h.fields,
      },
    );
  }
}

/* ---- check and write ---- */
events.sort((a, b) => a.at.localeCompare(b.at));
const bad = events.map((e) => [e, eventProblem(e, { form: "sent" })]).filter(([, p]) => p);
for (const [e, p] of bad.slice(0, 5)) console.error(`bad ${e.type} at ${e.at}: ${p}`);
mkdirSync(path.dirname(out), { recursive: true, mode: 0o700 });
writeFileSync(out, events.map((e) => `${JSON.stringify(e)}\n`).join(""), { mode: 0o600 });
const count = {};
for (const e of events) count[e.type] = (count[e.type] || 0) + 1;
console.log(
  `${events.length} events (${Object.entries(count)
    .map(([t, n]) => `${n} ${t}`)
    .join(", ")}), ${redacted} items redacted, ${bad.length} that don't fit the contract; ` +
    `from ${commits.length} commits, ${points.length} exports, ${files.length} transcripts`,
);
console.log(`device ${device}, showcaseKey ${showcaseKey} → ${out}`);
if (bad.length) process.exit(1);
