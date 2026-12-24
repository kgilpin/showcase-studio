import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OUTBOX_FILE, readEvents } from "./outbox.mjs";
import { createStudioTelemetry, stepName, telemetryOff } from "./studio-telemetry.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const HOUR = 60 * 60 * 1000;

let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "studio-telemetry-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const freePlan = { load: () => ({}) };

function telemetryWith({ settings = freePlan, env = {}, clock = { now: NOW } } = {}) {
  const posted = [];
  const telemetry = createStudioTelemetry({
    settings,
    appVersion: "1.3.0",
    mode: "desktop",
    device: () => "device_0123456789abcdef",
    dir,
    env,
    fetchImpl: async (url, { body }) => {
      posted.push(JSON.parse(body));
      return { status: 200, json: async () => ({ ids: [] }) };
    },
    now: () => clock.now,
  });
  return { telemetry, posted, clock };
}

const outbox = () => readEvents(path.join(dir, OUTBOX_FILE));

describe("diagnostic events", () => {
  it("writes studio_started with the mode, OS and architecture", async () => {
    const { telemetry, posted } = telemetryWith();
    telemetry.start();
    await telemetry.close();
    // close() sends what's waiting, here to the fake service.
    const [event] = posted.flatMap((batch) => batch.events);
    expect(event.type).toBe("studio_started");
    expect(event.data).toMatchObject({ mode: "desktop", os: os.platform(), arch: os.arch() });
  });

  it("writes export_finished with how long the export took", () => {
    const { telemetry, clock } = telemetryWith();
    telemetry.exportChanged({ jobId: "export-1", kind: "video", status: "running" });
    clock.now += 90_000;
    telemetry.exportChanged({ jobId: "export-1", kind: "video", status: "running" });
    telemetry.exportChanged({ jobId: "export-1", kind: "video", status: "done", out: "/x.mp4" });
    expect(outbox().map((event) => [event.type, event.data])).toEqual([
      ["export_finished", { exportKind: "video", ms: 90_000 }],
    ]);
  });

  it("writes export_failed with a step, a code and a cleaned message", () => {
    const { telemetry } = telemetryWith();
    telemetry.exportChanged({
      jobId: "export-2",
      kind: "video",
      status: "failed",
      progress: "rendering my-secret-launch frame 12",
      code: "sharing-required",
      error: "Couldn't write /Users/pat/Showcases/my-launch/out.mp4",
    });
    telemetry.exportChanged({ jobId: "export-3", kind: "video-43", status: "canceled" });
    const [failed, cancelled] = outbox();
    expect(failed.data).toMatchObject({
      exportKind: "video",
      step: "rendering",
      code: "sharing-required",
    });
    expect(failed.data.message).toContain("out.mp4");
    expect(failed.data.message).not.toContain("pat");
    expect(JSON.stringify(failed)).not.toContain("my-secret-launch");
    expect(cancelled.data).toMatchObject({ code: "canceled", cancelled: 1, step: "unknown" });
  });

  it("writes build_failed with the voice provider", () => {
    const { telemetry } = telemetryWith();
    telemetry.buildChanged({ kind: "voiceover", status: "running" });
    telemetry.buildChanged({
      kind: "voiceover",
      status: "failed",
      progress: "voicing caption 3/9…",
      error: "ElevenLabs refused the key",
    });
    expect(outbox().map((event) => event.data)).toEqual([
      {
        step: "voicing",
        provider: "elevenlabs",
        code: "voiceover",
        message: "ElevenLabs refused the key",
      },
    ]);
  });

  it("writes an error with where it happened and its code", () => {
    const { telemetry } = telemetryWith();
    telemetry.error("studio-server", Object.assign(new Error("boom"), { code: "ENOENT" }));
    telemetry.error("page", { message: "Cannot read x" });
    expect(outbox().map((event) => event.data)).toEqual([
      { where: "studio-server", code: "ENOENT", message: "boom" },
      { where: "page", code: "error", message: "Cannot read x" },
    ]);
  });

  it("writes feature_used once per name per day", () => {
    const { telemetry, clock } = telemetryWith();
    telemetry.featureUsed("page:scene-edit");
    telemetry.featureUsed("page:scene-edit");
    telemetry.featureUsed("tool:export");
    clock.now += 24 * HOUR;
    telemetry.featureUsed("page:scene-edit");
    expect(outbox().map((event) => event.data.feature)).toEqual([
      "page:scene-edit",
      "tool:export",
      "page:scene-edit",
    ]);
  });

  it("writes no diagnostics for a subscriber who turned them off", () => {
    const settings = {
      load: () => ({
        license: { key: "k", lastCheck: { valid: true } },
        telemetry: { diagnostics: false },
      }),
    };
    const { telemetry } = telemetryWith({ settings });
    telemetry.start();
    telemetry.featureUsed("page:scene-edit");
    telemetry.error("page", { message: "x" });
    expect(outbox()).toEqual([]);
  });

  it("writes nothing when the environment turns telemetry off", () => {
    expect(telemetryOff({ SHOWCASE_STUDIO_TELEMETRY: "off" })).toBe(true);
    const { telemetry } = telemetryWith({ env: { SHOWCASE_STUDIO_TELEMETRY: "off" } });
    telemetry.start();
    telemetry.featureUsed("page:scene-edit");
    telemetry.exportChanged({ jobId: "e", kind: "video", status: "done" });
    expect(outbox()).toEqual([]);
  });

  it("sends to the service in settings, every round and on close", async () => {
    const settings = { load: () => ({ telemetryUrl: "https://telemetry.example" }) };
    const { telemetry, posted } = telemetryWith({ settings });
    telemetry.start();
    await telemetry.close();
    expect(posted.flatMap((body) => body.events.map((event) => event.type))).toEqual([
      "studio_started",
    ]);
  });
});

describe("stepName", () => {
  it("keeps only a label's first word", () => {
    expect(stepName("waiting for the build of my-launch")).toBe("waiting");
    expect(stepName("3/9 done")).toBe("unknown");
    expect(stepName(undefined)).toBe("unknown");
  });
});
