/* The part of a graphic's box that no caption of its scene covers, as
 * four CSS variables on the graphic, in each view:
 *
 *   +---------------------------+  ┐ --safe-top (a caption at the top)
 *   |  .  .  .  .  .  .  .  .   |
 *   |  .   the safe box     .   |   inset: var(--safe-top) var(--safe-right)
 *   |  .  .  .  .  .  .  .  .   |          var(--safe-bottom) var(--safe-left)
 *   |  [ the longest caption  ] |  ┐ --safe-bottom
 *   +---------------------------+  ┘
 *
 * The view draws an invisible copy of each of the scene's captions where
 * it would show (CaptionProbes in SceneView and EmbedSceneView), so the
 * graphic is measured against every caption at once: the worst case for
 * the scene. Then the box doesn't move when the caption changes. A
 * caption whose middle is in the lower half of the box takes space from
 * the bottom; any other, from the top. In the TikTok view the box is also
 * kept clear of what TikTok draws over the video: the tabs and search at
 * the top, the description at the bottom, the like and share buttons at
 * the right, and what a tall phone cuts off at the left
 * (TikTokSafeArea.tsx). Any other view with no captions over the graphic
 * (App Screens, a 4:3 slide with captions beside it) gives zeros.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CaptionPosition, Scene } from "@/content/showcases";

/** A rectangle in page pixels, as getBoundingClientRect gives it. */
export type Rect = { left: number; top: number; right: number; bottom: number };

export type SafeInsets = { top: number; right: number; bottom: number; left: number };

/** What TikTok covers at each edge of its frame (TikTokSafeArea.tsx): top
 *  and bottom as a fraction of the height (tabs and search; username,
 *  description and sound), left and right of the width (a tall phone cuts
 *  off 5%; the like and share buttons take 16%). */
export const TIKTOK_COVERS: SafeInsets = { top: 0.13, right: 0.16, bottom: 0.25, left: 0.05 };

/** Insets of `box` that keep it clear of every rectangle in `captions`,
 *  and of what `covers` each edge of `stage` (fractions of its size) when
 *  given. In the rectangles' own units; never more than the box. */
export function captionSafeInsets(
  box: Rect,
  captions: Rect[],
  stage?: { rect: Rect; covers: SafeInsets },
): SafeInsets {
  const height = Math.max(0, box.bottom - box.top);
  const width = Math.max(0, box.right - box.left);
  let top = 0;
  let bottom = 0;
  const middle = (box.top + box.bottom) / 2;
  for (const caption of captions) {
    const overlaps =
      caption.bottom > box.top &&
      caption.top < box.bottom &&
      caption.right > box.left &&
      caption.left < box.right;
    if (!overlaps) continue;
    if ((caption.top + caption.bottom) / 2 >= middle) {
      bottom = Math.max(bottom, box.bottom - caption.top);
    } else {
      top = Math.max(top, caption.bottom - box.top);
    }
  }
  let left = 0;
  let right = 0;
  if (stage) {
    const { rect, covers } = stage;
    const stageWidth = rect.right - rect.left;
    const stageHeight = rect.bottom - rect.top;
    top = Math.max(top, rect.top + covers.top * stageHeight - box.top);
    bottom = Math.max(bottom, box.bottom - (rect.bottom - covers.bottom * stageHeight));
    left = Math.max(0, rect.left + covers.left * stageWidth - box.left);
    right = Math.max(0, box.right - (rect.right - covers.right * stageWidth));
  }
  const clamp = (value: number, most: number) => Math.min(Math.max(0, value), most);
  top = clamp(top, height);
  bottom = clamp(bottom, height - top);
  left = clamp(left, width);
  right = clamp(right, width - left);
  return { top, right, bottom, left };
}

/** The CSS variables for a set of insets, in pixels. */
export function safeAreaVariables(insets: SafeInsets): Record<string, string> {
  const px = (value: number) => `${Math.round(value * 10) / 10}px`;
  return {
    "--safe-top": px(insets.top),
    "--safe-right": px(insets.right),
    "--safe-bottom": px(insets.bottom),
    "--safe-left": px(insets.left),
  };
}

/** The lines a scene can show over its media, each once: every caption
 *  and the body, leaving out a line that repeats the title (the view
 *  never shows that one). */
export function overlayLines(
  scene: Pick<Scene, "captions" | "body" | "title">,
): { text: string; position: CaptionPosition | undefined }[] {
  const lines = [
    ...scene.captions.map(({ text, position }) => ({ text, position })),
    ...(scene.body ? [{ text: scene.body, position: undefined }] : []),
  ].filter(({ text }) => text && text !== scene.title);
  const seen = new Set<string>();
  return lines.filter(({ text, position }) => {
    const key = `${position ?? ""}\n${text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The attribute a view's stage carries, naming the view ("portrait",
 *  "tiktok", "embed"), so a graphic finds the captions drawn over it. */
export const CAPTION_STAGE_ATTRIBUTE = "data-caption-stage";
/** The attribute on each invisible caption copy (CaptionProbes). */
export const CAPTION_PROBE_ATTRIBUTE = "data-caption-probe";

/** Sets --safe-top, --safe-right, --safe-bottom and --safe-left on the
 *  element in `ref`, measured against the caption copies in its stage.
 *  Measures again after every render, when the element or a caption
 *  changes size, and when fonts load; writes only what changed. */
export function useCaptionSafeArea(ref: RefObject<HTMLElement | null>) {
  const last = useRef("");
  const observer = useRef<ResizeObserver | null>(null);
  const measureRef = useRef<() => void>(() => undefined);
  measureRef.current = () => {
    const element = ref.current;
    if (!element) return;
    observer.current?.observe(element);
    const stage = element.closest<HTMLElement>(`[${CAPTION_STAGE_ATTRIBUTE}]`);
    const probes = stage
      ? [...stage.querySelectorAll<HTMLElement>(`[${CAPTION_PROBE_ATTRIBUTE}]`)]
      : [];
    for (const probe of probes) observer.current?.observe(probe);
    const box = element.getBoundingClientRect();
    /* Page pixels to the element's own: a view drawn scaled down (the
     * player's stage fits the window) measures smaller than it lays out. */
    const scale = element.offsetWidth > 0 ? box.width / element.offsetWidth : 1;
    const insets = captionSafeInsets(
      box,
      probes.map((probe) => probe.getBoundingClientRect()),
      stage?.getAttribute(CAPTION_STAGE_ATTRIBUTE) === "tiktok"
        ? { rect: stage.getBoundingClientRect(), covers: TIKTOK_COVERS }
        : undefined,
    );
    const variables = safeAreaVariables({
      top: insets.top / scale,
      right: insets.right / scale,
      bottom: insets.bottom / scale,
      left: insets.left / scale,
    });
    const key = JSON.stringify(variables);
    if (key === last.current) return;
    last.current = key;
    for (const [name, value] of Object.entries(variables)) element.style.setProperty(name, value);
  };
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => measureRef.current();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(element);
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      observer.current?.disconnect();
      observer.current = null;
    };
  }, [ref]);
  useLayoutEffect(() => measureRef.current());
}
