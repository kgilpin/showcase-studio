#!/usr/bin/env node
/* Template telemetry, analysis step 2 (docs/telemetry.md, "The
 * analysis"): from the records, one history per showcase and the
 * numbers per template version, written as Markdown for step 3 (Claude
 * reading them against the template as it was).
 *
 *   node scripts/telemetry/report.mjs --db <file> --out <folder> [--repo <dir>]
 *
 * Writes <out>/report.md: the numbers, each template version's scenes
 * and guidance as they were (from git, by the version's commit), and
 * each showcase's history: prompts, edits and snapshots in time order.
 * A hypothetical snapshot ("if exported now") is marked as such. */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { openDb } from "./db.mjs";

const { values: args } = parseArgs({
  options: {
    db: { type: "string" },
    out: { type: "string" },
    repo: { type: "string", default: process.cwd() },
  },
});
if (!args.db || !args.out) {
  console.error("usage: report.mjs --db <file> --out <folder> [--repo <dir>]");
  process.exit(2);
}
const db = openDb(args.db);
const git = (...a) => execFileSync("git", ["-C", args.repo, ...a], { encoding: "utf8" });

const snapshots = db
  .prepare("SELECT * FROM snapshots ORDER BY template, showcase_key, at")
  .all()
  .map((r) => ({ ...r, data: JSON.parse(r.data) }));
const prompts = db
  .prepare("SELECT * FROM prompts ORDER BY at")
  .all()
  .map((r) => ({ ...r, tools: JSON.parse(r.tools) }));

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "–");
const secs = (ms) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);
const lines = [];
const say = (...l) => lines.push(...l);

say(
  "# Template telemetry report",
  "",
  `From \`${args.db}\`, ${new Date().toISOString().slice(0, 10)}.`,
  "",
);

/* ---- numbers per template version ---- */
const versions = new Map();
for (const s of snapshots) {
  const key = `${s.template}@${s.template_version}`;
  if (!versions.has(key)) versions.set(key, []);
  versions.get(key).push(s);
}

