import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eventProblem } from "../../src/content/telemetry-rules.mjs";
import { applySceneEditsToFolder } from "../scene-edit.mjs";
import { findTemplate, starterShowcaseYaml } from "../showcase-templates.mjs";
import { createTemplateEvents, readRecord, recordFile } from "./scenes.mjs";
import { emit, makeEvent, readEvents, OUTBOX_FILE } from "./outbox.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

let library;
let events;
let telemetry;
beforeEach(() => {
  library = mkdtempSync(path.join(os.tmpdir(), "template-events-"));
  events = [];
  telemetry = createTemplateEvents({
    getLibrary: () => library,
    env: {},
    /* Every event the studio writes has to be a good one: a problem here
     * is a bug, so it fails the test rather than being dropped. */
    emit: (type, { showcase, data }) => {
      const event = makeEvent(type, { appVersion: "1.3.0", showcase, data });
      const problem = eventProblem(event, { form: "outbox" });
      if (problem) throw new Error(`${type}: ${problem}`);
      events.push(event);
      return null;
    },
  });
});
afterEach(() => rmSync(library, { recursive: true, force: true }));

const ofType = (type) => events.filter((event) => event.type === type);

/** A showcase made from a template, as the studio's createShowcase does. */
function create(id, templateId, title = "A video") {
  const template = templateId ? findTemplate(library, templateId) : undefined;
  mkdirSync(path.join(library, id), { recursive: true });
  writeFileSync(path.join(library, id, "showcase.yaml"), starterShowcaseYaml(title, { template }));
  return telemetry.created(id, template);
}

/** An edit by Claude's edit_showcase, then its change-log line. */
function mcpEdit(id, edits) {
  const result = applySceneEditsToFolder(library, { showcaseId: id, edits });
  expect(result.ok, result.error).toBe(true);
  return telemetry.noteChange({ source: "mcp", showcaseId: id, file: "showcase.yaml", edits });
}

const writeShowcase = (id, doc) =>
  writeFileSync(path.join(library, id, "showcase.yaml"), stringify(doc));
const readShowcase = (id) => parse(readFileSync(path.join(library, id, "showcase.yaml"), "utf8"));

describe("a new showcase", () => {
  it("records where each scene came from, and sends showcase_created", () => {
    create("demo", "feature-explainer");
    const record = readRecord(library, "demo");
    expect(record.startedFrom).toEqual({ template: "feature-explainer", version: 1 });
    expect(record.from).toEqual({
      title: "title",
      problem: "problem",
      answer: "answer",
      "point-1": "point-1",
      "point-2": "point-2",
      "point-3": "point-3",
      end: "end",
    });
    expect(recordFile(library, "demo")).toBe(
      path.join(library, ".studio", "telemetry", "demo.json"),
    );
    const [event] = ofType("showcase_created");
    expect(event.showcase).toBe("demo");
    expect(event.data).toEqual({
      template: "feature-explainer",
      templateVersion: "1",
      scenes: ["title", "problem", "answer", "point-1", "point-2", "point-3", "end"],
    });
  });

  it("counts the starter scene of one with no template as added", () => {
    create("plain");
    expect(ofType("showcase_created")[0].data).toEqual({ template: "other", scenes: ["added"] });
    expect(readRecord(library, "plain").from.intro).toMatch(/^added:[0-9a-f]+$/);
  });
});

