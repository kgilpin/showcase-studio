/* Records an error the page showed (the root layout's error screen) as a
 * diagnostic, through the studio's telemetry-error action. The studio
 * cleans the message and sends it only if the plan allows diagnostics
 * (docs/telemetry.md). Nothing happens without a studio, and a failed
 * report is dropped: it must never add a second error. */
import { studio } from "@/lib/studio";

export function reportPageError(error: unknown): void {
  if (!studio()) return;
  const message = error instanceof Error ? error.message || error.name : String(error);
  void fetch("/studio/api/telemetry-error", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "page", message }),
  }).catch(() => {});
}
