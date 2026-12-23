/* The list on the "See what's sent" page (src/routes/data-sharing.tsx):
 * the last 7 days of events from the studio (dataSharing.sent, the
 * telemetry-sent action), in two groups, each newest first:
 *
 *   Waiting (3)   in the outbox, not yet confirmed by the service
 *   Sent (12)     what the service confirmed, exactly as it left
 *
 * Each event is shown as its plain JSON, with one line above it saying
 * what it is and when. Showing exactly what leaves the computer is the
 * point, so nothing is reworded or hidden. */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dataSharing, type StudioTelemetryEvent } from "@/lib/studio";

type Listing = { days: number; waiting: StudioTelemetryEvent[]; sent: StudioTelemetryEvent[] };

const when = (at: string) => {
  const date = new Date(at);
  return Number.isNaN(date.getTime())
    ? at
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

function EventCard({ event }: { event: StudioTelemetryEvent }) {
  const kind = typeof event["kind"] === "string" ? event["kind"] : null;
  return (
    <li className="rounded-lg border border-border bg-card/40">
      <p className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-3 py-2 text-xs">
        <span className="font-medium text-foreground">
          {event.type}
          {kind && <span className="ml-2 font-normal text-muted-foreground">{kind}</span>}
        </span>
        <span className="text-muted-foreground">{when(event.at)}</span>
      </p>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground/85">
        {JSON.stringify(event, null, 2)}
      </pre>
    </li>
  );
}

/** One group, on its own so it can be drawn without a studio. */
export function EventGroup({
  title,
  note,
  empty,
  events,
}: {
  title: string;
  /** What form the events are in. */
  note: string;
  empty: string;
  events: StudioTelemetryEvent[];
}) {
  return (
    <section>
      <h2 className="text-sm font-medium">
        {title} <span className="text-muted-foreground">({events.length})</span>
      </h2>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">{note}</p>
      {events.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function SentEvents() {
  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async () => {
    const result = await dataSharing.sent();
    if (!result.ok) {
      setError(result.error ?? "The studio couldn't list what's sent");
      setListing(null);
      return;
    }
    setError(null);
    setListing({
      days: result.days ?? 7,
      waiting: result.waiting ?? [],
      sent: result.sent ?? [],
    });
  }, []);

  useEffect(() => {
    void read();
  }, [read]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium">What&apos;s sent</h2>
          <p className="text-xs text-muted-foreground">
            Everything from the last {listing?.days ?? 7} days on this computer, each event as its
            plain JSON.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void read()}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>
      {listing === undefined && <p className="text-xs text-muted-foreground">Reading…</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {listing && (
        <>
          <EventGroup
            title="Waiting to be sent"
            note="As kept on this computer. When an event is sent, the showcase's name is replaced by a code that can't be turned back into the name, and an id for this computer (not your name or email) is added."
            empty="Nothing is waiting."
            events={listing.waiting}
          />
          <EventGroup
            title="Sent"
            note="Exactly as each event left this computer."
            empty={`Nothing was sent in the last ${listing.days} days.`}
            events={listing.sent}
          />
        </>
      )}
    </div>
  );
}