describe("edits", () => {
  it("keeps from through a rename and a reorder, and names no scene id", () => {
    create("demo", "feature-explainer");
    events.length = 0;
    mcpEdit("demo", [{ field: "scene.set", sceneId: "point-1", name: "id", value: "my-point" }]);
    expect(events).toEqual([]);
    expect(readRecord(library, "demo").from["my-point"]).toBe("point-1");

    mcpEdit("demo", [
      { field: "scene.set", sceneId: "my-point", name: "title", value: "Something new" },
      { field: "scene.move", sceneId: "end", index: 0 },
    ]);
    expect(ofType("edit").map((e) => e.data)).toEqual([
      { scene: "point-1", field: "title", source: "mcp" },
      { scene: "meta", field: "scenes.order", source: "mcp" },
    ]);
    expect(JSON.stringify(events)).not.toContain("my-point");
  });

  it("gives a copy its source's from, and a new scene a token of its own", () => {
    create("demo", "feature-explainer");
    const hook = readShowcase("demo").scenes.find((s) => s.id === "problem");
    mcpEdit("demo", [{ field: "scene.insert", index: 2, scene: { ...hook, id: "problem-2" } }]);
    mcpEdit("demo", [
      { field: "scene.insert", index: 0, scene: { id: "mine", theme: "statement", title: "Hi" } },
    ]);
    const { from } = readRecord(library, "demo");
    expect(from["problem-2"]).toBe("problem");
    expect(from.mine).toMatch(/^added:/);
    const added = ofType("edit").filter((e) => e.data.field === "scene.added");
    expect(added.map((e) => e.data.scene)).toEqual(["problem", from.mine]);
    /* A later edit to the added scene names the same token. */
    events.length = 0;
    mcpEdit("demo", [{ field: "scene.set", sceneId: "mine", name: "title", value: "Hello" }]);
    expect(ofType("edit")[0].data).toEqual({ scene: from.mine, field: "title", source: "mcp" });
  });

  it("counts a page edit as ui, and a theme edit as showcase-wide", () => {
    create("demo", "feature-explainer");
    writeFileSync(path.join(library, "demo", "theme.yaml"), "colors:\n  accent: '#ff0000'\n");
    telemetry.noteChange({ source: "ui", showcaseId: "demo", file: "theme.yaml" });
    expect(ofType("edit").map((e) => e.data)).toEqual([
      { scene: "meta", field: "theme.colors.accent", source: "ui" },
    ]);
  });

  it("ignores lengths the build writes", () => {
    create("demo", "feature-explainer");
    const doc = readShowcase("demo");
    doc.scenes[0].durationMs = 4200;
    doc.scenes[0].captions[0].durationMs = 4200;
    writeShowcase("demo", doc);
    expect(telemetry.noteOutside("demo").filter((e) => e.type === "edit")).toEqual([]);
  });

  it("loses from for a scene renamed outside the studio", () => {
    create("demo", "feature-explainer");
    const doc = readShowcase("demo");
    doc.scenes[1].id = "renamed-by-hand";
    writeShowcase("demo", doc);
    telemetry.noteOutside("demo");
    const { from } = readRecord(library, "demo");
    expect(from["renamed-by-hand"]).toMatch(/^added:/);
    expect(ofType("edit").map((e) => [e.data.scene, e.data.field, e.data.source])).toEqual([
      [from["renamed-by-hand"], "scene.added", "outside"],
      ["problem", "scene.removed", "outside"],
    ]);
  });

  it("finds nothing left when the watcher sees Claude's own write", () => {
    create("demo", "feature-explainer");
    mcpEdit("demo", [{ field: "scene.set", sceneId: "end", name: "title", value: "Bye" }]);
    events.length = 0;
    expect(telemetry.noteOutside("demo")).toEqual([]);
  });

  it("sends template_switched when meta.template changes", () => {
    create("demo", "feature-explainer");
    mcpEdit("demo", [{ field: "meta.set", name: "template", value: "how-to" }]);
    const version = findTemplate(library, "how-to").version;
    expect(ofType("template_switched")[0].data).toEqual({
      fromTemplate: "feature-explainer",
      fromVersion: "1",
      toTemplate: "how-to",
      toVersion: String(version),
    });
    expect(ofType("edit").map((e) => e.data.field)).toEqual(["meta.template"]);
  });

  it("starts a record for a showcase made before telemetry, without events", () => {
    mkdirSync(path.join(library, "old"));
    writeFileSync(path.join(library, "old", "showcase.yaml"), starterShowcaseYaml("Old"));
    expect(
      telemetry.noteChange({ source: "ui", showcaseId: "old", file: "showcase.yaml" }),
    ).toEqual([]);
    expect(readRecord(library, "old").startedFrom).toBeNull();
  });
});

describe("a library's own template", () => {
  beforeEach(() => {
    mkdirSync(path.join(library, "showcase_templates"));
    writeFileSync(
      path.join(library, "showcase_templates", "pitch.yaml"),
      [
        "name: Pitch",
        "guidance: Write to someone@example.com about it.",
        "scenes:",
        "  - id: ask",
        "    title: The ask",
      ].join("\n"),
    );
  });

  it("is sent once per version, cleaned, and named custom:<hash>", () => {
    create("one", "pitch");
    create("two", "pitch");
    const custom = ofType("custom_template");
    expect(custom).toHaveLength(1);
    expect(custom[0].data.text).toContain("[REDACTED:email]");
    expect(custom[0].data.text).not.toContain("someone@example.com");
    const name = `custom:${custom[0].data.hash}`;
    expect(ofType("showcase_created").map((e) => e.data.template)).toEqual([name, name]);
    expect(readRecord(library, "one").from).toEqual({ ask: "ask" });
  });
});

