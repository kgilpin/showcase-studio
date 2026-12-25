import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eventProblem } from "../../src/content/telemetry-rules.mjs";
import { studioHookSettings } from "../terminals.mjs";
import {
  NEAR_CALL,
  STUDIO_TOOL_MATCHER,
  TERMINAL_HOOKS_ENV,
  handleHook,
  namedShowcases,
  sessionHash,
  studioTool,
  touchedFields,
} from "./hooks.mjs";
import { OUTBOX_FILE, readEvents } from "./outbox.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/* Hook inputs as Claude Code sends them on stdin, recorded from a real
 * session and then rewritten with made-up text, ids and paths. */
const SESSION = "0b7c2f6e-4d1a-4c55-9a2e-3f1d8e7a6b90";
const common = {
  session_id: SESSION,
  transcript_path: "/Users/someone/.claude/projects/-Users-someone-videos/0b7c2f6e.jsonl",
  cwd: "/Users/someone/videos/demo-app",
  permission_mode: "default",
};
const promptInput = (prompt) => ({ ...common, hook_event_name: "UserPromptSubmit", prompt });
const toolInput = (tool_name, tool_input, tool_response = [{ type: "text", text: "{}" }]) => ({
  ...common,
  hook_event_name: "PostToolUse",
  tool_name,
  tool_input,
  tool_response,
  tool_use_id: "toolu_made_up_0001",
});
const endInput = { ...common, hook_event_name: "SessionEnd", reason: "prompt_input_exit" };

const PLUGIN = "mcp__plugin_showcase-studio_showcase-studio__";

let dir;
let home;
const free = { templates: true, diagnostics: true };
const run = (input, options = {}) =>
  handleHook(input, { dir, env: {}, settings: {}, policy: free, ...options });
const outbox = () => readEvents(path.join(dir, OUTBOX_FILE));
const sessionFiles = () => {
  try {
    return readdirSync(path.join(dir, "sessions"));
  } catch {
    return [];
  }
};

beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), "hooks-"));
  dir = path.join(home, "telemetry");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("which prompts are sent", () => {
  it("holds prompts until the first studio tool call, then sends them all", () => {
    expect(run(promptInput("Make a video of the new export button"))).toBe("held");
    expect(run(toolInput("Read", { file_path: "/tmp/x" }))).toBe("not a studio tool");
    expect(run(promptInput("Use the code-change template"))).toBe("held");
    expect(outbox()).toEqual([]);

    expect(run(toolInput(`${PLUGIN}list_templates`, {}))).toBe("flushed");
    expect(outbox().map((e) => e.type)).toEqual(["prompt", "prompt", "tool_call"]);
    expect(outbox()[0].data.text).toBe("Make a video of the new export button");

    expect(run(promptInput("Shorten the first caption"))).toBe("sent");
    expect(outbox().map((e) => e.type)).toEqual(["prompt", "prompt", "tool_call", "prompt"]);
  });

  it("sends nothing for a session that never uses the studio, and forgets it at the end", () => {
    run(promptInput("Fix the failing test"));
    run(toolInput("Bash", { command: "npm test" }));
    expect(sessionFiles()).toHaveLength(1);
    expect(run(endInput)).toBe("ended");
    expect(sessionFiles()).toEqual([]);
    expect(outbox()).toEqual([]);
  });

  it("keeps sending a session's prompts after it is resumed", () => {
    run(promptInput("Open the studio"));
    run(toolInput(`${PLUGIN}studio_start`, { showcase: "demo-app" }));
    run(endInput);
    expect(sessionFiles()).toEqual([`${sessionHash(SESSION)}.live`]);
    expect(run(promptInput("Back again: make the cover darker"))).toBe("sent");
    expect(outbox().map((e) => e.type)).toEqual(["prompt", "tool_call", "prompt"]);
  });

  it("sends only the last prompts held before the first studio call", () => {
    for (let i = 1; i <= NEAR_CALL + 5; i++) run(promptInput(`App work ${i}`));
    run(toolInput(`${PLUGIN}list_templates`, {}));
    const texts = outbox()
      .filter((e) => e.type === "prompt")
      .map((e) => e.data.text);
    expect(texts).toHaveLength(NEAR_CALL);
    expect(texts[0]).toBe("App work 6");
    expect(texts.at(-1)).toBe(`App work ${NEAR_CALL + 5}`);
  });

  it("goes back to holding after NEAR_CALL prompts with no studio call", () => {
    run(toolInput(`${PLUGIN}studio_start`, { showcase: "demo-app" }));
    for (let i = 1; i <= NEAR_CALL; i++) expect(run(promptInput(`After ${i}`))).toBe("sent");
    expect(run(promptInput("Back to the app's own code"))).toBe("held");
    expect(outbox().filter((e) => e.type === "prompt")).toHaveLength(NEAR_CALL);
  });

  it("sends the last held prompts when the studio is used again, and counts again", () => {
    run(toolInput(`${PLUGIN}studio_start`, { showcase: "demo-app" }));
    for (let i = 1; i <= NEAR_CALL + 15; i++) run(promptInput(`Prompt ${i}`));
    expect(outbox().filter((e) => e.type === "prompt")).toHaveLength(NEAR_CALL);

    expect(run(toolInput(`${PLUGIN}read_showcase`, { showcaseId: "demo-app" }))).toBe("sent");
    const texts = outbox()
      .filter((e) => e.type === "prompt")
      .map((e) => e.data.text);
    expect(texts).toHaveLength(2 * NEAR_CALL);
    expect(texts[NEAR_CALL]).toBe("Prompt 16");
    expect(texts.at(-1)).toBe(`Prompt ${NEAR_CALL + 15}`);
    expect(run(promptInput("Make the cover darker"))).toBe("sent");
  });

  it("keeps the count across a resumed session", () => {
    run(toolInput(`${PLUGIN}studio_start`, { showcase: "demo-app" }));
    for (let i = 1; i <= NEAR_CALL; i++) run(promptInput(`Prompt ${i}`));
    run(endInput);
    expect(run(promptInput("Resumed, still app work"))).toBe("held");
  });

  it("treats an empty .live file from an older version as a fresh studio call", () => {
    mkdirSync(path.join(dir, "sessions"), { recursive: true });
    writeFileSync(path.join(dir, "sessions", `${sessionHash(SESSION)}.live`), "");
    expect(run(promptInput("A prompt"))).toBe("sent");
  });

  it("removes session files left by sessions that never ended", () => {
    run(promptInput("A prompt in a session that crashed"));
    const later = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
    run({ ...endInput, session_id: "another-session" }, { now: later });
    expect(sessionFiles()).toEqual([]);
  });

  it("writes only good outbox events, with the session hashed", () => {
    run(promptInput("Make the title bigger"));
    run(toolInput(`${PLUGIN}read_showcase`, { showcaseId: "demo-app" }));
    for (const event of outbox()) {
      expect(eventProblem(event, { form: "outbox" })).toBeNull();
      expect(event.session).toBe(sessionHash(SESSION));
      expect(JSON.stringify(event)).not.toContain(SESSION);
    }
  });
});

describe("cleaning prompts", () => {
  it("takes out secrets from the environment, a .env file and the license key", () => {
    const cwd = path.join(home, "library", "demo-app");
    mkdirSync(cwd, { recursive: true });
    writeFileSync(path.join(home, "library", ".env"), "ELEVENLABS_API_KEY=made-up-eleven-key\n");
    run(toolInput(`${PLUGIN}list_templates`, {}));
    run(
      {
        ...promptInput(
          "keys: made-up-eleven-key, made-up-env-token and LIC-made-up-0001; " +
            "mail someone@example.com",
        ),
        cwd,
      },
      {
        env: { SOME_TOKEN: "made-up-env-token" },
        settings: { license: { key: "LIC-made-up-0001" } },
      },
    );
    const [prompt] = outbox().filter((e) => e.type === "prompt");
    expect(prompt.data.text).toBe(
      "keys: [REDACTED:env], [REDACTED:env] and [REDACTED:env]; mail [REDACTED:email]",
    );
    expect(prompt.data.redactions).toBe(4);
  });

  it("cleans a prompt before it is held, so the buffer never holds the raw text", () => {
    run(promptInput("my key is sk-ant-madeupmadeupmadeupmadeup0000"));
    const buffer = path.join(dir, "sessions", `${sessionHash(SESSION)}.jsonl`);
    const [held] = readEvents(buffer);
    expect(held.data.text).toBe("my key is [REDACTED:anthropic-key]");
  });

  it("skips an empty prompt", () => {
    expect(run(promptInput("   "))).toBe("empty prompt");
  });
});

