/* The analysis (docs/telemetry.md, section 6) on made-up events: no
 * real prompt or device appears here. */
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eventProblem, kindOf } from "../../src/content/telemetry-rules.mjs";
import { analyze } from "./analyze.mjs";
import { attributePrompts } from "./attribute-prompts.mjs";
import { readEventFiles, teamDevices } from "./private-folder.mjs";
import { daysBetween, itemToEvent, pullEvents, queryArgs } from "./pull-events.mjs";
import { renderDiagnostics, renderHistory, renderNumbers } from "./report-markdown.mjs";
import { carryFrom, diffFields } from "./snapshot.mjs";

let n = 0;
const t = (minute) => new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString();
/** A made-up event in sent form. */
function ev(type, minute, { device = "device-a1", session, showcase, data, appVersion = "1.3.0" }) {
  const e = {
    id: `event-${String(++n).padStart(6, "0")}`,
    at: t(minute),
    type,
    kind: kindOf(type),
    appVersion,
    device,
    ...(session && { session }),
    ...(showcase && { showcaseKey: showcase }),
    data,
  };
  const problem = eventProblem(e);
  if (problem) throw new Error(`test event ${type}: ${problem}`);
  return e;
}
const prompt = (minute, session, text = "make it shorter", o = {}) =>
  ev("prompt", minute, { ...o, session, data: { text, redactions: 0 } });
const call = (minute, session, showcases, o = {}) =>
  ev("tool_call", minute, {
    ...o,
    session,
    data: { tool: "edit_showcase", showcases, fields: ["captions"] },
  });

describe("attributePrompts", () => {
  it("gives held prompts to the first call's showcase, then direct, context and several showcases", () => {
    const s = "session-0001";
    const events = [
      prompt(0, s, "make a video of this change"), // held
      prompt(1, s, "use the explainer"), // held, then its own call names none
      ev("tool_call", 2, {
        session: s,
        data: { tool: "list_templates", showcases: [], fields: [] },
      }),
      prompt(3, s, "go"),
      call(4, s, ["showcase-x1"]),
      prompt(5, s, "unrelated question"), // context for x1
      prompt(6, s, "export all three"),
      call(7, s, ["showcase-x1", "showcase-y2"]),
      call(8, s, ["showcase-z3"]),
    ];
    const { attributed, unattributed } = attributePrompts(events);
    const about = (text) =>
      attributed
        .filter((a) => a.prompt.data.text === text)
        .map((a) => `${a.showcaseKey}:${a.how}`)
        .sort();
    expect(about("make a video of this change")).toEqual(["showcase-x1:direct"]);
    expect(about("use the explainer")).toEqual(["showcase-x1:direct"]);
    expect(about("go")).toEqual(["showcase-x1:direct"]);
    expect(about("unrelated question")).toEqual(["showcase-x1:context"]);
    expect(about("export all three")).toEqual([
      "showcase-x1:direct",
      "showcase-y2:direct",
      "showcase-z3:direct",
    ]);
    expect(unattributed).toEqual([]);
  });

  it("keeps sessions apart, and leaves a session that never named a showcase unattributed", () => {
    const events = [
      prompt(0, "session-0001"),
      call(1, "session-0001", ["showcase-x1"]),
      prompt(2, "session-0002", "something else"),
      prompt(3, "session-0001", "and again"),
    ];
    const { attributed, unattributed } = attributePrompts(events);
    expect(unattributed.map((p) => p.data.text)).toEqual(["something else"]);
    expect(attributed.find((a) => a.prompt.data.text === "and again").how).toBe("context");
  });
});

/** One showcase's life: made from tpl v1 with scenes hook, problem, demo,
 *  end; then its edits, a snapshot, more prompts. */
function showcaseLife({ key, device, session, drop = [], over = false, rewrite = 0, byHand = 0 }) {
  const out = [];
  out.push(prompt(0, session, "make a video", { device }));
  out.push(
    ev("showcase_created", 1, {
      device,
      showcase: key,
      data: { template: "tpl", templateVersion: "1", scenes: ["hook", "problem", "demo", "end"] },
    }),
  );
  out.push(call(1, session, [key], { device }));
  const scenes = ["hook", "problem", "demo", "end"]
    .filter((f) => !drop.includes(f))
    .map((from) => ({ from, theme: "statement", captions: 1, words: 9, ms: 4000 }));
  scenes.push({ from: "added:abc123", theme: "console", captions: 1, words: 5, ms: 3000 });
  out.push(
    ev("snapshot", 10, {
      device,
      showcase: key,
      data: {
        reason: "video-draft",
        snapshot: {
          reason: "video-draft",
          startedFrom: { template: "tpl", version: "1" },
          template: "tpl",
          templateVersion: "1",
          goal: "explain",
          view: "tiktok",
          scenes,
          dropped: drop,
          length: { ms: over ? 60000 : 20000, targetMs: 30000, templateTargetMs: 30000 },
          checksLeft: ["captions-long"],
        },
      },
    }),
  );
  for (let i = 0; i < rewrite; i++) {
    out.push(prompt(11 + i, session, "shorter hook", { device }));
    out.push(call(11 + i, session, [key], { device }));
    out.push(
      ev("edit", 11 + i, {
        device,
        showcase: key,
        data: { scene: "hook", field: "captions", source: "mcp" },
      }),
    );
  }
  for (let i = 0; i < byHand; i++) {
    out.push(
      ev("edit", 20 + i, {
        device,
        showcase: key,
        data: { scene: "demo", field: "title", source: "ui" },
      }),
    );
  }
  return out;
}

