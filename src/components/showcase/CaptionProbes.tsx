import { cn } from "@/lib/utils";
import type { Scene } from "@/content/showcases";
import type { CaptionPreset } from "@/content/caption-position-rules.mjs";
import { captionPlacement } from "./caption-placement";
import { CAPTION_PROBE_ATTRIBUTE, overlayLines } from "./caption-safe-area";

/** An invisible copy of each line the scene can show over its media,
 *  laid out exactly as the view lays out the caption it is showing (the
 *  same classes and placement). A graphic measures itself against them
 *  (caption-safe-area.ts), so it knows the space every caption of the
 *  scene takes, not only the one on screen now. */
export function CaptionProbes({
  scene,
  className,
  presets,
  textClass,
}: {
  scene: Scene;
  /** The caption box's classes, without its placement (its side margins). */
  className: string;
  /** The view's caption placements. */
  presets: Record<CaptionPreset, string>;
  /** The caption paragraph's classes. */
  textClass: string;
}) {
  /* Only a graphic reads them: a scene without one needs none. */
  const media = scene.media;
  if (media.kind !== "graphic" && !("overlay" in media && media.overlay)) return null;
  return (
    <>
      {overlayLines(scene).map(({ text, position }, index) => {
        const placement = captionPlacement(position, presets);
        return (
          <div
            key={index}
            aria-hidden
            {...{ [CAPTION_PROBE_ATTRIBUTE]: "" }}
            className={cn(
              "pointer-events-none invisible absolute text-center",
              className,
              placement.className,
            )}
            style={placement.style}
          >
            <p className={textClass}>
              <span className="caption-chip">{text}</span>
            </p>
          </div>
        );
      })}
    </>
  );
}