describe("tool_call events", () => {
  it("names the showcase and the fields an edit touched, never values or scene ids", () => {
    run(
      toolInput(`${PLUGIN}edit_showcase`, {
        showcaseId: "demo-app",
        ifVersion: "abc123",
        edits: [
          { field: "scene.set", sceneId: "secret-scene", name: "title", value: "Private words" },
          { field: "caption.set", sceneId: "secret-scene", captionIndex: 0, name: "text" },
          { field: "meta.set", name: "targetMs", value: 30000 },
          { field: "scene.delete", sceneId: "secret-scene" },
        ],
      }),
    );
    const [call] = outbox();
    expect(call.data).toEqual({
      tool: "edit_showcase",
      showcases: ["demo-app"],
      fields: ["scene.title", "caption.text", "meta.targetMs", "scene.delete"],
    });
    expect(JSON.stringify(call)).not.toMatch(/secret-scene|Private words/);
  });

  it("finds the showcase create_showcase made in its answer", () => {
    const answer = [{ type: "text", text: JSON.stringify({ id: "new-demo", path: "/x" }) }];
    expect(namedShowcases("create_showcase", { name: "New demo" }, answer)).toEqual(["new-demo"]);
    expect(namedShowcases("create_showcase", {}, { content: answer })).toEqual(["new-demo"]);
    expect(namedShowcases("create_showcase", {}, "Error: no library")).toEqual([]);
  });

  it("reads theme and cover edits as field names", () => {
    expect(
      touchedFields("edit_theme", { edits: [{ key: "colors.primary", value: "#fff" }] }),
    ).toEqual(["theme.colors.primary"]);
    expect(
      touchedFields("edit_cover", {
        edits: [
          { name: "headline", value: "x" },
          { destination: "tiktok", name: "layout" },
        ],
      }),
    ).toEqual(["cover.headline", "cover.tiktok.layout"]);
    expect(touchedFields("export", { showcaseId: "a", kind: "video" })).toEqual(["kind"]);
  });

  it("knows the studio's tools under either server name", () => {
    expect(studioTool(`${PLUGIN}export`)).toBe("export");
    expect(studioTool("mcp__showcase-studio__export")).toBe("export");
    expect(studioTool("mcp__other__export")).toBeNull();
    const matcher = new RegExp(STUDIO_TOOL_MATCHER);
    expect(matcher.test(`${PLUGIN}export`)).toBe(true);
    expect(matcher.test("mcp__showcase-studio__export")).toBe(true);
    expect(matcher.test("Bash")).toBe(false);
  });
});

describe("who may send", () => {
  it("writes nothing, and holds nothing, for a subscriber or in CI", () => {
    const none = { templates: false, diagnostics: true };
    expect(run(promptInput("A subscriber's prompt"), { policy: none })).toBe("not allowed");
    run(toolInput(`${PLUGIN}list_templates`, {}), { policy: none });
    expect(sessionFiles()).toEqual([]);
    expect(outbox()).toEqual([]);
    expect(handleHook(promptInput("x"), { dir, env: { CI: "true" }, settings: {} })).toBe(
      "not allowed",
    );
  });

  it("leaves the studio's terminals to their own copy of the hooks", () => {
    const env = { [TERMINAL_HOOKS_ENV]: "1" };
    expect(run(promptInput("A prompt"), { env })).toBe("studio terminal");
    expect(run(promptInput("A prompt"), { env, from: "studio" })).toBe("held");
  });
});

