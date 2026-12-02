import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, ImagePlus, Plus, Trash2 } from "lucide-react";
import {
  coverFor,
  getShowcase,
  showcaseGraphicKeys,
  useShowcase,
  type Showcase,
} from "@/content/showcases";
import {
  COVER_ANCHORS,
  COVER_DESTINATIONS,
  COVER_FADES,
  COVER_LAYOUTS,
  COVER_SPLIT_TEXT_WIDTH,
  COVER_TEXT_POSITIONS,
  COVER_TEXT_SIZES,
  GRAPHIC_SIZE,
  isLandscapeCover,
  resolveCover,
  type CoverAnchor,
  type CoverDestination,
  type CoverFocus,
  type CoverField,
  type CoverGraphic,
} from "@/content/cover-rules.mjs";
import { commitEdit, useCanEditScenes, useEditShortcuts } from "@/lib/edits";
import { cn } from "@/lib/utils";
import { CoverFit, CoverView } from "@/components/cover/CoverView";
import { CoverPicturePicker } from "@/components/cover/CoverPicturePicker";
import { useCover } from "@/components/cover/use-cover";
import { DiagnosticsTray } from "@/components/showcase/DiagnosticsTray";
import { ShowcaseFrame } from "@/components/showcase/ShowcaseFrame";
import { useShowcaseStatus } from "@/lib/showcase-status";

/* The Cover page: the showcase's cover image (cover.yaml, see
 * src/content/cover-rules.mjs), with a switch for which destination's
 * cover is shown — All (the default every destination starts from),
 * TikTok, Instagram, Shorts, and YouTube (the regular video's 16:9
 * thumbnail, drawn in its own shape).
 *
 *   ┌──────────────────────────────┬────────────────────────────┐
 *   │ All · TikTok · Insta… · YT   │ Layout  [fade][band][split]│
 *   │        ┌─────────┐           │ Picture  key  [Change]     │
 *   │        │  cover  │           │ Focus / Fade / Text / Size │
 *   │        └─────────┘           │ Graphics  + Add            │
 *   │ ☑ Safe area [Save … cover]   │                            │
 *   └──────────────────────────────┴────────────────────────────┘
 *
 * The row under the cover holds how the preview is shown and saving it;
 * the panel holds only the cover's own settings. Its Safe area switch,
 * named like the player's, shades what the platform covers: the profile
 * grid's crop at 9:16, the video length on YouTube's thumbnail.
 *
 * In a studio the cover is edited here: click the headline to
 * type, the picture to choose another, and the panel for the rest. With
 * All chosen an edit changes the default; with one destination chosen it
 * goes into that destination's own block, and a field it sets shows a dot
 * and "Use default". Cmd/Ctrl+Z undoes, with the showcase's other edits.
 * Without a studio the page only shows the cover. No cover.yaml yet: the
 * page offers to make one. */
export const Route = createFileRoute("/showcase/$showcaseId/cover/")({
  head: ({ params }) => {
    const showcase = getShowcase(params.showcaseId);
    return { meta: [{ title: showcase ? `Cover — ${showcase.title}` : "Cover" }] };
  },
  component: CoverScreen,
});

type Choice = "all" | CoverDestination;

const DESTINATION_IDS = Object.keys(COVER_DESTINATIONS) as CoverDestination[];

const LAYOUT_LABELS = { fade: "Fade", band: "Band", split: "Split" } as const;
const SIZE_LABELS = { s: "S", m: "M", l: "L" } as const;

/** The Focus choices for a picture the crop cuts top and bottom (tall)
 *  or at the sides (wide). */
const FOCUS_CHOICES: Record<"tall" | "wide", CoverFocus[]> = {
  tall: ["top", "center", "bottom"],
  wide: ["left", "center", "right"],
};

