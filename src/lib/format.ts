/* Saving the format a showcase is made in: the top bar's format menu,
 * on every page.
 *
 * The pick is saved in showcase.yaml (meta.view; TikTok, the default,
 * removes the key), so the showcase reopens in it anywhere: after a
 * restart (each studio start is a new port, which a browser keeps its
 * storage apart for), in another browser, in Claude's preview. It's a
 * setting, not an edit: no undo entry. Cover and Share follow it (they
 * open on the format's destination). The browser remembers the last
 * pick too, for a showcase that has none. */
import type { PlayerView } from "@/lib/export-kinds.mjs";
import { saveSetting } from "./edits";

export function saveFormat(
  showcase: { id: string; view?: PlayerView | undefined },
  next: PlayerView,
  canEdit: boolean,
): void {
  if (canEdit && next !== (showcase.view ?? "tiktok"))
    void saveSetting(showcase.id, "", {
      field: "meta.set",
      name: "view",
      value: next === "tiktok" ? null : next,
    });
  try {
    localStorage.setItem("player-view", next);
  } catch {
    /* storage unavailable — the switch still works for this page */
  }
}
