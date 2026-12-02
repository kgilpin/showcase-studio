/* Which page a showcase opens on from the library.
 *
 *   you've had it open on this machine ──► the page you were on last
 *   never opened here, slides to write ──► Script (a new showcase or
 *                                          an outline: nothing to watch yet)
 *   never opened here, otherwise ───────► Video
 *
 * A link that names a page (Claude's, a rail item's) goes where it
 * points; this is only for the library's cards. The page is kept on
 * this machine (localStorage), not in showcase.yaml: where you were is
 * yours, not the video's, and it shouldn't make a commit. */
import { useEffect, useState } from "react";

export type ShowcasePage = "player" | "script" | "cover" | "assets" | "share";

export const PAGE_PATHS = {
  player: "/showcase/$showcaseId",
  script: "/showcase/$showcaseId/script",
  cover: "/showcase/$showcaseId/cover",
  assets: "/showcase/$showcaseId/assets",
  share: "/showcase/$showcaseId/share",
} as const;

const key = (showcaseId: string) => `showcase-studio:last-page:${showcaseId}`;

export function rememberPage(showcaseId: string, page: ShowcasePage): void {
  try {
    localStorage.setItem(key(showcaseId), page);
  } catch {
    /* Storage can be off (a private window): then every card opens by
     * the rule for a first visit. */
  }
}

function lastPage(showcaseId: string): ShowcasePage | null {
  try {
    const page = localStorage.getItem(key(showcaseId));
    return page && page in PAGE_PATHS ? (page as ShowcasePage) : null;
  } catch {
    return null;
  }
}

/** The page a library card opens. `toWrite` is true while a slide still
 *  needs captions. Video until the page has loaded, so the server's
 *  render and the page's first render agree. */
export function useOpeningPage(showcaseId: string, toWrite: boolean): ShowcasePage {
  const [page, setPage] = useState<ShowcasePage>("player");
  useEffect(() => {
    setPage(lastPage(showcaseId) ?? (toWrite ? "script" : "player"));
  }, [showcaseId, toWrite]);
  return page;
}
