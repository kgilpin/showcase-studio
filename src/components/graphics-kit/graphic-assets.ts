/* How a graphics kit Picture (index.tsx) finds an asset by key. The
 * loader (src/content/showcases.ts) wraps every graphic it resolves with
 * withGraphicAssets, so the parts inside know their showcase's assets. */
import { createContext, createElement, useContext, type ComponentType } from "react";

/** Turns an asset key into its URL, or undefined when there's no such
 *  asset. The loader provides one for each showcase. */
export type AssetResolver = (key: string) => string | undefined;

const GraphicAssets = createContext<AssetResolver>(() => undefined);

/** Gives the parts inside it the showcase's assets. */
export const GraphicAssetsProvider = GraphicAssets.Provider;

const wrapped = new WeakMap<ComponentType, Map<string, ComponentType>>();

/** `Graphic`, drawn with the assets of the showcase `showcaseId`. The
 *  same graphic and showcase give the same component each time, so a
 *  re-read of the showcase doesn't remount the graphic. */
export function withGraphicAssets(
  Graphic: ComponentType,
  showcaseId: string,
  resolve: AssetResolver,
): ComponentType {
  let byShowcase = wrapped.get(Graphic);
  if (!byShowcase) wrapped.set(Graphic, (byShowcase = new Map()));
  const known = byShowcase.get(showcaseId);
  if (known) return known;
  function GraphicWithAssets() {
    return createElement(GraphicAssetsProvider, { value: resolve }, createElement(Graphic));
  }
  byShowcase.set(showcaseId, GraphicWithAssets);
  return GraphicWithAssets;
}

/** The current showcase's asset lookup. */
export function useAssetUrl(): AssetResolver {
  return useContext(GraphicAssets);
}
