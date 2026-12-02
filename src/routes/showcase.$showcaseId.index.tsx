import { createFileRoute } from "@tanstack/react-router";
import { useShowcase } from "@/content/showcases";
import { ShowcasePlayer } from "@/components/showcase/ShowcasePlayer";
import { playerView, type PlayerView } from "@/lib/export-kinds.mjs";

/* The player. `?view=tiktok|screens|embed` opens it in that view — for a
 * link, or the URL studio_start hands Claude — and wins over the
 * showcase's own meta.view. `?scene=<id>` opens it on that scene: the
 * Video item on the rail links to a scene with a problem this way. Anything
 * else is ignored. */
export const Route = createFileRoute("/showcase/$showcaseId/")({
  validateSearch: (search: Record<string, unknown>): { view?: PlayerView; scene?: string } => {
    const view = playerView(search["view"]);
    const scene = typeof search["scene"] === "string" ? search["scene"] : undefined;
    return { ...(view ? { view } : {}), ...(scene ? { scene } : {}) };
  },
  component: PlayerScreen,
});

function PlayerScreen() {
  const { showcaseId } = Route.useParams();
  const { view, scene } = Route.useSearch();
  /* Subscribed, not just read: in-app edits rebuild the showcase in
   * place and this screen must re-render without a page reload. */
  const showcase = useShowcase(showcaseId);
  if (!showcase) return null; // the layout route renders the not-found message
  return <ShowcasePlayer showcase={showcase} initialView={view} initialScene={scene} />;
}
