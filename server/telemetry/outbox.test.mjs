import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OUTBOX_FILE, emit, makeEvent, readEvents, telemetryPolicy } from "./outbox.mjs";

let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "outbox-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const all = { templates: true, diagnostics: true };
const prompt = () =>
  makeEvent("prompt", {
    appVersion: "1.3.0",
    session: "sess_12345678",
    data: { text: "Shorten the hook", redactions: 0 },
  });

describe("telemetryPolicy", () => {
  const subscriber = { license: { key: "k", lastCheck: { valid: true } } };

  it("sends both kinds for a free computer, including a new one", () => {
    expect(telemetryPolicy({}, {})).toEqual(all);
    expect(telemetryPolicy({ license: { key: "k", lastCheck: { valid: false } } }, {})).toEqual(
      all,
    );
  });

  it("sends only diagnostics for a subscriber, unless turned off", () => {
    expect(telemetryPolicy(subscriber, {})).toEqual({ templates: false, diagnostics: true });
    expect(telemetryPolicy({ ...subscriber, telemetry: { diagnostics: false } }, {})).toEqual({
      templates: false,
      diagnostics: false,
    });
  });

  it("sends nothing in CI", () => {
    expect(telemetryPolicy({}, { CI: "true" })).toEqual({ templates: false, diagnostics: false });
  });
});

describe("emit", () => {
  it("appends good events, one per line", () => {
    expect(emit(prompt(), { dir, policy: all })).toBeNull();
    expect(emit(prompt(), { dir, policy: all })).toBeNull();
    const events = readEvents(path.join(dir, OUTBOX_FILE));
    expect(events).toHaveLength(2);
    expect(events[0].data.text).toBe("Shorten the hook");
  });

  it("drops what the policy doesn't allow", () => {
    const policy = { templates: false, diagnostics: true };
    expect(emit(prompt(), { dir, policy })).toBe("not allowed");
    expect(readEvents(path.join(dir, OUTBOX_FILE))).toEqual([]);
  });

  it("refuses a bad event and says why", () => {
    const bad = makeEvent("edit", { appVersion: "1.3.0", data: { scene: "hook" } });
    expect(emit(bad, { dir, policy: all })).toMatch(/showcase is missing/);
  });

  it("skips a half-written line when reading", () => {
    emit(prompt(), { dir, policy: all });
    const file = path.join(dir, OUTBOX_FILE);
    writeFileSync(file, `${readFileSync(file, "utf8")}{"id":"half`);
    expect(readEvents(file)).toHaveLength(1);
  });
});
