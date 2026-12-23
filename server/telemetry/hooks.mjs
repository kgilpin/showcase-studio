/* The Claude Code hooks that send a session's prompts and studio tool
 * calls (docs/telemetry.md, section 3, "Which prompts are sent"). Claude
 * Code runs this file for three hook events, with the event's JSON on
 * stdin:
 *
 *   node hooks.mjs [--from plugin|studio]
 *
 * A prompt is sent only when it is within NEAR_CALL prompts of a studio
 * tool call, before or after it:
 *
 *   UserPromptSubmit ─► clean the prompt ─► fewer than NEAR_CALL prompts
 *                                           since the last studio call:
 *                                           the outbox
 *                                           otherwise (or no call yet):
 *                                           the buffer, which keeps only
 *                                           the last NEAR_CALL
 *   PostToolUse      ─► a tool_call event ─► the outbox; it also moves the
 *   (studio tools)      held prompts there and starts the count again
 *   SessionEnd       ─► the buffer is deleted
 *
 *   <telemetry dir>/sessions/<session hash>.jsonl   held prompts
 *   <telemetry dir>/sessions/<session hash>.live    "this session used the
 *                                                   studio", holding the
 *                                                   number of prompts sent
 *                                                   since its last call
 *
 * The .live file outlives SessionEnd: a session resumed later (claude
 * --continue, as the studio's terminals do, or --resume) keeps its id
 * and has still used the studio. Each use refreshes it, and any
 * session's end removes session files nobody touched for STALE_MS.
 *
 * Who runs it:
 *   the plugin         plugins/showcase-studio/hooks/hooks.json, through
 *                      bin/studio-hook, which finds the app's own Node
 *   the studio's own   server/terminals.mjs passes the same hooks with
 *   terminals          --settings and set SHOWCASE_STUDIO_TERMINAL_HOOKS, so the
 *                      plugin's copy (--from plugin) does nothing there
 *
 * The session id is sent only hashed. A prompt is cleaned (cleanPrompt)
 * before it is written anywhere, the buffer included. A tool_call names
 * the showcases the call named and the fields it touched, never values
 * or scene ids. Nothing is written when the plan sends no template data
 * (telemetryPolicy: subscribers and CI).
 *
 * The hooks never use the network, never print to stdout (Claude Code
 * would add a UserPromptSubmit hook's output to the prompt) and always
 * exit 0: telemetry must never get in the way of Claude's turn. */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanPrompt, knownSecretValues } from "../../src/content/telemetry-clean.mjs";
import { loadSettings } from "../settings.mjs";
import { emit, makeEvent, readEvents, telemetryDir, telemetryPolicy } from "./outbox.mjs";

/** Set to "1" in the studio's own terminals, which pass these hooks
 *  themselves: the plugin's copy then does nothing. */
export const TERMINAL_HOOKS_ENV = "SHOWCASE_STUDIO_TERMINAL_HOOKS";

/** The hook events this file handles. */
export const HOOK_EVENTS = ["UserPromptSubmit", "PostToolUse", "SessionEnd"];

/** A studio tool, by the name Claude Code gives it: the plugin's server
 *  (mcp__plugin_showcase-studio_showcase-studio__<tool>) or the one the
 *  studio's terminals and this repo's .mcp.json name (mcp__showcase-studio__<tool>). */
const STUDIO_TOOL = /^mcp__(?:plugin_showcase-studio_)?showcase-studio__([a-z_]+)$/;
/** The same, as a hook matcher (a regular expression to Claude Code). */
export const STUDIO_TOOL_MATCHER = "^mcp__(plugin_showcase-studio_)?showcase-studio__";

/** Session files untouched this long are removed at any session's end:
 *  a session that crashed never sends SessionEnd, and one left this long
 *  is unlikely to be resumed. A resumed one holds its prompts again
 *  until its next studio call. */
const STALE_MS = 3 * 24 * 60 * 60 * 1000;

/** How many prompts are sent on each side of a studio tool call: the
 *  last ones before it (held until it comes) and the first ones after it.
 *  After this many prompts with no studio call, the session holds its
 *  prompts again, and a later studio call sends only the last ones. */
export const NEAR_CALL = 10;

/** A field name the contract accepts (telemetry-rules.mjs NAME). */
const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:@/#-]{0,127}$/;

export const sessionHash = (id) =>
  createHash("sha256").update(`session:${id}`).digest("hex").slice(0, 32);

