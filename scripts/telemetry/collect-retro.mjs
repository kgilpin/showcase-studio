#!/usr/bin/env node
/* Template telemetry, after the fact: what the studio would have sent
 * for one showcase, rebuilt from what's on disk, into a local SQLite
 * file standing in for the Telemetry table (docs/telemetry.md).
 *
 *   exports      <library>/.studio/exports/<id>/*.json, full-quality
 *                only (video, video-43): one snapshot each
 *   the showcase git: showcase.yaml, theme.yaml, cover.yaml as they
 *                were at each export
 *   the template git: server/templates/<id>.yaml at each export; its
 *                version is the file's last commit (templates have no
 *                version field yet)
 *   edits        git: every commit to showcase.yaml between exports,
 *                diffed per scene and field. Who made it: Claude when a
 *                studio tool wrote to the showcase in the 3 minutes
 *                before the commit, else the user (in the page or an
 *                editor). The real studio reads this from its change
 *                log instead, which says so exactly.
 *   prompts      Claude Code transcripts, through the hooks' rule
 *                (replay-hooks.mjs), cleaned (clean-prompt.mjs)
 *
 * Usage (from the repository root):
 *   node scripts/telemetry/collect-retro.mjs --showcase built-on-your-code \
 *     --db ~/showcase-telemetry/2026-12-22/telemetry.db [--now]
 *
 *   --now        add a hypothetical snapshot for an export right now, to
 *                show what the next export would send
 *   --repo       the git checkout holding showcases/ and server/
 *                (default: the current folder)
 *   --library    the folder holding showcases and .studio/ (default:
 *                <repo>/showcases)
 *   --transcripts  folder holding Claude Code project folders
 *                (default: ~/.claude/projects) */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { cleanPrompt, knownSecretValues } from "./clean-prompt.mjs";
import { openDb } from "./db.mjs";
import { replayTranscript, studioWrites } from "./replay-hooks.mjs";
import { buildSnapshot, diffFields } from "./snapshot.mjs";

const { values: args } = parseArgs({
  options: {
    showcase: { type: "string" },
    db: { type: "string" },
    repo: { type: "string", default: process.cwd() },
    library: { type: "string" },
    transcripts: { type: "string", default: path.join(os.homedir(), ".claude", "projects") },
    now: { type: "boolean", default: false },
  },
});
if (!args.showcase || !args.db) {
  console.error(
    "usage: collect-retro.mjs --showcase <id> --db <file> [--now] [--repo <dir>] [--library <dir>]",
  );
  process.exit(2);
}
const id = args.showcase;
const repo = path.resolve(args.repo);
const library = path.resolve(args.library ?? path.join(repo, "showcases"));
const rel = (file) => path.relative(repo, path.join(library, id, file));

const sha = (s, n = 16) => createHash("sha256").update(s).digest("hex").slice(0, n);
const device = sha(`device:${os.hostname()}`);
const showcaseKey = sha(`${device}:${id}`);
const sceneName = (sceneId) => `added:${sha(`${showcaseKey}:${sceneId}`, 6)}`;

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
const yamlAt = (rev, file) => {
  if (!rev) return null;
  const text = git("show", `${rev}:${file}`);
  return text ? parse(text) : null;
};
const fileAt = (file, at) => yamlAt(revBefore(file, at), file);

/* ---- exports: one snapshot each ---- */
const exportsDir = path.join(library, ".studio", "exports", id);
const exportsDone = existsSync(exportsDir)
  ? readdirSync(exportsDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(path.join(exportsDir, f), "utf8")))
      .filter((e) => e.kind === "video" || e.kind === "video-43")
      .map((e) => ({
        at: e.createdAt,
        kind: e.kind,
        appVersion: e.appVersion,
        durationMs: e.durationMs,
      }))
  : [];
const points = [...exportsDone];
if (args.now) points.push({ at: new Date().toISOString(), kind: "video-43", hypothetical: true });
points.sort((a, b) => a.at.localeCompare(b.at));
if (!points.length) {
  console.error(
    `${id}: no full-quality exports, so nothing would have been sent. Pass --now to see the next one.`,
  );
  process.exit(1);
}

/* ---- transcripts: prompts, and Claude's writes ---- */
const files = [];
for (const dir of readdirSync(args.transcripts, { withFileTypes: true }).filter((d) =>
  d.isDirectory(),
)) {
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
const prompts = files.flatMap(replayTranscript).filter((p) => p.showcaseId === id);
const writes = files.flatMap(studioWrites).filter((w) => w.showcaseId === id);
const unique = new Map(prompts.map((p) => [`${p.session}:${p.at}`, p])); // a transcript copied into a worktree's folder
const allPrompts = [...unique.values()].sort((a, b) => a.at.localeCompare(b.at));

/* ---- edits between exports, from git ---- */
const yamlFile = rel("showcase.yaml");
const commits = git("log", "--reverse", "--format=%H %aI", "--", yamlFile) // author date: a rebase keeps it, and resets the commit date
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const [hash, at] = l.split(" ");
    return { hash, at: new Date(at).toISOString() };
  });