describe("analyze", () => {
  const events = [
    ...showcaseLife({
      key: "showcase-a1",
      device: "device-a1",
      session: "session-a1",
      drop: ["problem"],
      over: true,
      rewrite: 3,
    }),
    ...showcaseLife({
      key: "showcase-b2",
      device: "device-b2",
      session: "session-b2",
      drop: ["problem"],
      rewrite: 2,
      byHand: 2,
    }),
    ...showcaseLife({ key: "showcase-c3", device: "device-c3", session: "session-c3" }),
    ...showcaseLife({
      key: "showcase-t4",
      device: "device-team",
      session: "session-t4",
      drop: ["hook"],
    }),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const result = analyze(events, { teamDevices: new Set(["device-team"]) });
  const tpl = result.numbers["tpl@1"];

  it("leaves the team's devices out of everything", () => {
    expect(result.left.teamEvents).toBeGreaterThan(0);
    expect(result.histories.has("showcase-t4")).toBe(false);
    expect(tpl.showcases).toBe(3);
    expect(tpl.devices).toBe(3);
    expect(tpl.dropped.hook).toBeUndefined();
  });

  it("counts dropped, added, rewritten and hand-edited scenes by `from`", () => {
    expect(tpl.scenes).toEqual(["hook", "problem", "demo", "end"]);
    expect(tpl.dropped).toEqual({ problem: 2 });
    expect(tpl.added).toEqual({ "console at 4": 2, "console at 5": 1 });
    expect(tpl.rewritten).toEqual({ hook: 1 }); // 3 edits after the first draft; 2 isn't enough
    expect(tpl.handEdits).toEqual({ demo: 2 });
    expect(tpl.handEditShowcases).toEqual({ demo: 1 });
  });

  it("counts direct prompts after the first draft, length and checks left", () => {
    expect(tpl.promptsAfterDraft).toEqual({ total: 5, median: 2 });
    expect(tpl.overLength).toEqual({ over: 1, measured: 3, medianOverPercent: 100 });
    expect(tpl.checksLeft).toEqual({ "captions-long": 3 });
    expect(tpl.goals).toEqual({ explain: 3 });
  });

  it("writes a history per showcase with the prompts in time order", () => {
    const h = result.histories.get("showcase-a1");
    expect(h.prompts.map((p) => p.how)).toEqual(["direct", "direct", "direct", "direct"]);
    const text = renderHistory(h);
    expect(text).toContain("**prompt, direct**: make a video");
    expect(text.indexOf("make a video")).toBeLessThan(text.indexOf("snapshot (video-draft)"));
    const numbers = renderNumbers({
      result,
      templates: { "tpl@1": null },
      files: ["x"],
      problems: {},
      teamCount: 1,
    });
    expect(numbers).toContain("| `tpl@1` *thin* | 3 | 3 |");
    expect(numbers).toContain("| `problem` |  | 67% |");
  });

  it("starts a blank showcase from the template it took before its first draft", () => {
    const evs = [
      ev("showcase_created", 0, {
        showcase: "showcase-o1",
        data: { template: "other", scenes: ["added"] },
      }),
      ev("template_switched", 1, {
        showcase: "showcase-o1",
        data: { fromTemplate: "other", toTemplate: "tpl", toVersion: "2" },
      }),
      ev("snapshot", 5, {
        showcase: "showcase-o1",
        data: { reason: "video", snapshot: { scenes: [{ from: "hook" }], dropped: ["end"] } },
      }),
      ev("template_switched", 9, {
        showcase: "showcase-o1",
        data: { fromTemplate: "tpl", fromVersion: "2", toTemplate: "other2" },
      }),
    ];
    const r = analyze(evs);
    expect(Object.keys(r.numbers)).toEqual(["tpl@2"]);
    expect(r.numbers["tpl@2"].scenes).toEqual(["hook", "end"]);
    expect(r.numbers["tpl@2"].dropped).toEqual({ end: 1 });
    expect(r.numbers["tpl@2"].switches).toEqual({ "other → tpl": 1, "tpl → other2": 1 });
  });

  it("sums diagnostics per app version", () => {
    const d = analyze(
      [
        ev("export_finished", 0, { data: { exportKind: "video", ms: 1000 } }),
        ev("export_failed", 1, {
          data: { exportKind: "video", step: "render", code: "ETIMEOUT", message: "timed out" },
        }),
        ev("error", 2, {
          appVersion: "1.2.0",
          data: { where: "page", code: "E1", message: "oops" },
        }),
        ev("feature_used", 3, { data: { feature: "cover" } }),
        ev("feature_used", 4, { device: "device-b2", data: { feature: "cover" } }),
      ],
      { knownFeatures: ["cover", "share"] },
    ).diagnostics;
    expect(d.perVersion["1.3.0"].exportFailShare).toBe(0.5);
    expect(d.perVersion["1.2.0"].errors).toEqual({ "page / E1": 1 });
    expect(d.features).toEqual({ cover: 2 });
    expect(d.unused).toEqual(["share"]);
    const text = renderDiagnostics(d);
    expect(text).toContain("| 1.3.0 | 2 | 0 | 1 | 1 | 50% |");
    expect(text).toContain("timed out");
  });
});

describe("the private folder", () => {
  it("skips events that don't fit the contract, and repeats", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "telemetry-"));
    const good = prompt(0, "session-0001");
    const file = path.join(dir, "events.jsonl");
    writeFileSync(
      file,
      [
        JSON.stringify(good),
        JSON.stringify(good),
        "{not json",
        JSON.stringify({ ...good, id: "x" }),
      ].join("\n"),
    );
    const { events, problems } = readEventFiles([file, path.join(dir, "missing.jsonl")]);
    expect(events).toHaveLength(1);
    expect(problems).toEqual({ "not JSON": 1, "id must be 8-64 letters, digits, - or _": 1 });
  });

  it("reads team devices, with comments", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "telemetry-"));
    writeFileSync(path.join(dir, "team-devices.txt"), "# ours\ndevice-a1  # laptop\n\ndevice-b2\n");
    expect([...teamDevices(dir)]).toEqual(["device-a1", "device-b2"]);
  });
});

