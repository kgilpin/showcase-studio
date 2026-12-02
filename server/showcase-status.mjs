/* The server's half of a showcase's status summary: what the files
 * beside showcase.yaml say. src/content/status-rules.mjs combines it
 * with the loaded showcase's own facts.
 *
 *   {
 *     media:    null | { kind, ok, upToDate, problem?,      media-status.mjs;
 *                         stale? }  kind: recording | voiceover;
 *                                                           null when the
 *                                                           showcase derives
 *                                                           nothing
 *     building: true while a build of this showcase runs
 *     exports:  { video, video-draft, video-43, video-43-draft:
 *                 { current, latest } }                      export-records.mjs
 *     posts:    [{ destination, postUrl, postedAt }]         share.mjs
 *     faces:    null | { overlaps: [{ sceneId, message }] }  the last framing
 *                                                           check, only while
 *                                                           it still fits
 *   }
 *
 * Every part is a file read: nothing here builds, renders or checks. */
import path from "node:path";
import { cachedFaceCheck } from "./face-check.mjs";

export function serverStatusFacts({
  showcasesDir,
  showcaseId,
  mediaStatus,
  share,
  exportRecords,
  building = false,
}) {
  const media = mediaStatus(showcaseId);
  const shared = share.status(showcaseId);
  const exports = Object.fromEntries(
    Object.entries(shared.exports).map(([kind, { current, latest }]) => [
      kind,
      { current: Boolean(current), latest: Boolean(latest) },
    ]),
  );
  const posts = (shared.handoffs ?? [])
    .filter((handoff) => handoff.postUrl)
    .map(({ destination, postUrl, postedAt }) => ({
      destination,
      postUrl,
      postedAt: postedAt ?? null,
    }));
  const faces = cachedFaceCheck(
    path.join(showcasesDir, ".studio", "build", `${showcaseId}.faces.json`),
    exportRecords.fingerprint(showcaseId),
  );
  return {
    media: media.built
      ? media.ok
        ? { kind: media.kind, ok: true, upToDate: media.upToDate, stale: media.stale }
        : { kind: media.kind, ok: false, upToDate: false, problem: media.problem }
      : null,
    building,
    exports,
    posts,
    faces: faces
      ? { overlaps: faces.overlaps.map(({ sceneId, message }) => ({ sceneId, message })) }
      : null,
  };
}
