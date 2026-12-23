import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SentEvents } from "@/components/studio/SentEvents";
import { DataSharingSection } from "@/components/studio/DataSharingSection";
import { studio } from "@/lib/studio";

/* "See what's sent" (docs/telemetry.md, section 5): the Data sharing
 * settings, then every event from the last 7 days, waiting and sent,
 * each as the plain JSON it is. Opened from the gear's Data sharing
 * section and from the first-run notice. Everything comes from the
 * studio over HTTP (dataSharing in src/lib/studio.ts), so it works in a
 * browser and in Claude Code's preview alike. */
export const Route = createFileRoute("/data-sharing")({
  head: () => ({ meta: [{ title: "Data sharing" }] }),
  component: DataSharingScreen,
});

function DataSharingScreen() {
  const [inStudio, setInStudio] = useState<boolean | null>(null);
  useEffect(() => setInStudio(Boolean(studio())), []);

  return (
    <main className="min-h-dvh w-full px-6 py-14" style={{ background: "var(--gradient-stage)" }}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? window.history.back() : location.assign("/"))}
          className="self-start rounded-full border border-border bg-card/60 px-4 py-2 text-sm text-foreground/70 backdrop-blur-sm transition-colors hover:bg-secondary hover:text-foreground"
        >
          ← Back
        </button>
        <h1 className="font-display text-4xl leading-tight tracking-tight text-foreground">
          Data sharing
        </h1>
        {inStudio === false && (
          <p className="text-sm text-muted-foreground">This page needs the studio (npm run dev).</p>
        )}
        {inStudio && (
          <>
            <div className="rounded-xl border border-border bg-card/40 p-5">
              <DataSharingSection showSeeSent={false} />
            </div>
            <SentEvents />
          </>
        )}
      </div>
    </main>
  );
}