function CoverScreen() {
  const { showcaseId } = Route.useParams();
  const showcase = useShowcase(showcaseId);
  const canEdit = useCanEditScenes();
  useEditShortcuts(showcaseId);
  /* It opens on the cover the showcase's format is posted with: a 4:3
   * showcase (meta.view embed) on the regular YouTube video's 16:9
   * cover; a 9:16 one on "All", whose default is the 9:16 cover. */
  const [choice, setChoice] = useState<Choice>(() =>
    showcase?.view === "embed" ? "youtube43" : "all",
  );
  /* A new format from the top bar's menu moves it to that destination. */
  const format = showcase?.view;
  const firstFormat = useRef(format);
  useEffect(() => {
    if (format === firstFormat.current) return;
    firstFormat.current = format;
    setChoice(format === "embed" ? "youtube43" : "all");
  }, [format]);
  const [marks, setMarks] = useState(true);
  const [picking, setPicking] = useState(false);
  const destination = choice === "all" ? undefined : choice;
  const { cover, pictureRatio } = useCover(showcase, destination);
  const status = useShowcaseStatus(showcase);
  if (!showcase) return null; // the layout route renders the not-found message

  return (
    <ShowcaseFrame
      showcaseId={showcaseId}
      title={showcase.title}
      current="cover"
      fill
      status={status}
    >
      {/* The bottom padding clears the diagnostics strip along the
       * window's bottom edge, so the row under the cover stays in view. */}
      <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto p-6 pb-12 @4xl/frame:flex-row @4xl/frame:overflow-hidden">
        {cover ? (
          <>
            {/* Narrow, the cover sits above the panel at a fixed height
             * and the page scrolls; wide, it takes the height beside it. */}
            <div className="flex shrink-0 flex-col items-center gap-4 @4xl/frame:min-h-0 @4xl/frame:flex-1 @4xl/frame:shrink">
              <DestinationSwitch showcase={showcase} choice={choice} onChoose={setChoice} />
              <CoverFit
                frame={cover.frame}
                className="h-[70vh] w-full @4xl/frame:h-auto @4xl/frame:min-h-0 @4xl/frame:flex-1"
              >
                <CoverView
                  cover={cover}
                  marks={marks}
                  className="w-full rounded-2xl border border-border shadow-2xl"
                  edit={
                    canEdit
                      ? {
                          onHeadline: (value) =>
                            editCover(showcase, destination, "headline", value),
                          onPickPicture: () => setPicking(true),
                        }
                      : undefined
                  }
                />
              </CoverFit>
              <CoverActions
                showcase={showcase}
                destination={destination}
                canSave={canEdit}
                marks={marks}
                onMarks={setMarks}
              />
            </div>
            <CoverPanel
              showcase={showcase}
              destination={destination}
              pictureRatio={pictureRatio}
              canEdit={canEdit}
              onPickPicture={() => setPicking(true)}
            />
          </>
        ) : (
          <NoCover showcase={showcase} canEdit={canEdit} onMade={() => setPicking(true)} />
        )}
      </div>
      {picking && cover && (
        <CoverPicturePicker
          showcase={showcase}
          title={
            destination
              ? `Cover picture for ${COVER_DESTINATIONS[destination].label}`
              : "Cover picture"
          }
          current={cover.picture}
          hint={
            isLandscapeCover(destination)
              ? "The thumbnail is 16:9: a landscape picture fills it. A tall one, such as a phone frame, goes beside the text in the split layout."
              : undefined
          }
          onClose={() => setPicking(false)}
          onPick={(key) => editCover(showcase, destination, "picture", key)}
        />
      )}
      <div className="fixed inset-x-0 bottom-0">
        <DiagnosticsTray />
      </div>
    </ShowcaseFrame>
  );
}

/** The picture's shape against the box it fills: "tall" (cropped top
 *  and bottom), "wide" (cropped at the sides) or "fits" (not cropped).
 *  The box is the frame, or the 16:9 split layout's picture half; the
 *  9:16 split shows the picture whole, so nothing is cropped. Undefined
 *  until the picture has loaded, or with no picture. */
function pictureShape(
  pictureRatio: number | undefined,
  frame: { width: number; height: number },
  layout: string,
): "tall" | "wide" | "fits" | undefined {
  if (pictureRatio === undefined) return undefined;
  const landscape = frame.width > frame.height;
  if (layout === "split" && !landscape) return "fits";
  const boxRatio =
    (frame.width / frame.height) * (layout === "split" ? 1 - COVER_SPLIT_TEXT_WIDTH / 100 : 1);
  if (Math.abs(pictureRatio - boxRatio) < 0.01) return "fits";
  return pictureRatio < boxRatio ? "tall" : "wide";
}

