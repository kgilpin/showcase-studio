import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { FileText, Film, Home, Image as ImageIcon, Images, Send } from "lucide-react";
import { StudioActivity } from "@/components/studio/StudioActivity";
import { StudioSettings } from "@/components/studio/StudioSettings";
import { studio, useWindowLock } from "@/lib/studio";
import type { ShowcaseStatus } from "@/content/status-rules.mjs";
import { rememberPage } from "@/lib/last-page";
import { railMarks, type RailMark } from "@/lib/rail-marks";
import { slideAnchor } from "@/lib/showcase-status";
import { ExportButton } from "@/components/studio/ExportButton";
import { useShowcase } from "@/content/showcases";
import { useCanEditScenes } from "@/lib/edits";
import type { PlayerView } from "@/lib/export-kinds.mjs";
import { saveFormat } from "@/lib/format";
import { FormatMenu } from "./FormatMenu";
import { StateIcon } from "./StateIcon";
import { cn } from "@/lib/utils";

/* The frame around a showcase's screens: Script, the player (Video),
 * Cover, Assets and Share.
 *
 *   ┌───────────┬──────────────────────────────────────┐
 *   │  ⌂        │ title   ⟲ [Format] [Export] ▣ Assets ⚙│  top bar
 *   ├───────────┼──────────────────────────────────────┤
 *   │ Script  2 │                                      │
 *   │ Video   1 │            the page                  │
 *   │ Cover   ✓ │                                      │
 *   │ ───────── │                                      │
 *   │ Share   ○ │                                      │
 *   └───────────┴──────────────────────────────────────┘
 *
 * The rail down the left is the work, in the order you do it, and each
 * item carries its state (src/lib/rail-marks.ts, from the status
 * summary): a tick when it's done, a number for what's left (slides to
 * write on Script, problems to fix on Video), a hollow ring for not yet.
 * Clicking an item with something left opens the first of it: the slide
 * to write, the scene to fix. PLACES is the list: a place is one line there, and a change of `group` draws a
 * divider (the things you make, then sending them out). Icons are nouns
 * (what the screen shows): the play triangle is reserved for actions
 * that start playback, so it never labels a place. Share shows only in a
 * studio: sharing works on the studio's exports. A new screen gets its
 * place by adding its line to PLACES. The capture pages (/export,
 * /record) don't use the frame.
 *
 * Assets isn't a step: it's where the pictures are kept, so it's a
 * button in the top bar.
 *
 * The top bar holds Home (none in a locked window, --open / --new), the
 * showcase's title, and at the right: first, in a studio, one slot for
 * what the studio is doing — a running export or build (the studio
 * builds a recorded or voiced showcase's media on its own when its
 * inputs change, issue #37), a commit about to happen with its skip, a
 * failure not yet dismissed — which opens the Actions list
 * (StudioActivity). It comes first because its width changes: it grows
 * toward the title, and the controls after it never move. Then the
 * format menu and Export on every page (the player passes its own view
 * and moment as `format`), any controls of the page's own (`actions`),
 * Assets, and the gear button, which opens the
 * studio-wide settings (StudioSettings) and carries a dot while the
 * subscription needs the user. Playback and editing stay with the
 * player, on the row under the stage.
 *
 * The frame is a container, and it lays out by the room it has, not the
 * window's width: beside the studio agent's dock (640 px, __root.tsx)
 * the frame is half the window, and a viewport breakpoint would still
 * call it wide. Below 42rem of frame (@2xl, a phone) the rail turns into
 * a bar along the bottom: same places, same labels, same marks. Below
 * 56rem the activity pill drops its bar and its name (the tooltip has
 * them). The title truncates, but never to nothing. Clicks don't bubble
 * (the player listens for clicks on its stage).
 *
 * The page the frame shows is remembered as the showcase's last page
 * (src/lib/last-page.ts), so the library opens it there next time.
 *
 * `fill` is for a page that fills the window and never scrolls (the
 * player): the frame is the window's height and the page gets the rest
 * of it. Otherwise the page scrolls and the top bar and rail stay put. */
const PLACES = [
  {
    key: "script",
    label: "Script",
    to: "/showcase/$showcaseId/script",
    icon: FileText,
    group: "make",
  },
  { key: "player", label: "Video", to: "/showcase/$showcaseId", icon: Film, group: "make" },
  {
    key: "cover",
    label: "Cover",
    to: "/showcase/$showcaseId/cover",
    icon: ImageIcon,
    group: "make",
  },
  {
    key: "share",
    label: "Share",
    to: "/showcase/$showcaseId/share",
    icon: Send,
    group: "send",
    studioOnly: true,
  },
] as const;

