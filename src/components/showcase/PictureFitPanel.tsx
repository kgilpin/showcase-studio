/* The Picture fit panel: how this scene's picture fills the 9:16 TikTok
 * frame. It opens from the player's edit menu (✎ ▾ → Picture fit), as a
 * popover over the stage like the Style panel, anchored to that menu.
 * The menu offers it only in TikTok view, on a scene whose picture fills
 * the frame (usesTikTokFit); Change picture… is a plain item in the same
 * menu.
 *
 *   Scene 3 picture
 *   ┌───────────────────────────────────┐
 *   │ PICTURE  [Fill|Fit]               │  media.tiktok.fit
 *   │ FOCUS    [Top|Center|Bottom]      │  media.tiktok.focus (Fill only)
 *   │ BANDS    [Blur|Color]             │  media.tiktok.bands (Fit only)
 *   │ ↺ Use the showcase's fit          │  removes the scene's own setting
 *   └───────────────────────────────────┘
 *
 * The controls edit the scene's media.tiktok (src/content/tiktok-fit.ts)
 * through commitEdit, so they undo with Cmd/Ctrl+Z like any other edit. */
import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { commitEdit } from "@/lib/edits";
import type { Scene, Showcase } from "@/content/showcases";
import { hasBands, usesTikTokFit, type TikTokFitSpec } from "@/content/tiktok-fit";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

export function PictureFitPanel({
  showcase,
  scene,
  sceneNumber,
  open,
  onOpenChange,
  children,
}: {
  showcase: Showcase;
  scene: Scene;
  /** 1-based, for the panel's label. */
  sceneNumber: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the panel is anchored to: the edit menu's button. */
  children: ReactNode;
}) {
  const media = scene.media;
  const picture = media.kind === "image" || media.kind === "video";
  const fit = picture && usesTikTokFit(scene) ? media.tiktok : undefined;
  const own = picture ? media.tiktokOwn : undefined;
  /* Each click writes the scene's own setting: what it had, plus the
   * one field changed. */
  const set = (change: TikTokFitSpec) =>
    void commitEdit(showcase.id, scene.id, {
      field: "media.tiktok",
      value: { ...own, ...change },
    });

  return (
    <Popover open={open && fit !== undefined} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        aria-label={`Scene ${sceneNumber} picture fit`}
        className="w-80 rounded-2xl p-4 text-xs text-muted-foreground"
        /* Keys pressed here (Space, arrows) must not reach the player's
         * shortcuts on window. */
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        /* Like the Style panel: the menu that opens it closes as it
         * opens, and the focus it leaves behind must not close this. */
        onFocusOutside={(e) => e.preventDefault()}
      >
        {fit && (
          <>
            <p
              className="text-sm font-medium text-foreground"
              title={`${scene.id} in showcase.yaml`}
            >
              Scene {sceneNumber} picture
            </p>
            <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5">
              <Choice
                label="Picture"
                value={fit.fit}
                options={[
                  ["fill", "Fill", "Fill the frame and crop what sticks out"],
                  ["fit", "Fit", "Show the whole picture, with bands where it doesn't reach"],
                ]}
                onPick={(value) => set({ fit: value })}
              />
              {fit.fit === "fill" && (
                <Choice
                  label="Focus"
                  value={fit.focus}
                  options={[
                    ["top", "Top", "Keep the top of the picture"],
                    ["center", "Center", "Keep the middle of the picture"],
                    ["bottom", "Bottom", "Keep the bottom of the picture"],
                    /* A percentage set in showcase.yaml shows as its own choice. */
                    ...(fit.focus.endsWith("%")
                      ? ([[fit.focus, fit.focus, "Set in showcase.yaml"]] as const)
                      : []),
                  ]}
                  onPick={(value) => set({ focus: value })}
                />
              )}
              {hasBands(fit) && (
                <Choice
                  label="Bands"
                  value={fit.bands}
                  options={[
                    ["blur", "Blur", "Fill the bands with a blurred copy of the picture"],
                    ["color", "Color", "Leave the bands the stage background"],
                  ]}
                  onPick={(value) => set({ bands: value })}
                />
              )}
            </div>
            <p className="mt-3 flex items-center gap-1 text-[11px] text-support">
              {own ? (
                <>
                  This scene's own fit
                  <button
                    type="button"
                    aria-label="Reset this scene's TikTok fit"
                    title="Reset: follow the showcase's TikTok fit (meta.tiktok) again"
                    onClick={() =>
                      void commitEdit(showcase.id, scene.id, { field: "media.tiktok", value: null })
                    }
                    className="rounded-full p-1 transition-colors hover:text-foreground"
                  >
                    <RotateCcw className="size-3" />
                  </button>
                </>
              ) : (
                "The showcase's fit"
              )}
            </p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** A labeled segmented control, as two cells of the panel's grid. */
function Choice<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: readonly (readonly [T, string, string])[];
  onPick: (value: T) => void;
}) {
  return (
    <>
      <span className="uppercase tracking-[0.2em] text-support">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="flex rounded-full border border-border bg-background/40 p-1"
      >
        {options.map(([key, text, title]) => (
          <button
            key={key}
            type="button"
            title={title}
            aria-pressed={value === key}
            onClick={() => value !== key && onPick(key)}
            className={cn(
              "flex-1 rounded-full px-2 py-1 transition-colors",
              value === key ? "bg-secondary text-foreground" : "text-support hover:text-foreground",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </>
  );
}
