/* The notice a finished full-quality export calls for on the free plan
 * (docs/telemetry.md, section 5), drawn by the Export menu
 * (ExportButton). */
import type { StudioExportJob } from "@/lib/studio";
import { OFFLINE_QUEUED, SHARING_REQUIRED, SHARING_REQUIRED_CODE } from "./data-sharing-text";

/** What a free full-quality export adds to its job (server/license.mjs):
 *  how its data went, or why it was refused. */
export type SharingJob = StudioExportJob & { sharing?: "sent" | "queued"; code?: string };

/** The notice a finished job calls for, if any. */
export function sharingNotice(
  job: SharingJob,
): { tone: "info" | "error"; text: string; subscribe: boolean } | null {
  if (job.status === "done" && job.sharing === "queued") {
    return { tone: "info", text: OFFLINE_QUEUED, subscribe: false };
  }
  if (job.status === "failed" && job.code === SHARING_REQUIRED_CODE) {
    return { tone: "error", text: SHARING_REQUIRED, subscribe: true };
  }
  return null;
}
