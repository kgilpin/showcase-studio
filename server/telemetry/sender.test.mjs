import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_BATCH, eventProblem } from "../../src/content/telemetry-rules.mjs";
import { OUTBOX_FILE, emit, makeEvent } from "./outbox.mjs";
import { SENT_LOG } from "./page-actions.mjs";
import {
  EMPTIED_FILE,
  createSender,
  lastEmptied,
  showcaseKeyFor,
  telemetryUrlFrom,
  toSentForm,
} from "./sender.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const DEVICE = "device_0123456789abcdef";
const all = { templates: true, diagnostics: true };

let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "sender-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const snapshot = (showcase = "my-launch", at = NOW) =>
  makeEvent("snapshot", {
    appVersion: "1.3.0",
    showcase,
    now: new Date(at),
    data: { reason: "video", snapshot: { scenes: [] } },
  });
const toolCall = () =>
  makeEvent("tool_call", {
    appVersion: "1.3.0",
    session: "sess_12345678",
    now: new Date(NOW),
    data: { tool: "edit_showcase", showcases: ["my-launch", "other"], fields: ["captions"] },
  });
const started = (at = NOW) =>
  makeEvent("studio_started", {
    appVersion: "1.3.0",
    now: new Date(at),
    data: { os: "darwin", arch: "arm64", mode: "desktop" },
  });

const put = (...events) => {
  for (const event of events) expect(emit(event, { dir, policy: all })).toBeNull();
};

/** The telemetry service, faked. mode: "ok" takes every event, "down"
 *  throws as offline, "500" and "400" answer with that status. */
function fakeService() {
  const service = {
    mode: "ok",
    batches: [],
    async fetch(url, { body }) {
      if (service.mode === "down") throw new Error("getaddrinfo ENOTFOUND");
      const { events } = JSON.parse(body);
      service.batches.push({ url, events });
      if (service.mode === "500") return { status: 500, json: async () => ({}) };
      if (service.mode === "400") return { status: 400, json: async () => ({}) };
      const ids = events.filter((event) => !eventProblem(event)).map((event) => event.id);
      return { status: 200, json: async () => ({ ok: true, ids }) };
    },
  };
  return service;
}

const senderWith = (service, options = {}) =>
  createSender({
    dir,
    device: () => DEVICE,
    url: () => "https://telemetry.example/",
    policy: () => all,
    fetchImpl: service.fetch,
    now: () => NOW,
    pid: 42,
    ...options,
  });