say("## Numbers per template version", "");
say(
  "Counted from each showcase's last snapshot at that version. *Hypothetical* snapshots (if exported now) are counted separately.",
  "",
);
say(
  "| Template version | Showcases | Devices | Hypothetical | Scenes dropped | Scenes added | Likely renamed | Over target length | Prompts | Edits by Claude / by the user |",
);
say("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
for (const [key, snaps] of versions) {
  const last = new Map();
  for (const s of snaps) last.set(s.showcase_key, s);
  const lasts = [...last.values()];
  const devices = new Set(lasts.map((s) => s.device)).size;
  const hypo = lasts.filter((s) => s.hypothetical).length;
  const dropped = {};
  let added = 0;
  let renamed = 0;
  let over = 0;
  for (const s of lasts) {
    for (const id of s.data.dropped) dropped[id] = (dropped[id] || 0) + 1;
    added += s.data.scenes.filter((x) => x.added).length;
    renamed += s.data.scenes.filter((x) => x.likelyFrom).length;
    const t = s.data.length.targetMs ?? s.data.length.templateTargetMs;
    if (t && (s.data.length.exportedMs ?? s.data.length.ms) > t) over++;
  }
  const keys = new Set(snaps.map((s) => s.showcase_key));
  const ats = snaps.map((s) => s.at);
  const nPrompts = prompts.filter(
    (p) => keys.has(p.showcase_key) && ats.includes(p.sent_with),
  ).length;
  let byClaude = 0;
  let byUser = 0;
  for (const s of snaps)
    for (const fields of Object.values(s.data.edits))
      for (const c of Object.values(fields)) {
        byClaude += c.claude;
        byUser += c.user;
      }
  say(
    `| \`${key}\` | ${lasts.length} | ${devices} | ${hypo} | ${
      Object.entries(dropped)
        .map(([k, v]) => `${k} (${pct(v, lasts.length)})`)
        .join(", ") || "none"
    } | ${added} | ${renamed} | ${pct(over, lasts.length)} | ${nPrompts} | ${byClaude} / ${byUser} |`,
  );
}
say("");
say(
  "A finding needs at least 5 showcases from at least 3 devices. Fewer than that, the numbers are a description of one author's work, not a pattern.",
  "",
);

/* ---- each template version as it was ---- */
say("## The templates as they were", "");
for (const key of versions.keys()) {
  const [id, rev] = key.split("@");
  let tpl;
  try {
    tpl = parse(git("show", `${rev}:server/templates/${id}.yaml`));
  } catch {
    say(`### \`${key}\``, "", "(not found in git)", "");
    continue;
  }
  const when = git("log", "-1", "--format=%cs %s", rev).trim();
  say(`### \`${key}\``, "", `Commit ${rev}: ${when}`, "");
  say(`targetMs ${tpl.meta?.targetMs ?? "–"}, sceneMaxMs ${tpl.meta?.sceneMaxMs ?? "–"}`, "");
  say("| Scene | Theme | Note |", "| --- | --- | --- |");
  for (const s of tpl.scenes || [])
    say(`| \`${s.id}\` | ${s.theme ?? ""} | ${String(s.note ?? "").replace(/\n/g, " ")} |`);
  say(
    "",
    "<details><summary>Guidance</summary>",
    "",
    "```",
    String(tpl.guidance ?? "").trim(),
    "```",
    "",
    "</details>",
    "",
  );
}

/* ---- each showcase's history ---- */
say("## Histories", "");
const byShowcase = new Map();
for (const s of snapshots) {
  if (!byShowcase.has(s.showcase_key)) byShowcase.set(s.showcase_key, []);
  byShowcase.get(s.showcase_key).push(s);
}
for (const [key, snaps] of byShowcase) {
  say(`### Showcase \`${key}\` (device \`${snaps[0].device}\`)`, "");
  let previous = null;
  for (const s of snaps) {
    const mine = prompts.filter((p) => p.showcase_key === key && p.sent_with === s.at);
    const direct = mine.filter((p) => p.tools.length);
    say(
      `#### ${previous ? "Then" : "From creation"} to ${s.hypothetical ? "a hypothetical export now" : "the export"} on ${s.at.slice(0, 16).replace("T", " ")}`,
      "",
      `${mine.length} prompts (${direct.length} followed by studio tool calls, ${mine.length - direct.length} with none after them before the next one).`,
      "",
    );
    for (const p of mine) {
      const tools = p.tools.length
        ? ` → ${[...new Set(p.tools.map((t) => (t.tool === "edit_showcase" ? `edit_showcase(${t.fields.join(", ")})` : t.tool)))].join("; ")}`
        : "";
      say(
        `- \`${p.at.slice(5, 16).replace("T", " ")}\` ${p.text.replace(/\s+/g, " ").slice(0, 400)}${tools ? `  \n  *${tools.slice(0, 300)}*` : ""}`,
      );
    }
    say("", "Edits in this stretch, by field (Claude / user):", "");
    say("| Where | Fields |", "| --- | --- |");
    for (const [where, fields] of Object.entries(s.data.edits)) {
      say(
        `| \`${where}\` | ${Object.entries(fields)
          .map(([f, c]) => `${f} ${c.claude}/${c.user}`)
          .join(", ")} |`,
      );
    }
    const d = s.data;
    say(
      "",
      `Snapshot (${s.kind}${s.hypothetical ? ", hypothetical" : ""}): template \`${d.template}@${s.template_version}\`, app ${s.app_version}, plugin ${s.plugin_version}, goal ${d.goal}, view ${d.view}. ` +
        `Length ${secs(d.length.exportedMs ?? d.length.ms)} against a target of ${secs(d.length.targetMs)} (template's ${secs(d.length.templateTargetMs)}). ` +
        `sceneMaxMs ${d.sceneMaxMs.showcase} (template's ${d.sceneMaxMs.template}). Dropped: ${d.dropped.join(", ") || "none"}. Reordered: ${d.reordered ? "yes" : "no"}. ` +
        `Theme overrides: ${d.themeOverrides.join(", ") || "none"}. Cover: ${d.cover ? JSON.stringify(d.cover) : "none"}. Voice: ${d.voiceover.join(", ") || "none"}.`,
      "",
    );
    say(
      "| # | Scene | Theme | Media | Captions (words) | Title words | Length |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    );
    d.scenes.forEach((x, i) =>
      say(
        `| ${i + 1} | \`${x.id}\`${x.likelyFrom ? ` (likely \`${x.likelyFrom}\` renamed)` : x.added ? " (added)" : ""}${x.themeChanged ? " theme changed" : ""} | ${x.theme} | ${x.media} | ${x.captionWords.join(" + ")} | ${x.titleWords} | ${secs(x.ms)} |`,
      ),
    );
    say("");
    previous = s;
  }
}

mkdirSync(args.out, { recursive: true });
const file = path.join(args.out, "report.md");
writeFileSync(file, `${lines.join("\n")}\n`);
console.log(`wrote ${file}`);
