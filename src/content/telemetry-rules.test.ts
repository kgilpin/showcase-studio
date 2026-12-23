import { describe, expect, it } from "vitest";
import { EVENT_TYPES, MAX_EVENT_BYTES, eventProblem, kindOf } from "./telemetry-rules.mjs";

const base = { id: "evt_12345678", at: "2026-12-23T10:00:00.000Z", appVersion: "1.3.0" };

const outboxPrompt = {
  ...base,
  type: "prompt",
  session: "sess_12345678",
  data: { text: "Shorten the hook", redactions: 0 },
};

const sentEdit = {
  ...base,
  type: "edit",
  kind: "templates",
  device: "dev_12345678",
  showcaseKey: "key_12345678",
  data: { scene: "hook", field: "captions", source: "ui" },
};

describe("telemetry events", () => {
  it("accepts a good event in each form", () => {
    expect(eventProblem(outboxPrompt, { form: "outbox" })).toBeNull();
    expect(eventProblem(sentEdit)).toBeNull();
  });

  it("knows each type's kind", () => {
    expect(kindOf("prompt")).toBe("templates");
    expect(kindOf("error")).toBe("diagnostics");
    expect(kindOf("nope")).toBeUndefined();
    for (const spec of Object.values(EVENT_TYPES)) {
      expect(["templates", "diagnostics"]).toContain(spec.kind);
    }
  });

  it("never sends a showcase's own id", () => {
    const leaked = { ...sentEdit, showcase: "my-secret-launch" };
    expect(eventProblem(leaked)).toMatch(/showcase isn't a field/);
    const noKey = { ...sentEdit, showcaseKey: undefined };
    expect(eventProblem(noKey)).toMatch(/showcaseKey is missing/);
  });

  it("requires the device and the right kind once sent", () => {
    expect(eventProblem({ ...sentEdit, device: undefined })).toMatch(/device/);
    expect(eventProblem({ ...sentEdit, kind: "diagnostics" })).toMatch(/kind must be templates/);
  });

  it("refuses unknown types and fields", () => {
    expect(eventProblem({ ...outboxPrompt, type: "keystroke" }, { form: "outbox" })).toMatch(
      /unknown type/,
    );
    const extra = { ...outboxPrompt, data: { ...outboxPrompt.data, cwd: "/x" } };
    expect(eventProblem(extra, { form: "outbox" })).toMatch(/data.cwd isn't a field/);
  });

  it("checks field values", () => {
    const longText = { ...outboxPrompt, data: { text: "x".repeat(1001), redactions: 0 } };
    expect(eventProblem(longText, { form: "outbox" })).toMatch(/at most 1000/);
    const badSource = { ...sentEdit, data: { ...sentEdit.data, source: "robot" } };
    expect(eventProblem(badSource)).toMatch(/source must be/);
    const noSession = { ...outboxPrompt, session: undefined };
    expect(eventProblem(noSession, { form: "outbox" })).toMatch(/session/);
  });

  it("caps an event's size", () => {
    const big = {
      ...sentEdit,
      type: "snapshot",
      data: { reason: "video", snapshot: { scenes: "x".repeat(MAX_EVENT_BYTES) } },
    };
    expect(eventProblem(big)).toMatch(/larger than/);
  });

  it("turns tool_call showcases into keys when sent", () => {
    const outbox = {
      ...base,
      type: "tool_call",
      session: "sess_12345678",
      data: { tool: "edit_showcase", showcases: ["my launch!"], fields: ["captions"] },
    };
    expect(eventProblem(outbox, { form: "outbox" })).toBeNull();
    const sent = { ...outbox, kind: "templates", device: "dev_12345678" };
    expect(eventProblem(sent)).toMatch(/showcase keys/);
  });
});