const sentLog = () =>
  readFileSync(path.join(dir, SENT_LOG), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
const waitingFiles = () =>
  readdirSync(dir).filter((name) => name.endsWith(".jsonl") && name !== SENT_LOG);

describe("toSentForm", () => {
  it("adds the kind and device, and swaps the showcase id for its key", () => {
    const event = snapshot();
    const sent = toSentForm(event, DEVICE);
    expect(sent).toMatchObject({ kind: "templates", device: DEVICE, id: event.id });
    expect(sent.showcaseKey).toBe(showcaseKeyFor(DEVICE, "my-launch"));
    expect(sent).not.toHaveProperty("showcase");
    expect(JSON.stringify(sent)).not.toContain("my-launch");
    expect(eventProblem(sent)).toBeNull();
  });

  it("turns a tool call's showcases into keys", () => {
    const sent = toSentForm(toolCall(), DEVICE);
    expect(sent.data.showcases).toEqual([
      showcaseKeyFor(DEVICE, "my-launch"),
      showcaseKeyFor(DEVICE, "other"),
    ]);
    expect(eventProblem(sent)).toBeNull();
  });

  it("makes a key that differs per device and per showcase", () => {
    const key = showcaseKeyFor(DEVICE, "a");
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(showcaseKeyFor("other_device_123", "a")).not.toBe(key);
    expect(showcaseKeyFor(DEVICE, "b")).not.toBe(key);
  });
});

describe("createSender", () => {
  it("sends the outbox, records what the service took, and empties it", async () => {
    put(snapshot(), started());
    const service = fakeService();
    const result = await senderWith(service).flush();
    expect(result).toEqual({ sent: true, empty: true });
    expect(service.batches).toHaveLength(1);
    expect(service.batches[0].url).toBe("https://telemetry.example/telemetry");
    expect(service.batches[0].events.map((event) => event.type)).toEqual([
      "snapshot",
      "studio_started",
    ]);
    expect(sentLog().map((event) => event.type)).toEqual(["snapshot", "studio_started"]);
    expect(sentLog()[0].showcaseKey).toBe(showcaseKeyFor(DEVICE, "my-launch"));
    expect(waitingFiles()).toEqual([]);
    expect(JSON.parse(readFileSync(path.join(dir, EMPTIED_FILE), "utf8")).at).toBe(
      new Date(NOW).toISOString(),
    );
  });

  it("sends in batches of MAX_BATCH", async () => {
    put(...Array.from({ length: MAX_BATCH + 5 }, () => started()));
    const service = fakeService();
    await senderWith(service).flush();
    expect(service.batches.map((batch) => batch.events.length)).toEqual([MAX_BATCH, 5]);
    expect(sentLog()).toHaveLength(MAX_BATCH + 5);
  });

  it("keeps everything for the next round when the service can't be reached", async () => {
    put(snapshot(), started());
    const service = fakeService();
    service.mode = "down";
    const sender = senderWith(service);
    expect(await sender.flush()).toEqual({ sent: true, empty: false });
    expect(waitingFiles()).toEqual(["sending-42-" + NOW + ".jsonl"]);
    expect(existsSync(path.join(dir, SENT_LOG))).toBe(false);

    // New events meanwhile start a fresh outbox; the next round sends both.
    put(started());
    service.mode = "ok";
    expect(await sender.flush()).toEqual({ sent: true, empty: true });
    expect(sentLog()).toHaveLength(3);
    expect(waitingFiles()).toEqual([]);
  });

  it("keeps a batch the service failed on, and drops one it refused", async () => {
    put(started());
    const service = fakeService();
    service.mode = "500";
    const sender = senderWith(service);
    expect((await sender.flush()).empty).toBe(false);
    service.mode = "400";
    expect((await sender.flush()).empty).toBe(true);
    expect(waitingFiles()).toEqual([]);
    expect(existsSync(path.join(dir, SENT_LOG))).toBe(false);
  });

  it("picks up a file a crashed studio claimed", async () => {
    const leftover = path.join(dir, "sending-7-1000.jsonl");
    writeFileSync(leftover, `${JSON.stringify(started())}\n`);
    await senderWith(fakeService()).flush();
    expect(existsSync(leftover)).toBe(false);
    expect(sentLog()).toHaveLength(1);
  });

  it("drops template events once the plan no longer sends them", async () => {
    put(snapshot(), started());
    const service = fakeService();
    await senderWith(service, {
      policy: () => ({ templates: false, diagnostics: true }),
    }).flush();
    expect(service.batches[0].events.map((event) => event.type)).toEqual(["studio_started"]);
    expect(waitingFiles()).toEqual([]);
  });

  it("sends nothing, and keeps the outbox, with no service URL", async () => {
    put(started());
    const service = fakeService();
    const sender = senderWith(service, { url: () => null });
    expect(await sender.flush()).toMatchObject({ sent: false });
    expect(service.batches).toEqual([]);
    expect(waitingFiles()).toEqual([OUTBOX_FILE]);
    expect(sender.configured()).toBe(false);
  });

  it("prunes sent.jsonl past seven days", async () => {
    const old = toSentForm(started(NOW - 8 * DAY), DEVICE);
    const recent = toSentForm(started(NOW - DAY), DEVICE);
    writeFileSync(path.join(dir, SENT_LOG), `${JSON.stringify(old)}\n${JSON.stringify(recent)}\n`);
    await senderWith(fakeService()).flush();
    expect(sentLog().map((event) => event.id)).toEqual([recent.id]);
  });

  it("runs one round at a time", async () => {
    put(started());
    const service = fakeService();
    const sender = senderWith(service);
    const [a, b] = [sender.flush(), sender.flush()];
    expect(a).toBe(b);
    await a;
    expect(service.batches).toHaveLength(1);
  });

  it("sends once more when stopped", async () => {
    const service = fakeService();
    const sender = senderWith(service);
    sender.start(60_000);
    await sender.stop();
    put(started());
    await sender.stop();
    expect(sentLog()).toHaveLength(1);
  });
});

describe("lastEmptied", () => {
  it("starts the count now on a computer that has never sent", () => {
    expect(lastEmptied(dir, () => NOW)).toBe(NOW);
    expect(lastEmptied(dir, () => NOW + DAY)).toBe(NOW);
  });
});

describe("telemetryUrlFrom", () => {
  it("prefers the argument, then the environment, then settings", () => {
    const settings = { load: () => ({ telemetryUrl: "https://s.example/" }) };
    expect(telemetryUrlFrom({ serviceUrl: "https://a.example/", env: {}, settings })).toBe(
      "https://a.example",
    );
    expect(telemetryUrlFrom({ env: { TELEMETRY_URL: "https://e.example" }, settings })).toBe(
      "https://e.example",
    );
    expect(telemetryUrlFrom({ env: {}, settings })).toBe("https://s.example");
  });
});
