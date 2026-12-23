/* The Export menu in the top bar, on every page: every file the player can
 * make from what the current view previews.
 *
 *   view          menu                          makes
 *   -----------   ---------------------------   ---------------------------
 *   TikTok        Draft                         video-draft
 *                 Full quality… ─► confirm ─►   video
 *                 This frame as PNG             a PNG of the scrubber's moment
 *   4:3           Draft                         video-43-draft
 *                 Full quality… ─► confirm ─►   video-43
 *                 Slides (one per scene)        screens-43
 *                 This frame as PNG             a PNG of the scrubber's moment
 *   App Screens   App Store screenshots         screens
 *
 * Each view exports its own stills (stillsKindFor). The view is the
 * format menu's choice, not meta.view, which only picks the format a
 * showcase opens in.
 *
 * A full-quality video needs a subscription once the computer's free ones
 * are used: then Full quality… opens SubscribeDialog instead of the
 * confirm, and the export starts once the payment lands. While free ones
 * are left, the confirm says it uses one.
 *
 * On the free plan a full-quality video shares the showcase's changes
 * and prompts (docs/telemetry.md, section 5), so Full quality… says so
 * under its own line, and so does the confirm. How the sharing went
 * comes back on the finished job: a notice when it waits for the
 * computer to be back online (sharing: "queued"), and when the export
 * was refused after 7 days offline (code: "sharing-required"), with
 * Subscribe. Each notice is shown once per job, and only for a job this
 * page saw running, so a reload doesn't repeat it.
 *
 * One export runs at a time, whoever started it (Claude too), so the
 * export items are disabled while one runs and say which. The frame
 * isn't an export job (the studio renders it on request, GET
 * /studio/api/frame, the way the export renders that frame, with the
 * safe area shaded when that switch is on), so it stays available.
 * Progress shows in the top bar (StudioActivity), and the finished
 * files are listed at the foot of this menu, under Last exports: the
 * newest export of each kind the showcase has, newest first, each with
 * Show in Finder and, for a video, Play (a dialog with the video). The
 * list is read when the menu opens and again when an export finishes,
 * so the file is one click away from where the export was started, on
 * every page. Both go through the studio (export-reveal, export-file),
 * so they work in a browser and in Claude Code's preview. Renders
 * nothing when no studio serves the page. */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, FolderOpen, Play, Share } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { barButtonClass } from "@/components/showcase/bar-button";
import { exportKindFor, exportLabel, stillsKindFor, type PlayerView } from "@/lib/export-kinds.mjs";
import { studio, useExportJob, useLicense, type LatestExport } from "@/lib/studio";
import { FULL_QUALITY_NOTE } from "./data-sharing-text";
import { sharingNotice, type SharingJob } from "./sharing-notice";
import { isFreePlan, useDataSharing } from "./use-data-sharing";
import { subscribe } from "./license-actions";
import { lastExportRows, showLabel, type LastExportRow } from "./last-exports";
import { SubscribeDialog } from "./SubscribeDialog";

const SIZES: Record<Exclude<PlayerView, "screens">, string> = {
  tiktok: "1080×1920",
  embed: "1440×1080",
};