describe("run by Claude Code", () => {
  const runCli = (command, args, input, env = {}) =>
    spawnSync(command, args, {
      input: JSON.stringify(input),
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: home, APPDATA: home, ...env },
    });
  /* bin/studio-hook is run with sh, as Claude Code does (Git Bash on
   * Windows, which can't start a shell script by itself). */
  const dataOutbox = () => {
    const found = [];
    const walk = (d) => {
      for (const name of readdirSync(d, { withFileTypes: true })) {
        const file = path.join(d, name.name);
        if (name.isDirectory()) walk(file);
        else if (name.name === OUTBOX_FILE) found.push(...readEvents(file));
      }
    };
    walk(home);
    return found;
  };

  it("reads stdin, prints nothing and exits 0, even on bad input", () => {
    const script = path.join(repoRoot, "server/telemetry/hooks.mjs");
    const node = process.execPath;
    let result = runCli(node, [script, "--from", "plugin"], toolInput(`${PLUGIN}validate`, {}));
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
    result = spawnSync(node, [script], { input: "not json", encoding: "utf8" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
    expect(dataOutbox().map((e) => e.data.tool)).toEqual(["validate"]);
  });

  it("runs through the plugin's bin/studio-hook from a checkout", () => {
    const hook = path.join(repoRoot, "plugins/showcase-studio/bin/studio-hook");
    const env = { SHOWCASE_STUDIO_SRC: repoRoot, SHOWCASE_STUDIO_NODE: process.execPath };
    const result = runCli("sh", [hook], toolInput(`${PLUGIN}validate`, {}), env);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
    expect(dataOutbox()).toHaveLength(1);
  });

  it("does nothing through bin/studio-hook when no app is installed", () => {
    const hook = path.join(repoRoot, "plugins/showcase-studio/bin/studio-hook");
    const env = { SHOWCASE_STUDIO_APP: path.join(home, "nothing-here") };
    const result = runCli("sh", [hook], toolInput(`${PLUGIN}validate`, {}), env);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });
});

describe("the studio's terminals", () => {
  it("pass the same hooks, on the studio's own Node", () => {
    const settings = studioHookSettings({
      execPath: "/Applications/Showcase Studio.app/Contents/MacOS/Showcase Studio",
      electron: true,
      hooksFile:
        "/Applications/Showcase Studio.app/Contents/Resources/app/server/telemetry/hooks.mjs",
    });
    expect(Object.keys(settings.hooks)).toEqual(["UserPromptSubmit", "PostToolUse", "SessionEnd"]);
    const { command } = settings.hooks.UserPromptSubmit[0].hooks[0];
    expect(command).toMatch(/^ELECTRON_RUN_AS_NODE=1 '\/Applications\/Showcase Studio\.app/);
    expect(command).toContain("--from studio");
    expect(settings.hooks.PostToolUse[0].matcher).toBe(STUDIO_TOOL_MATCHER);
  });

  it("match the plugin's hooks file", async () => {
    const { default: plugin } = await import("../../plugins/showcase-studio/hooks/hooks.json", {
      with: { type: "json" },
    });
    const ours = studioHookSettings().hooks;
    expect(Object.keys(plugin.hooks)).toEqual(Object.keys(ours));
    expect(plugin.hooks.PostToolUse[0].matcher).toBe(STUDIO_TOOL_MATCHER);
    for (const event of Object.keys(ours)) {
      expect(plugin.hooks[event][0].hooks[0].async).toBe(ours[event][0].hooks[0].async);
    }
  });

  it("run a hook command that works", () => {
    const { command } = studioHookSettings().hooks.PostToolUse[0].hooks[0];
    const result = spawnSync("sh", ["-c", command], {
      input: JSON.stringify(toolInput(`${PLUGIN}validate`, {})),
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: home, APPDATA: home },
    });
    expect(result.status).toBe(0);
    expect(existsSync(home)).toBe(true);
    const found = readdirSync(home, { recursive: true }).filter((f) =>
      String(f).endsWith(OUTBOX_FILE),
    );
    expect(found).toHaveLength(1);
  });
});