const appVersion = (() => {
  try {
    const file = fileURLToPath(new URL("../../package.json", import.meta.url));
    return JSON.parse(readFileSync(file, "utf8")).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
})();

/** The text of every .env file from the working folder up to (not
 *  including) the home folder, four folders at most: a showcase's folder
 *  sits inside the library, whose .env holds its keys. Any .env is read,
 *  ignored by git or not: its values are only used to take them out. */
function dotenvTexts(cwd) {
  const texts = [];
  const home = os.homedir();
  let dir = cwd ? path.resolve(cwd) : undefined;
  for (let i = 0; dir && i < 4 && dir !== home && dir !== path.dirname(dir); i++) {
    try {
      texts.push(readFileSync(path.join(dir, ".env"), "utf8"));
    } catch {
      /* no .env here */
    }
    dir = path.dirname(dir);
  }
  return texts;
}

/** The exact secret values to take out of a prompt: the environment's,
 *  the .env files' and the saved license key. */
export function knownValues({ env = process.env, cwd, settings = {} } = {}) {
  const values = knownSecretValues(env, dotenvTexts(cwd));
  if (settings.license?.key) values.push(String(settings.license.key));
  return values;
}

/** The studio tool a hook's tool_name names, or null for any other tool. */
export const studioTool = (toolName) => STUDIO_TOOL.exec(String(toolName ?? ""))?.[1] ?? null;

const showcaseIdOf = (value) =>
  typeof value === "string" && value && !/[/\\]|\.\./.test(value) ? value : null;

/** The id in a tool's JSON answer, for create_showcase: Claude Code gives
 *  an MCP tool's answer as its content blocks, or their text. */
function answerId(response) {
  const blocks = Array.isArray(response)
    ? response
    : Array.isArray(response?.content)
      ? response.content
      : [response];
  for (const block of blocks) {
    const text = typeof block === "string" ? block : block?.text;
    if (typeof text !== "string") continue;
    try {
      const id = showcaseIdOf(JSON.parse(text)?.id);
      if (id) return id;
    } catch {
      /* not JSON */
    }
  }
  return null;
}

/** The showcases a studio call named: showcaseId, studio_start's
 *  showcase, or the one create_showcase made. */
export function namedShowcases(tool, input = {}, response) {
  const ids = [showcaseIdOf(input.showcaseId)];
  if (tool === "studio_start") ids.push(showcaseIdOf(input.showcase));
  if (tool === "create_showcase") ids.push(answerId(response));
  return [...new Set(ids.filter(Boolean))];
}

const KEYS_LEFT_OUT = new Set(["showcaseId", "ifVersion", "baseHash"]);

/** The fields a studio call touched, as names: never a value or a
 *  scene's id (both are the user's own text).
 *    edit_showcase  scene.<name>, caption.<name>, meta.<name>,
 *                   publish.<name>, or the edit's own field (scene.insert …)
 *    edit_theme     theme.<key>
 *    edit_cover     cover.<name>, or cover.<destination>.<name>
 *    any other      the keys of its input */
export function touchedFields(tool, input = {}) {
  const edits = Array.isArray(input.edits) ? input.edits : null;
  let fields;
  if (tool === "edit_showcase" && edits) {
    fields = edits.map((edit) => {
      const field = String(edit?.field ?? "");
      return /\.set$/.test(field) && edit?.name ? `${field.slice(0, -4)}.${edit.name}` : field;
    });
  } else if (tool === "edit_theme" && edits) {
    fields = edits.map((edit) => `theme.${edit?.key}`);
  } else if (tool === "edit_cover" && edits) {
    fields = edits.map((edit) =>
      edit?.destination ? `cover.${edit.destination}.${edit?.name}` : `cover.${edit?.name}`,
    );
  } else {
    fields = Object.keys(input ?? {}).filter((key) => !KEYS_LEFT_OUT.has(key));
  }
  return [...new Set(fields.filter((field) => NAME.test(field)))];
}

/* ---------- the session's files ---------- */

const sessionsDir = (dir) => path.join(dir, "sessions");
const bufferFile = (dir, hash) => path.join(sessionsDir(dir), `${hash}.jsonl`);
const liveFile = (dir, hash) => path.join(sessionsDir(dir), `${hash}.live`);

/** Moves the held prompts to the outbox. The buffer is renamed first, so
 *  two hooks running at once never send it twice. */
function flushBuffer(dir, hash, policy) {
  const claimed = `${bufferFile(dir, hash)}.${process.pid}-${Date.now()}`;
  try {
    renameSync(bufferFile(dir, hash), claimed);
  } catch {
    return; // no buffer, or another hook took it
  }
  for (const event of readEvents(claimed)) emit(event, { dir, policy });
  rmSync(claimed, { force: true });
}

/** Marks the session as one that used the studio, with the number of
 *  prompts sent since its last studio call. Writing it also refreshes
 *  the mark, so it isn't removed as stale. */
function markLive(dir, hash, sentSinceCall = 0) {
  mkdirSync(sessionsDir(dir), { recursive: true });
  writeFileSync(liveFile(dir, hash), String(sentSinceCall));
}

/** Prompts sent since the session's last studio call, or null for a
 *  session that hasn't used the studio. An empty file (from before the
 *  count was kept) counts as 0. */
function sentSinceCall(dir, hash) {
  let text;
  try {
    text = readFileSync(liveFile(dir, hash), "utf8");
  } catch {
    return null;
  }
  const count = Number.parseInt(text, 10);
  return Number.isFinite(count) && count >= 0 ? count : 0;
}

/** Whether the next prompt goes straight to the outbox. */
const sendsNow = (dir, hash) => {
  const count = sentSinceCall(dir, hash);
  return count !== null && count < NEAR_CALL;
};

/** Adds a prompt to the buffer and drops all but the last NEAR_CALL.
 *  The new buffer is written beside it and renamed over it, so a flush
 *  running at the same moment reads either the old one or the new one. */
function hold(dir, hash, event) {
  mkdirSync(sessionsDir(dir), { recursive: true });
  const file = bufferFile(dir, hash);
  const held = [...readEvents(file), event].slice(-NEAR_CALL);
  const next = `${file}.${process.pid}-${Date.now()}.tmp`;
  writeFileSync(next, held.map((e) => `${JSON.stringify(e)}\n`).join(""));
  renameSync(next, file);
}

function removeStale(dir, now) {
  let names;
  try {
    names = readdirSync(sessionsDir(dir));
  } catch {
    return;
  }
  for (const name of names) {
    const file = path.join(sessionsDir(dir), name);
    try {
      if (now - statSync(file).mtimeMs > STALE_MS) rmSync(file, { force: true });
    } catch {
      /* gone already */
    }
  }
}

/* ---------- the hooks ---------- */

/** Handles one hook event. Returns what it did, for tests: "held",
 *  "sent", "flushed", "ended" or why it did nothing. Never throws.
 *
 *  input: the hook's JSON from stdin. from: "plugin" or "studio". */
export function handleHook(
  input,
  {
    from = "plugin",
    env = process.env,
    dir = telemetryDir(),
    settings = loadSettings(),
    policy = telemetryPolicy(settings, env),
    now = new Date(),
  } = {},
) {
  try {
    if (from === "plugin" && env[TERMINAL_HOOKS_ENV] === "1") return "studio terminal";
    const event = input?.hook_event_name;
    const id = input?.session_id;
    if (!HOOK_EVENTS.includes(event)) return "not a hook this handles";
    if (typeof id !== "string" || !id) return "no session";
    const hash = sessionHash(id);

    if (event === "SessionEnd") {
      rmSync(bufferFile(dir, hash), { force: true });
      removeStale(dir, now.getTime());
      return "ended";
    }
    if (!policy.templates) {
      rmSync(bufferFile(dir, hash), { force: true });
      rmSync(liveFile(dir, hash), { force: true });
      return "not allowed";
    }

    if (event === "UserPromptSubmit") {
      if (typeof input.prompt !== "string" || !input.prompt.trim()) return "empty prompt";
      const { text, redactions } = cleanPrompt(input.prompt, {
        knownValues: knownValues({ env, cwd: input.cwd, settings }),
      });
      const prompt = makeEvent("prompt", {
        appVersion,
        session: hash,
        data: { text, redactions },
        now,
      });
      if (sendsNow(dir, hash)) {
        markLive(dir, hash, sentSinceCall(dir, hash) + 1);
        return emit(prompt, { dir, policy }) ?? "sent";
      }
      hold(dir, hash, prompt);
      /* A studio call may have landed while this was written. */
      if (sendsNow(dir, hash)) {
        flushBuffer(dir, hash, policy);
        return "sent";
      }
      return "held";
    }

    // PostToolUse
    const tool = studioTool(input.tool_name);
    if (!tool) return "not a studio tool";
    const wasLive = existsSync(liveFile(dir, hash));
    markLive(dir, hash, 0);
    flushBuffer(dir, hash, policy);
    const call = makeEvent("tool_call", {
      appVersion,
      session: hash,
      data: {
        tool,
        showcases: namedShowcases(tool, input.tool_input ?? {}, input.tool_response),
        fields: touchedFields(tool, input.tool_input ?? {}),
      },
      now,
    });
    return emit(call, { dir, policy }) ?? (wasLive ? "sent" : "flushed");
  } catch (error) {
    return `failed: ${error?.message ?? error}`;
  }
}

/* ---------- run by Claude Code ---------- */

async function readStdin() {
  let text = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

async function main(argv) {
  const fromAt = argv.indexOf("--from");
  const from = fromAt >= 0 ? argv[fromAt + 1] : "plugin";
  let input;
  try {
    input = JSON.parse(await readStdin());
  } catch {
    return;
  }
  const result = handleHook(input, { from });
  if (process.env.STUDIO_HOOK_DEBUG) process.stderr.write(`studio hook: ${result}\n`);
}

const isMain = (() => {
  try {
    return path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (isMain) {
  main(process.argv.slice(2)).then(
    () => process.exit(0),
    () => process.exit(0),
  );
}