/** 0:11.8 — a moment in the showcase, as the scrubber shows it. */
const clock = (ms: number) => {
  const tenths = Math.floor(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
};

/** Saves the video's frame at `atMs` as a PNG: the studio renders it (a
 *  few seconds, with a notice meanwhile) and the browser downloads it
 *  as <id>-t<ms>.png. */
async function saveFrame(
  showcaseId: string,
  options: { atMs: number; view: "tiktok" | "43"; safeArea: boolean },
) {
  const notice = toast.loading("Rendering the frame…");
  const result = await studio()!.frame(showcaseId, options);
  if (!result.ok) {
    toast.error("The frame didn't render", { id: notice, description: result.error });
    return;
  }
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast.success("Frame saved", { id: notice, description: result.name });
}

export function ExportButton({
  showcaseId,
  view,
  atMs,
  safeArea = false,
  side = "top",
}: {
  showcaseId: string;
  view: PlayerView;
  /** The scrubber's moment, in ms from the start of the showcase (for
   *  This frame as PNG; the App Screens page has no frame item). Left
   *  out off the Video page: there is no frame to save there. */
  atMs?: number | undefined;
  /** The TikTok safe area is shaded, so the frame shades it too. */
  safeArea?: boolean | undefined;
  /** Where the menu opens: above a button low on the page, below one in
   *  the top bar ("bottom"), where a narrow frame shows only its icon. */
  side?: "top" | "bottom";
}) {
  const [inStudio, setInStudio] = useState(false);
  useEffect(() => setInStudio(Boolean(studio()?.exports)), []);
  const job = useExportJob();
  const [confirming, setConfirming] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const license = useLicense();
  const onTrial = license?.state === "trial" || license?.state === "waiting";
  const [latest, setLatest] = useState<LatestExport[]>([]);
  const [playing, setPlaying] = useState<LastExportRow | null>(null);
  const finished = job?.status === "done" && job.showcaseId === showcaseId ? job.jobId : null;
  const { sharing } = useDataSharing();
  const free = isFreePlan(sharing);

  /* The sharing notices, for jobs this page saw running. The menu is
   * drawn twice in the frame (top bar, narrow bar); the toast's id keeps
   * one notice per job. */
  const seenRunning = useRef(new Set<string>());
  useEffect(() => {
    if (!job || job.showcaseId !== showcaseId) return;
    if (job.status === "running") {
      seenRunning.current.add(job.jobId);
      return;
    }
    if (!seenRunning.current.delete(job.jobId)) return;
    const notice = sharingNotice(job as SharingJob);
    if (!notice) return;
    const id = `sharing-${job.jobId}`;
    if (notice.tone === "info") toast.info(notice.text, { id, duration: 10_000 });
    else
      toast.error("The full-quality export didn't run", {
        id,
        description: notice.text,
        duration: Infinity,
        action: { label: "Subscribe", onClick: () => void subscribe() },
      });
  }, [job, showcaseId]);

  const readLatest = () =>
    void studio()
      ?.exports.latest(showcaseId)
      .then((result) => setLatest(result.ok ? (result.exports ?? []) : []));
  /* Read on the way in, when the showcase changes, and when one of its
   * exports finishes (whoever started it). */
  useEffect(() => {
    if (inStudio) readLatest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inStudio, showcaseId, finished]);

  if (!inStudio) return null;

  const running = job?.status === "running";
  const start = async (kind: string) => {
    const result = await studio()!.exports.start(kind, showcaseId);
    if (!result.ok) toast.error("The export didn't start", { description: result.error });
  };
  const busyNote = running
    ? `Exporting ${exportLabel(job.kind)} of ${job.showcaseId} — one export runs at a time`
    : undefined;
  /* Keys pressed in the menu or dialog (Space, arrows) must not reach the
   * player's shortcuts on window. */
  const keepKeys = (e: React.KeyboardEvent) => e.stopPropagation();
  const label = view === "embed" ? "4:3 video" : "TikTok video";
  const rows = lastExportRows(latest, Date.now());
  const platform = typeof navigator === "undefined" ? "" : navigator.platform;
  const showInFileManager = async (kind: string) => {
    const result = await studio()!.exports.reveal({ showcaseId, kind });
    if (!result.ok) toast.error("Couldn't show the export", { description: result.error });
  };

  return (
    <>
      {/* Not modal: a modal menu that opens a dialog leaves the page
       * unclickable after the dialog closes. */}
      <DropdownMenu modal={false} onOpenChange={(open) => open && readLatest()}>
        <DropdownMenuTrigger asChild>
          <button type="button" title="Make a file" className={barButtonClass}>
            <Share className="size-3.5" />{" "}
            <span className={side === "bottom" ? "hidden @xl/frame:inline" : undefined}>
              Export
            </span>{" "}
            <ChevronDown className="size-3.5 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side={side} align="end" className="w-72" onKeyDown={keepKeys}>
          {busyNote && <p className="px-2 py-1.5 text-xs text-amber-400/90">{busyNote}</p>}
          {view === "screens" ? (
            <DropdownMenuItem
              disabled={running}
              className="flex-col items-start gap-0.5"
              onSelect={() => void start(stillsKindFor(view)!)}
            >
              <span>App Store screenshots</span>
              <span className="text-xs text-muted-foreground">One PNG per slide, 1320×2868</span>
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem
                disabled={running}
                className="flex-col items-start gap-0.5"
                onSelect={() => void start(exportKindFor(view, "draft"))}
              >
                <span>Draft</span>
                <span className="text-xs text-muted-foreground">
                  Quick check · 12 fps, half size
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={running}
                className="flex-col items-start gap-0.5"
                onSelect={() =>
                  onTrial && license.freeLeft === 0 ? setSubscribing(true) : setConfirming(true)
                }
              >
                <span>Full quality…</span>
                <span className="text-xs text-muted-foreground">
                  {SIZES[view]}, 30 fps · takes several minutes
                </span>
                {free && <span className="text-xs text-muted-foreground">{FULL_QUALITY_NOTE}</span>}
              </DropdownMenuItem>
              {view === "embed" && (
                <DropdownMenuItem
                  disabled={running}
                  className="flex-col items-start gap-0.5"
                  onSelect={() => void start(stillsKindFor(view)!)}
                >
                  <span>Slides (one per scene)</span>
                  <span className="text-xs text-muted-foreground">
                    One PNG per scene, {SIZES.embed}, for a slideshow
                  </span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={atMs == null}
                className="flex-col items-start gap-0.5"
                onSelect={() => {
                  if (atMs == null) return;
                  void saveFrame(showcaseId, {
                    atMs,
                    view: view === "embed" ? "43" : "tiktok",
                    safeArea: view === "tiktok" && Boolean(safeArea),
                  });
                }}
              >
                <span>This frame as PNG</span>
                <span className="text-xs text-muted-foreground">
                  {atMs == null ? (
                    "On the Video page"
                  ) : (
                    <>
                      At {clock(atMs)}
                      {view === "tiktok" && safeArea ? ", with the safe area shaded" : ""}
                    </>
                  )}
                </span>
              </DropdownMenuItem>
            </>
          )}
          {rows.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Last exports
              </DropdownMenuLabel>
              {rows.map((row) => (
                <div key={row.kind} className="px-2 pb-1.5">
                  <p className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{row.label}</span>
                    <span className="truncate text-xs text-muted-foreground" title={row.name}>
                      {row.detail}
                    </span>
                  </p>
                  <div className="mt-0.5 flex gap-1">
                    {row.playable && (
                      <DropdownMenuItem
                        className="gap-1 px-1.5 py-0.5 text-xs"
                        onSelect={() => setPlaying(row)}
                      >
                        <Play className="size-3" /> Play
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="gap-1 px-1.5 py-0.5 text-xs"
                      onSelect={() => void showInFileManager(row.kind)}
                    >
                      <FolderOpen className="size-3" /> {showLabel(platform)}
                    </DropdownMenuItem>
                  </div>
                </div>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent onKeyDown={keepKeys}>
          <AlertDialogHeader>
            <AlertDialogTitle>Export the full-quality {label}?</AlertDialogTitle>
            <AlertDialogDescription>
              It renders every frame at {view === "screens" ? "" : SIZES[view]}, 30 fps, and takes
              several minutes. You can keep working while it runs, and you&apos;ll get a notice when
              it&apos;s ready.
              {onTrial &&
                ` This uses 1 of your ${license.freeLeft} free full-quality video${license.freeLeft === 1 ? "" : "s"}.`}
              {free && ` ${FULL_QUALITY_NOTE}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void start(exportKindFor(view, "full"))}>
              Export
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={playing != null} onOpenChange={(open) => !open && setPlaying(null)}>
        <DialogContent className="max-w-3xl" onKeyDown={keepKeys}>
          <DialogHeader>
            <DialogTitle>{playing?.label}</DialogTitle>
            <DialogDescription>{playing?.name}</DialogDescription>
          </DialogHeader>
          {playing && (
            <video
              key={`${playing.kind}-${playing.detail}`}
              src={studio()!.exports.fileUrl(showcaseId, playing.kind)}
              controls
              autoPlay
              playsInline
              className="max-h-[70vh] w-full rounded bg-black object-contain"
            />
          )}
          <button
            type="button"
            className="justify-self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
            onClick={() => playing && void showInFileManager(playing.kind)}
          >
            {showLabel(platform)}
          </button>
        </DialogContent>
      </Dialog>
      <SubscribeDialog
        open={subscribing}
        onOpenChange={setSubscribing}
        onUnlocked={() => void start(exportKindFor(view, "full"))}
      />
    </>
  );
}