describe("snapshots", () => {
  /* built-on-your-code was made from feature-explainer. Its history, as
   * the studio would have seen it: the opening scene renamed (by-hand),
   * the three points renamed, the answer dropped, a new first scene, and
   * then the rest written by hand. The prototype found the same scenes
   * by matching ids and positions. */
  it("gives built-on-your-code the scenes, dropped scenes and length the prototype found", () => {
    create("built-on-your-code", "feature-explainer");
    mcpEdit("built-on-your-code", [
      { field: "scene.set", sceneId: "problem", name: "id", value: "by-hand" },
      { field: "scene.set", sceneId: "point-1", name: "id", value: "knows-your-app" },
      { field: "scene.set", sceneId: "point-2", name: "id", value: "keeps-up" },
      { field: "scene.set", sceneId: "point-3", name: "id", value: "every-version" },
      { field: "scene.delete", sceneId: "answer" },
      {
        field: "scene.insert",
        index: 0,
        scene: { id: "separate-tool", theme: "console", title: "Two places" },
      },
    ]);
    copyFileSync(
      path.join(REPO, "showcases", "built-on-your-code", "showcase.yaml"),
      path.join(library, "built-on-your-code", "showcase.yaml"),
    );
    telemetry.noteOutside("built-on-your-code");
    events.length = 0;

    const [event] = telemetry.snapshot("built-on-your-code", "video-43");
    expect(event.type).toBe("snapshot");
    expect(event.data.reason).toBe("video-43");
    const snap = event.data.snapshot;
    expect(snap.startedFrom).toEqual({ template: "feature-explainer", version: 1 });
    expect(snap.template).toBe("feature-explainer");
    expect(snap.view).toBe("embed");
    expect(snap.goal).toBe("explain");
    expect(snap.scenes.map((s) => s.from)).toEqual([
      expect.stringMatching(/^added:/),
      "problem",
      "title",
      "point-1",
      "point-2",
      "point-3",
      "end",
    ]);
    expect(snap.scenes.map((s) => s.ms)).toEqual([4509, 4369, 4787, 11897, 10828, 8924, 5544]);
    expect(snap.scenes.map((s) => s.theme)).toEqual([
      "console",
      "console",
      "console",
      "console",
      "console",
      "console",
      "statement",
    ]);
    expect(snap.dropped).toEqual(["answer"]);
    expect(snap.length).toEqual({ ms: 50858, targetMs: null, templateTargetMs: 45000 });
    /* No user text: no scene id, title or caption. */
    const text = JSON.stringify(event);
    for (const own of ["separate-tool", "knows-your-app", "Your video lives", "jump"]) {
      expect(text).not.toContain(own);
    }
  });

  it("takes one for a post link, after share_recorded", () => {
    create("demo", "feature-explainer");
    events.length = 0;
    telemetry.shareRecorded("demo", "tiktok");
    expect(events.map((e) => [e.type, e.data.platform ?? e.data.reason])).toEqual([
      ["share_recorded", "tiktok"],
      ["snapshot", "post"],
    ]);
    expect(events[1].data.snapshot.checksLeft).toEqual(expect.any(Array));
  });

  it("works out a showcase made before telemetry by its ids", () => {
    mkdirSync(path.join(library, "built-on-your-code"));
    copyFileSync(
      path.join(REPO, "showcases", "built-on-your-code", "showcase.yaml"),
      path.join(library, "built-on-your-code", "showcase.yaml"),
    );
    const [event] = telemetry.snapshot("built-on-your-code", "video");
    expect(event.data.snapshot.startedFrom).toBeNull();
    expect(event.data.snapshot.dropped).toEqual([
      "problem",
      "answer",
      "point-1",
      "point-2",
      "point-3",
    ]);
  });
});

describe("the real outbox", () => {
  it("takes every event as written", () => {
    const dir = path.join(library, "outbox");
    const real = createTemplateEvents({
      getLibrary: () => library,
      env: {},
      emit: (type, event) =>
        emit(makeEvent(type, { appVersion: "1.3.0", ...event }), {
          dir,
          policy: { templates: true, diagnostics: true },
        }),
    });
    mkdirSync(path.join(library, "demo"));
    const template = findTemplate(library, "code-change");
    writeFileSync(
      path.join(library, "demo", "showcase.yaml"),
      starterShowcaseYaml("D", { template }),
    );
    real.created("demo", template);
    real.snapshot("demo", "video-draft");
    expect(readEvents(path.join(dir, OUTBOX_FILE)).map((e) => e.type)).toEqual([
      "showcase_created",
      "snapshot",
    ]);
  });

  it("writes nothing for a subscriber", () => {
    const dir = path.join(library, "outbox");
    const real = createTemplateEvents({
      getLibrary: () => library,
      emit: (type, event) =>
        emit(makeEvent(type, { appVersion: "1.3.0", ...event }), {
          dir,
          policy: { templates: false, diagnostics: true },
        }),
    });
    mkdirSync(path.join(library, "demo"));
    writeFileSync(path.join(library, "demo", "showcase.yaml"), starterShowcaseYaml("D"));
    expect(real.created("demo")).toEqual([]);
    expect(readEvents(path.join(dir, OUTBOX_FILE))).toEqual([]);
  });
});
