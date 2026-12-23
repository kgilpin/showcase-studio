import { describe, expect, it } from "vitest";
import { KEEP_DAYS, MAX_BATCH } from "../../src/content/telemetry-rules.mjs";
import { GRACE_MS, licenseStatus } from "../lambda-license/license-core.mjs";
import { eventItem, leftovers, licenseIsActive, receive } from "./telemetry-core.mjs";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const DEVICE = "device-0123456789abcdef";
const KEY = "SS-AAAA-BBBB-CCCC-DDDD";

let n = 0;
const nextId = () => `event-${String(++n).padStart(8, "0")}`;

/** Events in their sent form, as the studio's sender makes them. */
const base = (type, kind, extra) => ({
  id: nextId(),
  at: "2026-12-20T11:59:00.000Z",
  type,
  kind,
  device: DEVICE,
  appVersion: "1.4.0",
  ...extra,
});
const prompt = (text, extra = {}) =>
  base("prompt", "templates", {
    session: "session-12345678",
    data: { text, redactions: 0 },
    ...extra,
  });
const snapshot = (snap = { scenes: [] }) =>
  base("snapshot", "templates", {
    showcaseKey: "a".repeat(64),
    data: { reason: "video", snapshot: snap },
  });
const started = (extra = {}) =>
  base("studio_started", "diagnostics", {
    data: { os: "darwin", arch: "arm64", mode: "desktop" },
    ...extra,
  });

/** The tables, in memory, with the same rules as telemetry-store.mjs. */
function memoryStore({ licenses = {}, uses = {} } = {}) {
  const items = new Map();
  return {
    items,
    async putEvent(item) {
      const key = `${item.pk}|${item.sk}`;
      if (items.has(key)) return "duplicate";
      items.set(key, item);
      return "stored";
    },
    licensesForDevice: async (device) => uses[device] ?? [],
    getLicense: async (key) => licenses[key] ?? null,
  };
}

const run = (payload, store = memoryStore(), log = () => {}) =>
  receive(payload, { store, now: NOW, log });

describe("POST /telemetry", () => {
  it("stores good events and returns their ids", async () => {
    const store = memoryStore();
    const events = [prompt("make the hook shorter"), snapshot(), started()];
    const [status, body] = await run({ events }, store);
    expect(status).toBe(200);
    expect(body).toEqual({ stored: events.map((e) => e.id), rejected: [] });
    expect(store.items.size).toBe(3);
  });

  it("refuses a batch that isn't one, or is too big", async () => {
    expect((await run({}))[0]).toBe(400);
    expect((await run({ events: "nope" }))[0]).toBe(400);
    const events = Array.from({ length: MAX_BATCH + 1 }, () => started());
    const store = memoryStore();
    expect((await run({ events }, store))[0]).toBe(400);
    expect(store.items.size).toBe(0);
    expect((await run({ events: events.slice(1) }))[1].stored).toHaveLength(MAX_BATCH);
  });

  it("rejects each bad event and keeps the rest", async () => {
    const good = started();
    const unknown = { ...started(), type: "keystroke" };
    const wrongKind = { ...started(), kind: "templates" };
    const noDevice = { ...started(), device: undefined };
    const extra = { ...started(), email: "x" };
    const big = prompt("x".repeat(2000));
    const [, body] = await run({ events: [unknown, wrongKind, good, noDevice, extra, big, null] });
    expect(body.stored).toEqual([good.id]);
    expect(body.rejected.map((r) => r.id)).toEqual([
      unknown.id,
      wrongKind.id,
      noDevice.id,
      extra.id,
      big.id,
      null,
    ]);
    expect(body.rejected[0].reason).toMatch(/unknown type/);
  });

  it("takes an id it already has without storing it twice", async () => {
    const store = memoryStore();
    const event = started();
    await run({ events: [event] }, store);
    const [, body] = await run({ events: [event] }, store);
    expect(body.stored).toEqual([event.id]);
    expect(store.items.size).toBe(1);
  });
});

