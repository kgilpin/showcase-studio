/* A showcase's status on the page: what's done and what's left
 * (src/content/status-rules.mjs), for the marks on the rail, the scene dots,
 * the Checks card and the Script page.
 *
 *   the loaded showcase ── contentFacts ─┐
 *                                         ├─ showcaseStatus ─→ the page
 *   the studio ── fetchStatusFacts ──────┘
 *
 * The page's half comes from the showcase it already has, so an edit
 * shows at once. The server's half is fetched again whenever it may have
 * changed (onStatusMayChange), a few at a time: an export sends a stream
 * of progress events. A running build shows from the build job itself,
 * without waiting for the next fetch. Without a studio there is no
 * status: the hook returns null. */
import { useEffect, useMemo, useState } from "react";
import { showcaseLevelWarnings, type Showcase } from "@/content/showcases";
import {
  contentFacts,
  showcaseStatus,
  type ServerStatusFacts,
  type ShowcaseStatus,
} from "@/content/status-rules.mjs";
import { useCanEditScenes } from "./edits";
import { fetchStatusFacts, onStatusMayChange, useBuildJob } from "./studio";

const REFETCH_AFTER_MS = 400;

/** The Script page's anchor for a slide: the rail's Script item links a
 *  slide left to write to /script#slide-<id>. */
export const slideAnchor = (sceneId: string) => `slide-${sceneId}`;

export function useShowcaseStatus(showcase: Showcase | null | undefined): ShowcaseStatus | null {
  const inStudio = useCanEditScenes();
  const [server, setServer] = useState<ServerStatusFacts | null>(null);
  const job = useBuildJob();
  const id = showcase?.id;

  useEffect(() => {
    if (!inStudio || !id) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fetchNow = () => {
      void fetchStatusFacts(id).then((facts) => {
        if (live && facts) setServer(facts);
      });
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(fetchNow, REFETCH_AFTER_MS);
    };
    fetchNow();
    const off = onStatusMayChange(later);
    window.addEventListener("focus", later);
    return () => {
      live = false;
      clearTimeout(timer);
      off();
      window.removeEventListener("focus", later);
    };
  }, [inStudio, id]);

  const building = job?.status === "running" && job.showcaseId === id;
  return useMemo(() => {
    if (!inStudio || !server || !showcase) return null;
    const content = contentFacts(showcase, showcaseLevelWarnings(showcase.id));
    return showcaseStatus(content, { ...server, building: server.building || building });
  }, [inStudio, server, showcase, building]);
}
