/* The Share page's video, in two parts, both in step 1 of the hand-off
 * (ShareHandoff).
 *
 * ShareVideoExport is the two exports a post can use, each a card you
 * can pick and export from, with the full-quality one picked unless you
 * pick the draft:
 *
 *   ◉ Full quality   1080×1920 · 30 fps          Not exported
 *     Takes about 5 minutes.                          [Export]
 *   ○ Draft          540×960 · 12 fps            Out of date
 *     Takes about a minute — good for trying…   [Export again]
 *
 * One export runs at a time, so while one runs the other card's button
 * says Waiting.
 *
 * ShareVideo, under it, is what you'll post: a preview that plays the
 * picked export's own file (so what you check is what you post), with
 * its length, size and when it was made. Before the first export it
 * shows nothing: the cards already say there's no video.
 *
 * The full-quality video (9:16 for TikTok, Instagram and YouTube Shorts;
 * 4:3 for a regular YouTube upload) is the one to post. The draft renders
 * faster at half size, so it's good for trying the steps out; every step
 * works the same with it. The estimate is the studio's own measure: the
 * newest export of that kind took so long per frame (server/
 * export-records.mjs), before the first one a measured default. Getting
 * the file out (Finder, dragging) is a later step of the hand-off. */
import { CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportPercent, VIDEO_FORMATS } from "@/lib/export-kinds.mjs";
import type { ShareExport, ShareExports, StudioExportJob } from "@/lib/studio";
import { cn } from "@/lib/utils";
import { formatBytes, formatDuration, formatEstimate, formatWhen } from "./share-format";

export type Quality = "full" | "draft";

/** The full-quality video a destination takes, and every kind the card
 *  can show (either one or its draft). */
export type FullKind = "video" | "video-43";
type VideoKind = keyof typeof VIDEO_FORMATS;

/** The export the post uses: the chosen quality's up-to-date file, or
 *  its newest one. */
const shownExport = (exports: ShareExports): ShareExport | null =>
  exports.current ?? exports.latest;

export function ShareVideo({
  videoUrl,
  kind,
  full,
  draft,
  quality,
}: {
  videoUrl: (exportId: string) => string;
  /** The full-quality export the destination takes. */
  kind: FullKind;
  full: ShareExports;
  draft: ShareExports;
  quality: Quality;
}) {
  const shown = shownExport(quality === "draft" ? draft : full);
  if (!shown) return null;
  /* The preview box has the video's own shape: a tall phone frame, or
   * the 4:3 embed. */
  const { width, height } = VIDEO_FORMATS[kind];

  return (
    <div aria-label="The exported video" className="@container">
      <div className="flex flex-col gap-4 @md:flex-row @md:items-center">
        <div
          className={cn(
            "shrink-0 overflow-hidden rounded-xl bg-background/60",
            width > height ? "w-56" : "w-36",
          )}
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          <video
            key={shown.id}
            src={videoUrl(shown.id)}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full object-contain"
          />
        </div>
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-support">
          {quality === "draft" ? "The draft" : "The full-quality video"} ·{" "}
          {formatDuration(shown.durationMs)} · {formatBytes(shown.bytes)}
          <br />
          Exported {formatWhen(shown.createdAt)}. Play it here to check it before posting.
          <br />
          <span className="break-all font-mono text-[0.7rem] text-support/80">{shown.file}</span>
        </p>
      </div>
    </div>
  );
}

export function ShareVideoExport({
  kind,
  full,
  draft,
  quality,
  job,
  onQuality,
  onExport,
  onCancel,
}: {
  kind: FullKind;
  full: ShareExports;
  draft: ShareExports;
  quality: Quality;
  /** The running export of this showcase's video or draft, if any. */
  job: StudioExportJob | null;
  onQuality(quality: Quality): void;
  onExport(kind: VideoKind): void;
  onCancel(jobId: string): void;
}) {
  const rows: { quality: Quality; kind: VideoKind; label: string }[] = [
    { quality: "full", kind, label: "Full quality" },
    { quality: "draft", kind: `${kind}-draft`, label: "Draft" },
  ];
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Which video to post" className="space-y-2">
        {rows.map((row) => (
          <ExportRow
            key={row.kind}
            label={row.label}
            kind={row.kind}
            exports={row.quality === "draft" ? draft : full}
            job={job?.kind === row.kind ? job : null}
            chosen={quality === row.quality}
            busy={job != null && job.kind !== row.kind}
            onChoose={() => onQuality(row.quality)}
            onExport={() => onExport(row.kind)}
            onCancel={onCancel}
          />
        ))}
      </div>
      {quality === "draft" && (
        <p className="text-xs text-amber-400/90">
          Posting the draft: it&apos;s half size and less smooth. Use it to try the steps, then post
          the full-quality video.
        </p>
      )}
    </div>
  );
}

/* One of the two exports a post can use: pick it to post it, and export
 * it when it isn't up to date. */
function ExportRow({
  label,
  kind,
  exports,
  job,
  chosen,
  busy,
  onChoose,
  onExport,
  onCancel,
}: {
  label: string;
  kind: VideoKind;
  exports: ShareExports;
  job: StudioExportJob | null;
  chosen: boolean;
  /** Another export is running, so this one can't start. */
  busy: boolean;
  onChoose(): void;
  onExport(): void;
  onCancel(jobId: string): void;
}) {
  const { width, height, fps } = VIDEO_FORMATS[kind];
  const percent = job ? exportPercent(job) : null;
  return (
    <div
      className={cn(
        "rounded-xl border p-3 transition-colors",
        chosen ? "border-primary/70 bg-primary/5" : "border-border",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="radio"
            name="share-quality"
            checked={chosen}
            onChange={onChoose}
            aria-label={`Post the ${label.toLowerCase()} video`}
            className="accent-primary"
          />
          {label}
        </label>
        <span className="text-xs text-support">
          {width}×{height} · {fps} fps
        </span>
        <span className="ml-auto text-xs">
          {job ? (
            <span className="flex items-center gap-1.5 text-foreground">
              <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
              Exporting{percent == null ? "…" : ` · ${percent}%`}
            </span>
          ) : exports.current ? (
            <span className="flex items-center gap-1.5 text-foreground">
              <CheckCircle2 className="size-3.5 text-emerald-400" aria-hidden="true" />
              Up to date
            </span>
          ) : exports.latest ? (
            <span className="text-amber-400/90">Out of date</span>
          ) : (
            <span className="text-support">Not exported</span>
          )}
        </span>
      </div>
      {job ? (
        <div className="mt-2 space-y-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${percent ?? 100}%`, opacity: percent == null ? 0.4 : 1 }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-support">{job.progress}</p>
            <Button variant="outline" size="sm" onClick={() => onCancel(job.jobId)}>
              <X /> Cancel
            </Button>
          </div>
        </div>
      ) : (
        !exports.current && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="min-w-0 text-xs text-support">
              Takes {formatEstimate(exports.estimateMs)}
              {kind.endsWith("-draft") ? " — good for trying the steps out" : ""}.
            </p>
            <Button
              size="sm"
              variant={chosen ? "default" : "outline"}
              disabled={busy}
              title={busy ? "Another export is running; one runs at a time" : undefined}
              onClick={onExport}
              className="shrink-0"
              aria-label={`Export the ${label.toLowerCase()} video`}
            >
              {busy ? "Waiting" : exports.latest ? "Export again" : "Export"}
            </Button>
          </div>
        )
      )}
    </div>
  );
}
