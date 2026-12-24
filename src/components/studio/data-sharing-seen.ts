/* Whether this browser has seen the first-run notice about data sharing
 * (DataSharingNotice). Kept in localStorage, like the last page a
 * showcase was on (src/lib/last-page.ts): it's this computer's, not the
 * library's, and it mustn't make a commit. */
const SEEN_KEY = "showcase-studio:data-sharing-notice-seen";

export function noticeSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) != null;
  } catch {
    /* Storage off (a private window): don't nag on every page. */
    return true;
  }
}

export function markNoticeSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, new Date().toISOString());
  } catch {
    /* nothing to keep it in */
  }
}
