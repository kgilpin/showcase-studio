/* The plugin hooks' rule (docs/telemetry.md, "Capturing prompts"),
 * replayed over Claude Code session transcripts after the fact:
 *
 *   a person's prompt         → this session's buffer
 *   a studio tool call that   → the buffer goes to that showcase; later
 *   names a showcase            studio calls join the last prompt's tools
 *   a studio tool call that   → leaves the buffer alone
 *   names none (list_templates)
 *
 * A transcript is JSON lines. A person's prompt is a "user" line with
 * origin.kind "human" (older lines have no origin: a plain string that
 * isn't a tool result or a meta line). Studio tool calls are tool_use
 * blocks named mcp__…showcase-studio__<tool>. Sidechain lines (inside a
 * subagent) are skipped: the hooks run in the main session.
 *
 * Returns every attributed prompt, for every showcase. */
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

/** Field names a studio call touched: edit names for edit tools, else
 *  the input's keys. Never values. */
function touched(tool, input = {}) {
  if (Array.isArray(input.edits)) {
    return [
      ...new Set(
        input.edits.map((e) => {
          const target = e.scene ?? e.sceneId;
          return [e.field, typeof target === "object" ? target?.id : target, e.name]
            .filter(Boolean)
            .join(":");
        }),
      ),
    ];
  }
  return Object.keys(input).filter((k) => !["showcaseId", "ifVersion", "baseHash"].includes(k));
}

export function replayTranscript(file) {
  const lines = readFileSync(file, "utf8")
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
  const out = [];
  let buffer = [];
  let last = null; // the prompt the next studio calls belong to
  for (const line of lines) {
    if (line.type === "user") {
      const text = promptText(line);
      if (text != null) {
        buffer.push({ at: line.timestamp, session: line.sessionId, text, tools: [] });
        last = null;
      }
      continue;
    }
    if (line.type !== "assistant" || line.isSidechain) continue;
    for (const block of line.message?.content || []) {
      if (block.type !== "tool_use") continue;
      const m = block.name.match(STUDIO_TOOL);
      if (!m) continue;
      const tool = m[1];
      const input = block.input || {};
      const showcaseId =
        input.showcaseId ??
        (tool === "create_showcase" && input.name ? slug(input.name) : undefined);
      if (!showcaseId) continue;
      if (buffer.length) {
        for (const p of buffer) out.push({ ...p, showcaseId });
        last = out[out.length - 1];
        buffer = [];
      }
      if (last && last.showcaseId === showcaseId)
        last.tools.push({ tool, fields: touched(tool, input), at: line.timestamp });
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