function editCover(
  showcase: Showcase,
  destination: CoverDestination | undefined,
  name: CoverField,
  value: unknown,
) {
  void commitEdit(showcase.id, "", { field: "cover", destination, name, value });
}

/** No cover.yaml yet. In a studio: one button, which starts the cover
 *  with the showcase's title as its headline and opens the picture
 *  picker, so the first thing to do is choose its picture. */
function NoCover({
  showcase,
  canEdit,
  onMade,
}: {
  showcase: Showcase;
  canEdit: boolean;
  onMade: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="font-display text-3xl tracking-tight text-foreground">No cover yet</p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        A cover is the still image TikTok, Instagram and YouTube Shorts show before the video plays,
        and the regular YouTube video&apos;s 16:9 thumbnail: a picture with a headline, and graphics
        if you like. Without one, each platform picks a frame of the video.
      </p>
      {canEdit && (
        <button
          type="button"
          onClick={() => {
            void (async () => {
              const made = await commitEdit(showcase.id, "", {
                field: "cover",
                name: "headline",
                value: showcase.title,
              });
              if (made) onMade();
            })();
          }}
          className="mt-2 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="size-4" />
          Make a cover
        </button>
      )}
    </div>
  );
}

function DestinationSwitch({
  showcase,
  choice,
  onChoose,
}: {
  showcase: Showcase;
  choice: Choice;
  onChoose: (choice: Choice) => void;
}) {
  const choices: { id: Choice; label: string; changed: boolean }[] = [
    { id: "all", label: "All", changed: false },
    ...DESTINATION_IDS.map((id) => ({
      id,
      label: COVER_DESTINATIONS[id].label,
      changed: resolveCover(showcase.coverDoc, id).overridden.length > 0,
    })),
  ];
  return (
    <div
      role="tablist"
      aria-label="Which destination's cover"
      className="flex shrink-0 rounded-full border border-border bg-background/60 p-1 text-sm"
    >
      {choices.map(({ id, label, changed }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={choice === id}
          onClick={() => onChoose(id)}
          title={changed ? `${label} has changes of its own` : undefined}
          className={cn(
            "relative rounded-full px-3.5 py-1.5 transition-colors",
            choice === id
              ? "bg-primary/15 font-medium text-foreground"
              : "text-foreground/60 hover:text-foreground",
          )}
        >
          {label}
          {changed && (
            <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" />
          )}
        </button>
      ))}
    </div>
  );
}

