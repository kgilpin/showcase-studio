import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emit, makeEvent } from "./outbox.mjs";
import { SENT_LOG, telemetryActions } from "./page-actions.mjs";

let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "telemetry-actions-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fakeSettings(initial) {
  let saved = initial;
  return {
    load: () => saved,
    save: (patch) => {
      saved = { ...saved, ...(typeof patch === "function" ? patch(saved) : patch) };
    },
  };
}

const subscriber = { license: { key: "k", lastCheck: { valid: true } } };

describe("telemetry page actions", () => {
  it("reports a free computer's sharing as locked on", () => {
    const actions = telemetryActions({
      settings: fakeSettings({}),
      dir,
      env: {},
      device: () => "computer-id",
    });
    expect(actions["telemetry-settings"]()).toEqual({
      ok: true,
      policy: { templates: true, diagnostics: true },
      subscriber: false,
      diagnostics: true,
      device: "computer-id",
    });
    expect(actions["telemetry-diagnostics"]({ on: false }).ok).toBe(false);
  });

  it("lets a subscriber turn diagnostics off", () => {
    const settings = fakeSettings(subscriber);
    const actions = telemetryActions({ settings, dir, env: {} });
    expect(actions["telemetry-diagnostics"]({ on: false })).toEqual({
      ok: true,
      diagnostics: false,
    });
    expect(actions["telemetry-settings"]().policy).toEqual({
      templates: false,
      diagnostics: false,
    });
  });

  it("lists what's waiting and what was sent in the last week", () => {
    const now = Date.parse("2026-12-23T12:00:00Z");
    const all = { templates: true, diagnostics: true };
    emit(
      makeEvent("feature_used", {
        appVersion: "1.3.0",
        data: { feature: "export-menu" },
        now: new Date(now - 1000),
      }),
      { dir, policy: all },
    );
    const old = { id: "old_12345678", at: "2026-12-01T00:00:00.000Z", type: "error", data: {} };
    const recent = { id: "new_12345678", at: "2026-12-22T00:00:00.000Z", type: "error", data: {} };
    writeFileSync(path.join(dir, SENT_LOG), `${JSON.stringify(old)}\n${JSON.stringify(recent)}\n`);

    const actions = telemetryActions({ settings: fakeSettings({}), dir, env: {}, now: () => now });
    const result = actions["telemetry-sent"]();
    expect(result.waiting.map((e) => e.type)).toEqual(["feature_used"]);
    expect(result.sent.map((e) => e.id)).toEqual(["new_12345678"]);
  });
});