describe("the cleaning checks", () => {
  it("drops text that still holds a secret or a personal detail, and logs only the kind", async () => {
    const lines = [];
    const log = (line) => lines.push(JSON.parse(line));
    const email = prompt("send it to someone@example.com");
    const key = prompt("the key is AKIAABCDEFGHIJKLMNOP");
    const home = snapshot({ goal: "see /Users/someone/Movies" });
    const error = started();
    const errorEvent = base("error", "diagnostics", {
      data: { where: "page", code: "E1", message: "call (617) 555-0100" },
    });
    const store = memoryStore();
    const [, body] = await run({ events: [email, key, home, error, errorEvent] }, store, log);
    expect(body.stored).toEqual([error.id]);
    expect(body.rejected.map((r) => r.reason)).toEqual([
      "still holds email after cleaning",
      "still holds aws-key after cleaning",
      "still holds personal after cleaning",
      "still holds phone after cleaning",
    ]);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toEqual({
      telemetry: "dropped",
      id: email.id,
      type: "prompt",
      appVersion: "1.4.0",
      found: ["email"],
    });
    expect(JSON.stringify(lines)).not.toMatch(/example\.com|AKIA|someone|555/);
  });

  it("takes text the client already cleaned, and ordinary text", () => {
    for (const text of [
      "send it to [REDACTED:email], the key is [REDACTED:aws-key]",
      "see ~/Movies and https://example.com/page?[REDACTED:query]",
      "[REDACTED:account-link youtube.com] is my channel",
      "make it 30 seconds, then export all three on 2026-12-02 at 8.55.05",
      "fix commit 3bdb8a2e9c1f4b6a7d8e0f1a2b3c4d5e6f7a8b9c",
      "a long prompt [truncated 1200 chars]",
    ]) {
      expect(leftovers({ text })).toEqual([]);
    }
  });

  it("looks inside a snapshot, keys and values", () => {
    expect(leftovers({ snapshot: { scenes: [{ from: "hook" }] } })).toEqual([]);
    expect(leftovers({ snapshot: { scenes: [{ note: "me@example.com" }] } })).toEqual(["email"]);
    expect(leftovers({ snapshot: { "me@example.com": 1 } })).toEqual(["email"]);
  });
});

describe("devices with a license", () => {
  const license = (fields = {}) => ({ status: "active", validUntil: NOW + 10 * DAY, ...fields });

  it("refuses their template events and keeps their diagnostics", async () => {
    const store = memoryStore({ licenses: { [KEY]: license() }, uses: { [DEVICE]: [KEY] } });
    const p = prompt("hello");
    const d = started();
    const [, body] = await run({ events: [p, d] }, store);
    expect(body.stored).toEqual([d.id]);
    expect(body.rejected).toEqual([
      { id: p.id, reason: "template data isn't taken from a device with a license" },
    ]);
  });

  it("takes template events once the license has ended", async () => {
    const ended = license({ status: "canceled" });
    const store = memoryStore({ licenses: { [KEY]: ended }, uses: { [DEVICE]: [KEY] } });
    expect((await run({ events: [prompt("hello")] }, store))[1].rejected).toEqual([]);
  });

  it("decides a license is active exactly as the license service does", () => {
    const cases = [
      null,
      license(),
      license({ status: "trialing" }),
      license({ status: "past_due" }),
      license({ status: "pending", validUntil: null }),
      license({ status: "canceled" }),
      license({ validUntil: NOW - GRACE_MS + 1 }),
      license({ validUntil: NOW - GRACE_MS }),
      license({ validUntil: null }),
    ];
    for (const l of cases) {
      expect(licenseIsActive(l, NOW)).toBe(licenseStatus(l, NOW).valid);
    }
  });
});

describe("the stored item", () => {
  it("has the keys of the events table and its indexes, and a TTL by kind", () => {
    const s = snapshot();
    const item = eventItem(s, NOW);
    expect(item).toMatchObject({
      pk: DEVICE,
      sk: `${s.at}#${s.id}`,
      dayKey: "templates#2026-12-20",
      showcaseKey: s.showcaseKey,
      typeAt: `snapshot#${s.at}`,
      receivedAt: NOW,
      expiresAt: NOW / 1000 + KEEP_DAYS.templates * 86400,
      data: s.data,
    });
    const d = eventItem(started(), NOW);
    expect(d.dayKey).toBe("diagnostics#2026-12-20");
    expect(d.expiresAt).toBe(NOW / 1000 + KEEP_DAYS.diagnostics * 86400);
    // No showcase, so it stays out of the byShowcase index.
    expect(d.typeAt).toBeUndefined();
  });
});