function CoverPanel({
  showcase,
  destination,
  pictureRatio,
  canEdit,
  onPickPicture,
}: {
  showcase: Showcase;
  destination: CoverDestination | undefined;
  pictureRatio: number | undefined;
  canEdit: boolean;
  onPickPicture: () => void;
}) {
  const fields = resolveCover(showcase.coverDoc, destination, { pictureRatio });
  const preview = coverFor(showcase, destination, pictureRatio);
  const pictureUrl = preview?.pictureUrl;
  const landscape = isLandscapeCover(destination);
  /* Focus only matters when the crop cuts something off: a picture
   * taller or wider than the box it fills. */
  const shape = pictureShape(
    pictureRatio,
    preview?.frame ?? { width: 9, height: 16 },
    fields.layout,
  );
  const focusChoices: CoverFocus[] | undefined =
    !shape || shape === "fits" ? undefined : FOCUS_CHOICES[shape];
  const set = (name: CoverField, value: unknown) => editCover(showcase, destination, name, value);
  const reset = (name: CoverField) =>
    destination && fields.overridden.includes(name) ? () => set(name, null) : undefined;
  const graphicKeys = showcaseGraphicKeys(showcase.id);
  const setGraphics = (graphics: CoverGraphic[]) => set("graphics", graphics);

  return (
    <aside className="mx-auto flex w-full max-w-md shrink-0 flex-col gap-5 @4xl/frame:mx-0 @4xl/frame:w-80 @4xl/frame:overflow-y-auto">
      <Row label="Layout" overridden={reset("layout")}>
        {/* Small previews at any width: three thumbnails, not posters. */}
        <div className="grid max-w-[16rem] grid-cols-3 gap-2">
          {COVER_LAYOUTS.map((layout) => {
            return (
              <button
                key={layout}
                type="button"
                disabled={!canEdit}
                aria-pressed={fields.layout === layout}
                onClick={() => fields.layout !== layout && set("layout", layout)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg border p-1.5 text-xs transition-colors disabled:cursor-default",
                  fields.layout === layout
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border text-foreground/60 enabled:hover:border-foreground/40",
                )}
              >
                {preview && (
                  <CoverView
                    cover={{ ...preview, layout, graphics: [] }}
                    className="pointer-events-none w-full rounded"
                  />
                )}
                {LAYOUT_LABELS[layout]}
              </button>
            );
          })}
        </div>
      </Row>

      <Row label="Picture" overridden={reset("picture")}>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-background",
              landscape ? "h-9 w-16" : "h-16 w-9",
            )}
          >
            {pictureUrl ? (
              <img src={pictureUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="size-3.5 text-support" />
            )}
          </div>
          <span className="min-w-0 flex-1 truncate text-xs text-support">
            {fields.picture ?? "No picture yet"}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={onPickPicture}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-foreground/80 transition-colors hover:text-foreground"
            >
              <ImagePlus className="size-3.5" />
              {fields.picture ? "Change" : "Choose"}
            </button>
          )}
        </div>
      </Row>

      {focusChoices && (
        <Row label="Focus" overridden={reset("focus")}>
          <Segments
            values={focusChoices}
            current={focusChoices.includes(fields.focus) ? fields.focus : "center"}
            disabled={!canEdit}
            onChoose={(value) => set("focus", value)}
          />
        </Row>
      )}

      {fields.layout === "fade" && (
        <Row label="Fade" overridden={reset("fade")}>
          <Segments
            values={COVER_FADES}
            current={fields.fade}
            disabled={!canEdit}
            onChoose={(value) => set("fade", value)}
          />
        </Row>
      )}

      <Row label="Text" overridden={reset("textPosition")}>
        <Segments
          values={COVER_TEXT_POSITIONS}
          current={fields.textPosition}
          disabled={!canEdit}
          onChoose={(value) => set("textPosition", value)}
        />
      </Row>

      <Row label="Text size" overridden={reset("textSize")}>
        <Segments
          values={COVER_TEXT_SIZES}
          labels={SIZE_LABELS}
          current={fields.textSize}
          disabled={!canEdit}
          onChoose={(value) => set("textSize", value)}
        />
      </Row>

      <Row label="Graphics" overridden={reset("graphics")}>
        <div className="flex flex-col gap-2">
          {fields.graphics.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {graphicKeys.length === 0
                ? "This showcase has no graphics yet. Ask Claude to draw one for the cover."
                : "None on the cover."}
            </p>
          )}
          {fields.graphics.map((item, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate font-mono text-support">{item.graphic}</span>
              <select
                aria-label={`Where ${item.graphic} sits`}
                disabled={!canEdit}
                value={item.at}
                onChange={(event) =>
                  setGraphics(
                    fields.graphics.map((g, j) =>
                      j === i ? { ...g, at: event.target.value as CoverAnchor } : g,
                    ),
                  )
                }
                className="rounded-md border border-border bg-background px-1.5 py-1"
              >
                {COVER_ANCHORS.map((anchor) => (
                  <option key={anchor} value={anchor}>
                    {anchor}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label={`${item.graphic} size, percent of the width`}
                title="Size, in percent of the cover's width"
                disabled={!canEdit}
                min={GRAPHIC_SIZE.min}
                max={GRAPHIC_SIZE.max}
                step={5}
                defaultValue={item.size}
                key={`${i}-${item.size}`}
                onBlur={(event) => {
                  const size = Math.round(Number(event.target.value));
                  if (size !== item.size && size >= GRAPHIC_SIZE.min && size <= GRAPHIC_SIZE.max) {
                    setGraphics(fields.graphics.map((g, j) => (j === i ? { ...g, size } : g)));
                  }
                }}
                className="w-14 rounded-md border border-border bg-background px-1.5 py-1"
              />
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remove ${item.graphic}`}
                  title="Remove"
                  onClick={() => setGraphics(fields.graphics.filter((_, j) => j !== i))}
                  className="rounded-full p-1 text-support transition-colors hover:text-foreground"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
          {canEdit && graphicKeys.length > 0 && (
            <select
              aria-label="Add a graphic"
              value=""
              onChange={(event) => {
                if (!event.target.value) return;
                setGraphics([
                  ...fields.graphics,
                  { graphic: event.target.value, at: "center", size: GRAPHIC_SIZE.default },
                ]);
              }}
              className="rounded-md border border-dashed border-border bg-background px-2 py-1.5 text-xs text-foreground/70"
            >
              <option value="">+ Add graphic…</option>
              {graphicKeys.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
          )}
        </div>
      </Row>
    </aside>
  );
}

/** The row under the cover: how the preview is shown (the grid crop, or
 *  YouTube's video length), and saving the cover — the destination
 *  chosen above it — as an image.
 *  Like the rows under the player's stage, it stays with what it acts on;
 *  the panel beside it holds only the cover's own settings. */
function CoverActions({
  showcase,
  destination,
  canSave,
  marks,
  onMarks,
}: {
  showcase: Showcase;
  destination: CoverDestination | undefined;
  canSave: boolean;
  marks: boolean;
  onMarks: (on: boolean) => void;
}) {
  const landscape = isLandscapeCover(destination);
  return (
    <div className="flex w-full max-w-md shrink-0 flex-wrap items-center justify-center gap-x-5 gap-y-2">
      <label
        className="flex items-center gap-2 text-sm text-foreground/80"
        title={
          landscape
            ? "Shade the corner where YouTube shows the video's length"
            : "Shade the top and bottom that TikTok's and Instagram's profile grids cut off"
        }
      >
        <input
          type="checkbox"
          checked={marks}
          onChange={(event) => onMarks(event.target.checked)}
        />
        Safe area
      </label>
      {canSave && (
        <a
          href={`/studio/api/cover?showcase=${encodeURIComponent(showcase.id)}${destination ? `&destination=${destination}` : ""}`}
          download
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Download className="size-4" />
          {destination === "youtube43"
            ? "Save YouTube thumbnail"
            : destination
              ? `Save ${COVER_DESTINATIONS[destination].label} cover`
              : "Save cover image"}
        </a>
      )}
    </div>
  );
}

function Row({
  label,
  overridden,
  children,
}: {
  label: string;
  /** Set when the chosen destination has its own value: clears it. */
  overridden?: (() => void) | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
        {label}
        {overridden && (
          <>
            <span
              aria-label="Changed for this destination"
              className="size-1.5 rounded-full bg-primary"
            />
            <button
              type="button"
              onClick={overridden}
              className="ml-auto text-[0.7rem] normal-case tracking-normal text-primary hover:underline"
            >
              Use default
            </button>
          </>
        )}
      </div>
      {children}
    </div>
  );
}

function Segments<T extends string>({
  values,
  labels,
  current,
  disabled,
  onChoose,
}: {
  values: readonly T[];
  labels?: Record<T, string>;
  current: T;
  disabled: boolean;
  onChoose: (value: T) => void;
}) {
  return (
    <div className="flex rounded-lg border border-border p-0.5 text-xs">
      {values.map((value) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          aria-pressed={current === value}
          onClick={() => current !== value && onChoose(value)}
          className={cn(
            "flex-1 rounded-md px-2 py-1 capitalize transition-colors disabled:cursor-default",
            current === value
              ? "bg-primary/15 font-medium text-foreground"
              : "text-foreground/60 enabled:hover:text-foreground",
          )}
        >
          {labels?.[value] ?? value}
        </button>
      ))}
    </div>
  );
}
