import { describe, expect, it } from "vitest";
import type { LatestExport } from "@/lib/studio";
import { lastExportRows, showLabel } from "./last-exports";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const at = (ms: number) => new Date(NOW + ms).toISOString();

const exports: LatestExport[] = [
  {
    kind: "video-43",
    file: "/d/nova/nova_43.mp4",
    folder: false,
    bytes: 80 * 1024 * 1024,
    modifiedAt: at(-2 * 3_600_000),
  },
  {
    kind: "video-43-draft",
    file: "/d/nova/nova_43_draft.mp4",
    folder: false,
    bytes: 14 * 1024 * 1024,
    modifiedAt: at(-10_000),
  },
  {
    kind: "screens-43",
    file: "C:\\d\\nova\\screens-43",
    folder: true,
    bytes: 3 * 1024 * 1024,
    modifiedAt: at(-5 * 60_000),
  },
];

describe("the Export menu's last exports", () => {
  it("lists each kind newest first, and plays only the videos", () => {
    expect(lastExportRows(exports, NOW)).toEqual([
      {
        kind: "video-43-draft",
        label: "4:3 draft",
        detail: "just now · 14 MB",
        playable: true,
        name: "nova_43_draft.mp4",
      },
      {
        kind: "screens-43",
        label: "4:3 slides",
        detail: "5 min ago · 3 MB",
        playable: false,
        name: "screens-43",
      },
      {
        kind: "video-43",
        label: "4:3 video",
        detail: "2 h ago · 80 MB",
        playable: true,
        name: "nova_43.mp4",
      },
    ]);
    expect(lastExportRows([], NOW)).toEqual([]);
  });

  it("names the file manager the way this computer does", () => {
    expect(showLabel("MacIntel")).toBe("Show in Finder");
    expect(showLabel("Win32")).toBe("Show in Explorer");
    expect(showLabel("Linux x86_64")).toBe("Show in folder");
  });
});
