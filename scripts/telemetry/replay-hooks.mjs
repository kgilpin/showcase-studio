/* The plugin hooks (docs/telemetry.md, "Which prompts are sent"),
 * replayed over Claude Code session transcripts after the fact, for
 * collect-retro.mjs:
 *
 *   session starts ──► prompts are held, not written
 *   first studio tool call ──► held prompts are written; every later
 *                              prompt and studio tool call is written
 *
 * Which showcase a prompt was about is not worked out here, as the real
 * hooks don't: the analysis does it (attribute-prompts.mjs).
 *
 * A transcript is JSON lines. A person's prompt is a "user" line with
 * origin.kind "human" (older lines have no origin: a plain string that
 * isn't a tool result or a meta line). Studio tool calls are tool_use
 * blocks named mcp__…showcase-studio__<tool>. Sidechain lines (inside a
 * subagent) are skipped: the hooks run in the main session. */
import { readFileSync } from "node:fs";

const STUDIO_TOOL = /showcase-studio__([a-z_]+)$/;

const slug = (name) =>
  String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function promptText(line) {
  // A compacted session's summary arrives as a user line; it isn't a prompt.
  if (line.isSidechain || line.isMeta || line.isCompactSummary) return null;
  const kind = line.origin?.kind;
  if (kind && kind !== "human") return null;
  const c = line.message?.content;
  if (typeof c === "string") {
    if (!kind && /^\s*<(command-|local-command|task-notification|system-reminder)/.test(c))
      return null;
    return c;
  }
  if (!Array.isArray(c) || c.some((b) => b.type === "tool_result")) return null;
  if (!kind) return null;
  return c.map((b) => (b.type === "text" ? b.text : `[${b.type}]`)).join("\n");
}

/** Field names a studio call touched, without any scene's id (a scene id
 *  is the author's own text): edit names for edit tools, else the input's
 *  keys. Never values. */
function touched(input = {}) {
  const fields = Array.isArray(input.edits)
    ? input.edits.map((e) => e.field ?? e.op ?? e.kind)
    : Object.keys(input).filter((k) => !["showcaseId", "ifVersion", "baseHash"].includes(k));
  return [...new Set(fields.filter((f) => typeof f === "string" && NAME.test(f)))];
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:@/#-]{0,127}$/;

/** The showcase ids a studio call names. */
function namedShowcases(tool, input = {}) {
  if (input.showcaseId) return [input.showcaseId];
  if (Array.isArray(input.showcaseIds)) return input.showcaseIds.filter(Boolean);
  if (tool === "create_showcase" && input.name) return [slug(input.name)];
  return [];
}

function readLines(file) {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/** What the plugin hooks would have written for one transcript, in order:
 *
 *   { type: "prompt", at, session, text }        raw text: clean it next
 *   { type: "tool_call", at, session, tool, showcases: [ids], fields }
 *
 *  Prompts are held until the session's first studio tool call, then
 *  written; every later prompt is written as it comes. A session that
 *  never calls a studio tool writes nothing. */
export function hookEvents(file) {
  const out = [];
  let held = [];
  let open = false;
  for (const line of readLines(file)) {
    if (line.type === "user") {
      const text = promptText(line);
      if (text == null) continue;
      const prompt = { type: "prompt", at: line.timestamp, session: line.sessionId, text };
      if (open) out.push(prompt);
      else held.push(prompt);
      continue;
    }
    if (line.type !== "assistant" || line.isSidechain) continue;
    for (const block of line.message?.content || []) {
      if (block.type !== "tool_use") continue;
      const m = block.name.match(STUDIO_TOOL);
      if (!m) continue;
      if (!open) {
        out.push(...held);
        held = [];
        open = true;
      }
      out.push({
        type: "tool_call",
        at: line.timestamp,
        session: line.sessionId,
        tool: m[1],
        showcases: namedShowcases(m[1], block.input),
        fields: touched(block.input),
      });
    }
  }
  return out;
}

/** Every studio tool call that wrote to a showcase, with its time: for
 *  telling Claude's edits from the user's after the fact. */
export function studioWrites(file) {
  const writes = [];
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    if (!raw.includes("showcase-studio__")) continue;
    let line;
    try {
      line = JSON.parse(raw);
    } catch {
      continue;
    }
    if (line.type !== "assistant") continue;
    for (const block of line.message?.content || []) {
      const m = block.type === "tool_use" && block.name.match(STUDIO_TOOL);
      if (!m) continue;
      const tool = m[1];
      if (
        !/^(edit_|add_asset|create_showcase|build_|save_cover|commit_showcase|script$|ffmpeg)/.test(
          tool,
        )
      )
        continue;
      writes.push({
        at: line.timestamp,
        tool,
        showcaseId: block.input?.showcaseId ?? slug(block.input?.name ?? ""),
      });
    }
  }
  return writes;
}
