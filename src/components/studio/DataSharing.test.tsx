import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StudioDataSharing, StudioExportJob } from "@/lib/studio";
import { DataSharingView } from "./DataSharingSection";
import { isFreePlan } from "./use-data-sharing";
import { DataSharingNoticeView } from "./DataSharingNotice";
import { sharingNotice } from "./sharing-notice";
import { EventGroup } from "./SentEvents";
import {
  COMPUTER_ID,
  FIRST_RUN,
  FREE_FOOT,
  OFFLINE_QUEUED,
  SHARING_REQUIRED,
  TEMPLATES,
} from "./data-sharing-text";

const free: StudioDataSharing = {
  policy: { templates: true, diagnostics: true },
  subscriber: false,
  diagnostics: true,
  device: "free-computer-id",
};
const subscriber: StudioDataSharing = {
  policy: { templates: false, diagnostics: true },
  subscriber: true,
  diagnostics: true,
  device: "subscriber-computer-id",
};

/* "See what's sent" is a router Link, which needs a router to draw, so
 * these draw the section as the Data sharing page does, without it. */
const draw = (sharing: StudioDataSharing | null | undefined) =>
  renderToStaticMarkup(
    <DataSharingView sharing={sharing} onDiagnostics={() => {}} showSeeSent={false} />,
  );
const switches = (html: string) => html.match(/<button[^>]*role="switch"[^>]*>/g) ?? [];

describe("DataSharingView", () => {
  it("shows both switches locked on, with Subscribe, on the free plan", () => {
    const html = draw(free);
    const [templates, diagnostics] = switches(html);
    expect(templates).toContain('aria-checked="true"');
    expect(templates).toContain(' disabled=""');
    expect(diagnostics).toContain('aria-checked="true"');
    expect(diagnostics).toContain(' disabled=""');
    expect(html).toContain(TEMPLATES.free.state);
    expect(html).toContain(FREE_FOOT);
    expect(html).toContain("Subscribe");
  });

  it("shows templates off and a working diagnostics switch for a subscriber", () => {
    const html = draw(subscriber);
    const [templates, diagnostics] = switches(html);
    expect(templates).toContain('aria-checked="false"');
    expect(templates).toContain(' disabled=""');
    expect(diagnostics).toContain('aria-checked="true"');
    expect(diagnostics).not.toContain(' disabled=""');
    expect(html).toContain(TEMPLATES.subscriber.state);
    expect(html).not.toContain("Subscribe");
  });

  it("shows this computer's ID on both plans, and nothing when it can't be read", () => {
    expect(draw(free)).toContain(">free-computer-id<");
    expect(draw(free)).toContain(COMPUTER_ID.label.replace(/'/g, "&#x27;"));
    expect(draw(subscriber)).toContain(">subscriber-computer-id<");
    expect(draw({ ...free, device: null })).not.toContain(
      COMPUTER_ID.label.replace(/'/g, "&#x27;"),
    );
  });

  it("claims nothing until the studio has said", () => {
    expect(draw(undefined)).toContain("Checking…");
    expect(switches(draw(undefined))).toHaveLength(0);
    expect(isFreePlan(undefined)).toBe(false);
    expect(isFreePlan(null)).toBe(false);
    expect(isFreePlan(free)).toBe(true);
    expect(isFreePlan(subscriber)).toBe(false);
  });
});

describe("DataSharingNoticeView", () => {
  it("says what the free plan shares, with Settings and OK", () => {
    const html = renderToStaticMarkup(
      <DataSharingNoticeView onSettings={() => {}} onOk={() => {}} />,
    );
    expect(html).toContain(FIRST_RUN.replace(/'/g, "&#x27;"));
    expect(html).toContain(">Settings<");
    expect(html).toContain(">OK<");
  });
});

describe("sharingNotice", () => {
  const job = (extra: object): StudioExportJob =>
    ({ jobId: "j1", kind: "video", showcaseId: "demo", progress: "", ...extra }) as StudioExportJob;

  it("says the changes wait when a free export finished offline", () => {
    expect(sharingNotice({ ...job({ status: "done" }), sharing: "queued" })).toEqual({
      tone: "info",
      text: OFFLINE_QUEUED,
      subscribe: false,
    });
  });

  it("says nothing when the changes were sent, or for a subscriber's export", () => {
    expect(sharingNotice({ ...job({ status: "done" }), sharing: "sent" })).toBeNull();
    expect(sharingNotice(job({ status: "done" }))).toBeNull();
  });

  it("explains a refusal after 7 days offline, and offers Subscribe", () => {
    expect(
      sharingNotice({ ...job({ status: "failed", error: "x" }), code: "sharing-required" }),
    ).toEqual({ tone: "error", text: SHARING_REQUIRED, subscribe: true });
    expect(sharingNotice(job({ status: "failed", error: "x" }))).toBeNull();
  });
});

describe("EventGroup", () => {
  it("shows each event as its plain JSON", () => {
    const event = {
      id: "e1",
      at: "2026-12-01T10:00:00.000Z",
      type: "feature_used",
      appVersion: "1.3.0",
      data: { feature: "style-panel" },
    };
    const html = renderToStaticMarkup(
      <EventGroup title="Sent" note="n" empty="none" events={[event]} />,
    );
    expect(html).toContain("&quot;feature&quot;: &quot;style-panel&quot;");
    expect(html).toContain(">(1)<");
  });

  it("says when there is nothing", () => {
    const html = renderToStaticMarkup(
      <EventGroup title="Waiting" note="n" empty="Nothing is waiting." events={[]} />,
    );
    expect(html).toContain("Nothing is waiting.");
  });
});