/** The pages the frame shows: the rail's, and Assets from the top bar. */
export type ShowcasePlace = (typeof PLACES)[number]["key"] | "assets";

export function ShowcaseFrame({
  showcaseId,
  title,
  current,
  fill = false,
  className,
  actions,
  status,
  onStatusScene,
  format,
  children,
}: {
  showcaseId: string;
  title: string;
  current: ShowcasePlace;
  fill?: boolean;
  /* The page's own classes, for the <main> the frame puts it in. */
  className?: string;
  /** The page's own controls, at the right of the top bar. */
  actions?: ReactNode;
  /** What's done and what's left (useShowcaseStatus), for the marks on
   *  the rail; null without a studio. */
  status?: ShowcaseStatus | null | undefined;
  /** How the Video item opens a scene with a problem when the player is
   *  already showing: it goes there in place. */
  onStatusScene?: ((sceneId: string) => void) | undefined;
  /** The player's own format and moment, for the format menu and
   *  Export. Other pages leave it out: the menu then shows the
   *  showcase's format (meta.view), and Export has no frame to save. */
  format?: FrameFormat | undefined;
  children: ReactNode;
}) {
  const locked = useWindowLock() != null;
  const [inStudio, setInStudio] = useState(false);
  useEffect(() => setInStudio(studio() != null), []);
  useEffect(() => rememberPage(showcaseId, current), [showcaseId, current]);
  const marks = status ? railMarks(status) : null;
  const places = PLACES.filter((place) => !("studioOnly" in place) || inStudio);
  return (
    <div
      className={cn(
        "@container/frame flex w-full flex-col",
        fill ? "h-dvh overflow-hidden" : "min-h-dvh",
      )}
      style={{ background: "var(--gradient-stage)" }}
    >
      <header
        className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center gap-3 border-b border-border bg-background/60 pr-4 backdrop-blur-md @2xl/frame:pr-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Home sits over the rail, so the rail reads as one column. */}
        <div className="flex h-full shrink-0 items-center justify-center pl-2 @2xl/frame:w-[84px] @2xl/frame:border-r @2xl/frame:border-border @2xl/frame:pl-0">
          {!locked && (
            <Link
              to="/"
              aria-label="All showcases"
              title="All showcases"
              className="inline-flex rounded-full p-2 text-foreground/70 transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Home className="size-4" />
            </Link>
          )}
        </div>
        <p className="min-w-24 truncate font-display text-lg tracking-tight text-foreground">
          {title}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {/* First in the group: its width changes with what the studio
           * is doing, and the group is pinned to the right, so here it
           * grows toward the title and nothing after it moves. */}
          <StudioActivity showcaseId={showcaseId} />
          {format ? (
            <>
              <FormatMenu view={format.view} onView={format.onView} />
              <ExportButton
                showcaseId={showcaseId}
                view={format.view}
                atMs={format.atMs}
                safeArea={format.safeArea}
                side="bottom"
              />
            </>
          ) : (
            <OwnFormat showcaseId={showcaseId} />
          )}
          {actions}
          <Link
            to="/showcase/$showcaseId/assets"
            params={{ showcaseId }}
            aria-current={current === "assets" ? "page" : undefined}
            title="Assets: the showcase's pictures and clips"
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
              current === "assets"
                ? "border-primary/60 bg-primary/15 text-foreground"
                : "border-border text-foreground/70 hover:bg-secondary hover:text-foreground",
            )}
          >
            <Images className="size-4" />
            <span className="hidden @4xl/frame:inline">Assets</span>
          </Link>
          <StudioSettings />
        </div>
      </header>
      <div className={cn("flex w-full flex-1 flex-col @2xl/frame:flex-row", fill && "min-h-0")}>
        <nav
          aria-label="Showcase places"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            /* A phone: a bar along the bottom (last in the column). */
            "sticky bottom-0 z-40 order-last flex h-16 w-full shrink-0 items-stretch justify-around border-t border-border bg-background/80 px-2 backdrop-blur-md",
            /* Wider: the rail down the left, kept in view as the page scrolls. */
            "@2xl/frame:order-first @2xl/frame:h-auto @2xl/frame:w-[84px] @2xl/frame:flex-col @2xl/frame:items-center @2xl/frame:justify-start @2xl/frame:gap-1 @2xl/frame:overflow-y-auto @2xl/frame:border-r @2xl/frame:border-t-0 @2xl/frame:bg-background/40 @2xl/frame:px-0 @2xl/frame:py-3",
            fill
              ? "@2xl/frame:static"
              : "@2xl/frame:top-14 @2xl/frame:h-[calc(100dvh-3.5rem)] @2xl/frame:self-start",
          )}
        >
          {places.map((place, i) => {
            const divider = i > 0 && place.group !== places[i - 1]?.group && (
              <div
                aria-hidden
                className="my-3 w-px shrink-0 bg-border @2xl/frame:mx-auto @2xl/frame:my-2 @2xl/frame:h-px @2xl/frame:w-8"
              />
            );
            const here = place.key === current;
            const item = (
              <RailItem
                icon={place.icon}
                label={place.label}
                here={here}
                mark={marks ? markFor(marks, place.key) : null}
              />
            );
            const mark = marks ? markFor(marks, place.key) : null;
            const sceneId = mark && mark.count > 0 ? mark.sceneId : undefined;
            /* The Video item on the Video page goes to the scene in place. */
            if (place.key === "player" && here && sceneId && onStatusScene) {
              return (
                <div key={place.key} className="contents">
                  {divider}
                  <button
                    type="button"
                    aria-current="page"
                    title={mark?.tip}
                    className={itemClass(here)}
                    onClick={() => onStatusScene(sceneId)}
                  >
                    {item}
                  </button>
                </div>
              );
            }
            return (
              <div key={place.key} className="contents">
                {divider}
                <Link
                  to={place.to}
                  params={{ showcaseId }}
                  {...(sceneId && place.key === "script" ? { hash: slideAnchor(sceneId) } : {})}
                  {...(sceneId && place.key === "player" ? { search: { scene: sceneId } } : {})}
                  aria-current={here ? "page" : undefined}
                  title={mark?.tip}
                  className={itemClass(here)}
                >
                  {item}
                </Link>
              </div>
            );
          })}
        </nav>
        <main className={cn("min-w-0 flex-1", fill && "min-h-0", className)}>{children}</main>
      </div>
    </div>
  );
}

