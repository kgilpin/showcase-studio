/* The first-run notice on the free plan (docs/telemetry.md, section 5):
 * once per computer's browser, on any page but a capture page, it says
 * what the free plan shares, with Settings and OK.
 *
 *   free plan, never seen here ──► notice ──OK──────► seen
 *                                     └──Settings──► seen, and the gear's
 *                                                    panel opens (or the
 *                                                    Data sharing page, on
 *                                                    a page with no gear)
 *
 * "Seen" is kept in localStorage, like the last page a showcase was on
 * (src/lib/last-page.ts): it is this computer's, not the library's, and
 * it mustn't make a commit. A subscriber never sees it. Nothing shows
 * until the studio has said which plan this is. */
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { studio } from "@/lib/studio";
import { markNoticeSeen, noticeSeen } from "./data-sharing-seen";
import { isFreePlan, useDataSharing } from "./use-data-sharing";
import { FIRST_RUN } from "./data-sharing-text";
import { OPEN_SETTINGS } from "./StudioSettings";

/** The notice on its own, so it can be drawn without a studio. */
export function DataSharingNoticeView({
  onSettings,
  onOk,
}: {
  onSettings: () => void;
  onOk: () => void;
}) {
  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-border bg-card/95 p-4 text-sm shadow-lg backdrop-blur-sm"
      /* Clicks and keys here must not reach the player. */
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex gap-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="leading-relaxed text-foreground/90">{FIRST_RUN}</p>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onSettings}>
          Settings
        </Button>
        <Button size="sm" onClick={onOk}>
          OK
        </Button>
      </div>
    </div>
  );
}

function ConnectedNotice() {
  const { sharing } = useDataSharing();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !isFreePlan(sharing)) return null;

  const close = () => {
    markNoticeSeen();
    setDismissed(true);
  };
  return (
    <DataSharingNoticeView
      onOk={close}
      onSettings={() => {
        close();
        const heard = !window.dispatchEvent(new Event(OPEN_SETTINGS, { cancelable: true }));
        if (!heard) void navigate({ to: "/data-sharing" });
      }}
    />
  );
}

/** Mounted once, in the root layout. */
export function DataSharingNotice() {
  /* Read after the page loads, so the server's render and the page's
   * first render agree; and only where a studio serves the page. */
  const [show, setShow] = useState(false);
  useEffect(() => setShow(Boolean(studio()) && !noticeSeen()), []);
  return show ? <ConnectedNotice /> : null;
}