const byClaude = (at) => {
  const t = Date.parse(at);
  return writes.some((w) => Date.parse(w.at) <= t && t - Date.parse(w.at) <= 180_000);
};
function editsBetween(from, to) {
  const counts = {};
  let previous = null;
  for (const c of commits) {
    const doc = yamlAt(c.hash, yamlFile);
    if (c.at > to) break;
    if (from === null || c.at > from) {
      const who = byClaude(c.at) ? "claude" : "user";
      for (const [where, fields] of Object.entries(diffFields(previous, doc, (sid) => sid))) {
        const tIds = templateSceneIds;
        const key =
          where.startsWith("scene:") && !tIds.includes(where.slice(6))
            ? `scene:${sceneName(where.slice(6))}`
            : where;
        for (const f of fields) {
          const slot = ((counts[key] ||= {})[f] ||= { claude: 0, user: 0 });
          slot[who]++;
        }
      }
    }
    previous = doc;
  }
  return counts;
}

/* ---- snapshots ---- */
const db = openDb(args.db);
const dotenvs = [path.join(library, ".env"), path.join(repo, ".env")]
  .filter(existsSync)
  .map((f) => readFileSync(f, "utf8"));
const secrets = knownSecretValues(process.env, dotenvs);
let templateSceneIds = [];
let previousAt = null;
const insertSnap = db.prepare(
  `INSERT OR REPLACE INTO snapshots (device, showcase_key, at, kind, hypothetical, template, template_version, app_version, plugin_version, data)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const insertPrompt = db.prepare(
  `INSERT OR REPLACE INTO prompts (id, device, showcase_key, at, session, template, text, redactions, tools, sent_with)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

let sentPrompts = 0;
let redacted = 0;
for (const point of points) {
  const showcase = fileAt(yamlFile, point.at);
  const templateId = showcase?.meta?.template || "other";
  const templateFile = `server/templates/${templateId}.yaml`;
  const templateRev = revBefore(templateFile, point.at);
  const template = yamlAt(templateRev, templateFile);
  templateSceneIds = (template?.scenes || []).map((s) => s.id);
  const pkg = yamlAt(revBefore("package.json", point.at), "package.json");
  const plugin = yamlAt(
    revBefore("plugins/showcase-studio/.claude-plugin/plugin.json", point.at),
    "plugins/showcase-studio/.claude-plugin/plugin.json",
  );

  const snapshot = buildSnapshot({
    showcase,
    template,
    theme: fileAt(rel("theme.yaml"), point.at),
    cover: fileAt(rel("cover.yaml"), point.at),
    at: point.at,
    kind: point.kind,
    edits: editsBetween(previousAt, point.at),
    name: sceneName,
  });
  if (point.durationMs) snapshot.length.exportedMs = point.durationMs;
  const templateVersion = templateRev ? templateRev.slice(0, 7) : null;
  insertSnap.run(
    device,
    showcaseKey,
    point.at,
    point.kind,
    point.hypothetical ? 1 : 0,
    templateId,
    templateVersion,
    point.appVersion ?? pkg?.version ?? null,
    plugin?.version ?? null,
    JSON.stringify(snapshot),
  );

  for (const p of allPrompts.filter(
    (p) => (previousAt === null || p.at > previousAt) && p.at <= point.at,
  )) {
    const { text, redactions } = cleanPrompt(p.text, { knownValues: secrets });
    redacted += redactions;
    sentPrompts++;
    insertPrompt.run(
      sha(`${p.session}:${p.at}`),
      device,
      showcaseKey,
      p.at,
      sha(p.session, 12),
      templateId,
      text,
      redactions,
      // A scene's id is the author's own word: hash it unless the template has it.
      JSON.stringify(
        p.tools.map(({ tool, fields }) => ({
          tool,
          fields: fields.map((f) =>
            f
              .split(":")
              .map((part, i, all) =>
                i === 1 &&
                /^(scene|caption|media)\./.test(all[0]) &&
                !templateSceneIds.includes(part)
                  ? sceneName(part)
                  : part,
              )
              .join(":"),
          ),
        })),
      ),
      point.at,
    );
  }
  console.log(
    `${point.at}  ${point.kind}${point.hypothetical ? " (if exported now)" : ""}  template ${templateId}@${templateVersion}  ` +
      `${snapshot.scenes.length} scenes, ${snapshot.dropped.length} dropped`,
  );
  previousAt = point.at;
}
const unsent = allPrompts.filter((p) => p.at > previousAt).length;
console.log(
  `prompts: ${sentPrompts} sent (${redacted} items redacted)${unsent ? `, ${unsent} waiting for the next export` : ""}; ` +
    `from ${files.length} transcripts; ${writes.length} studio writes by Claude`,
);
console.log(`device ${device}, showcaseKey ${showcaseKey} → ${args.db}`);