export type FrameFormat = {
  view: PlayerView;
  onView: (view: PlayerView) => void;
  /** The scrubber's moment, for This frame as PNG. */
  atMs: number;
  safeArea: boolean;
};

/* The format menu and Export on a page that isn't the player: the
 * format is the showcase's own (meta.view), and picking another saves it
 * there, so Cover and Share switch to its destination. */
function OwnFormat({ showcaseId }: { showcaseId: string }) {
  const showcase = useShowcase(showcaseId);
  const canEdit = useCanEditScenes();
  const saved = showcase?.view ?? "tiktok";
  /* Shown at once; the saved value catches up when the file is re-read. */
  const [view, setView] = useState<PlayerView>(saved);
  useEffect(() => setView(saved), [saved]);
  if (!showcase) return null;
  return (
    <>
      <FormatMenu
        view={view}
        onView={(next) => {
          setView(next);
          saveFormat(showcase, next, canEdit);
        }}
      />
      <ExportButton showcaseId={showcaseId} view={view} side="bottom" />
    </>
  );
}

function markFor(
  marks: ReturnType<typeof railMarks>,
  key: (typeof PLACES)[number]["key"],
): RailMark | null {
  if (key === "script") return marks.script;
  if (key === "player") return marks.player;
  if (key === "cover") return marks.cover;
  if (key === "share") return marks.share;
  return null;
}

const itemClass = (here: boolean) =>
  cn(
    "my-1.5 flex min-w-14 flex-col items-center justify-center gap-1 rounded-lg px-1.5 text-[0.7rem] leading-none transition-colors",
    "@2xl/frame:my-0 @2xl/frame:h-14 @2xl/frame:w-[72px] @2xl/frame:shrink-0",
    here
      ? "bg-primary/15 font-medium text-foreground"
      : "text-foreground/60 hover:bg-secondary hover:text-foreground",
  );

/* An icon with its label under it, and the item's mark at the icon's
 * top right: a count when something is left, else the state. */
function RailItem({
  icon: Icon,
  label,
  here,
  mark,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  here: boolean;
  mark: RailMark | null;
}) {
  return (
    <>
      <span className="relative">
        <Icon className={cn("size-5", here && "text-primary")} />
        {mark && (
          <span className="absolute -right-2.5 -top-1.5">
            {mark.count > 0 ? (
              <span
                className={cn(
                  "grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums",
                  mark.state === "warn"
                    ? "bg-amber-400 text-background"
                    : "border border-foreground/50 bg-background text-foreground",
                )}
              >
                {mark.count}
              </span>
            ) : (
              <span className="block rounded-full bg-background">
                {/* The plain ring is too faint over the rail: brighter here. */}
                <StateIcon
                  state={mark.state}
                  className={mark.state === "todo" ? "border-foreground/60" : undefined}
                />
              </span>
            )}
          </span>
        )}
      </span>
      <span>{label}</span>
    </>
  );
}