describe("pull", () => {
  const config = { table: "Events" };

  it("lists the days between two dates", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("reads an item either way the table may hold an event", () => {
    const e = prompt(0, "session-0001");
    expect(itemToEvent({ pk: { S: "d" }, event: { S: JSON.stringify(e) } })).toEqual(e);
    const flat = {
      pk: { S: e.device },
      sk: { S: `${e.at}#${e.id}` },
      dayKey: { S: "templates#2026-12-01" },
      expiresAt: { N: "1" },
      receivedAt: { N: "1796000000000" },
      id: { S: e.id },
      at: { S: e.at },
      type: { S: e.type },
      kind: { S: e.kind },
      appVersion: { S: e.appVersion },
      device: { S: e.device },
      session: { S: e.session },
      data: { M: { text: { S: e.data.text }, redactions: { N: "0" } } },
    };
    expect(itemToEvent(flat)).toEqual(e);
  });

  it("goes back as far as each kind is kept the first time, then from where it stopped", async () => {
    const calls = [];
    const stored = prompt(0, "session-0001");
    const runAws = async (args) => {
      const pk = JSON.parse(args[args.indexOf("--expression-attribute-values") + 1])[":p"].S;
      calls.push({ pk, after: args.includes("#s > :s") || args.join(" ").includes("#s > :s") });
      return {
        Items: pk === "templates#2026-12-01" ? [{ event: { S: JSON.stringify(stored) } }] : [],
      };
    };
    const now = new Date("2026-12-03T12:00:00Z");
    const first = await pullEvents({ config, runAws, now });
    expect(first.events).toEqual([stored]);
    expect(first.state.templates).toBe(`${stored.at}#${stored.id}`);
    expect(calls.filter((c) => c.pk.startsWith("templates#"))).toHaveLength(396);
    expect(calls.filter((c) => c.pk.startsWith("diagnostics#"))).toHaveLength(91);

    calls.length = 0;
    const second = await pullEvents({
      config,
      state: first.state,
      runAws: async (a) => {
        calls.push(a);
        return { Items: [] };
      },
      now,
    });
    const templateCalls = calls.filter((a) => a.join(" ").includes("templates#"));
    expect(templateCalls).toHaveLength(3); // 12-01 to 12-03
    expect(templateCalls[0].join(" ")).toContain("#s > :s");
    expect(templateCalls[1].join(" ")).not.toContain("#s > :s");
  });

  it("never names a profile, and needs a table", async () => {
    expect(
      queryArgs({
        config: { ...config, index: "byDay", dayKey: "dayKey" },
        kind: "templates",
        day: "2026-12-01",
      }),
    ).not.toContain("--profile");
    await expect(pullEvents({ config: {}, runAws: async () => ({}) })).rejects.toThrow(/table/);
  });
});

describe("collect-retro's scene tracking", () => {
  it("keeps a scene's `from` through a rename in place, and marks new scenes added", () => {
    const v1 = { scenes: [{ id: "hook" }, { id: "problem" }, { id: "end" }] };
    const v2 = { scenes: [{ id: "hook" }, { id: "my-problem" }, { id: "extra" }, { id: "end" }] };
    const start = carryFrom(null, v1, new Map(), ["hook", "problem", "end"]);
    const next = carryFrom(v1, v2, start, ["hook", "problem", "end"]);
    expect(Object.fromEntries(next)).toEqual({
      hook: "hook",
      "my-problem": "problem",
      extra: "added",
      end: "end",
    });
    expect(diffFields(v1, v2)).toEqual({
      "scene:my-problem": ["added"],
      "scene:extra": ["added"],
      "scene:problem": ["removed"],
    });
  });
});
