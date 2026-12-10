/* The words for the Export menu's list of finished files (ExportButton):
 * one row per kind the showcase has an export of, newest first.
 *
 *   4:3 draft                    just now · 14 MB
 *   [Play]  [Show in Finder]
 *   4:3 slides                   2 h ago · 3 MB
 *   [Show in Finder]
 *
 * A video can be played in the page; a folder of stills or the script
 * can only be shown in the file manager. */
import { exportLabel, fileManagerName } from "@/lib/export-kinds.mjs";
import type { LatestExport } from "@/lib/studio";
import { formatBytes } from "@/components/share/share-format";
import { timeAgo } from "./activity-text";

export type LastExportRow = {
  kind: string;
  /** "4:3 draft", "Screenshots". */
  label: string;
  /** "just now · 14 MB". */
  detail: string;
  /** A video, which the menu's Play opens in the page. */
  playable: boolean;
  /** The file's or folder's name, as the file manager shows it. */
  name: string;
};

/** The menu's rows, newest first. */
export function lastExportRows(exports: LatestExport[], now: number): LastExportRow[] {
  return [...exports]
    .sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt))
    .map((e) => ({
      kind: e.kind,
      label: exportLabel(e.kind),
      detail: `${timeAgo(e.modifiedAt, now)} · ${formatBytes(e.bytes)}`,
      playable: !e.folder && e.kind.startsWith("video"),
      name: e.file.split(/[\\/]/).pop() ?? e.file,
    }));
}

/** "Show in Finder" on a Mac, "Show in Explorer" on Windows. */
export function showLabel(platform: string): string {
  return `Show in ${fileManagerName(platform)}`;
}
