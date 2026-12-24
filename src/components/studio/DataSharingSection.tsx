/* The "Data sharing" section of the studio settings (the gear in the
 * top bar, StudioSettings), and of the "See what's sent" page. What it
 * shows follows the plan (docs/telemetry.md, section 5):
 *
 *   free plan                               subscriber
 *   ---------------------------------       ---------------------------------
 *   ● Help improve templates   (locked on)  ○ Help improve templates  (off)
 *   ● Send diagnostics         (locked on)  ● Send diagnostics        [switch]
 *   Subscribers can turn these off.
 *   [Subscribe]  [See what's sent]          See what's sent
 *
 *   This computer's ID  3f9a…c2   [Copy]     (both plans)
 *
 * The state comes from the studio (dataSharing.settings, the
 * telemetry-settings action), read again when the license changes, so
 * subscribing turns the switches over without a reload. The words are
 * in data-sharing-text.ts. */
import { useId } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { studio } from "@/lib/studio";
import { subscribe } from "./license-actions";
import { useDataSharing, type DataSharingState } from "./use-data-sharing";
import {
  COMPUTER_ID,
  DIAGNOSTICS,
  FREE_FOOT,
  SECTION_TITLE,
  SEE_SENT,
  TEMPLATES,
} from "./data-sharing-text";

function SharingRow({
  label,
  state,
  detail,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  /** The words beside the label; left out where the switch works. */
  state?: string;
  detail: string;
  checked: boolean;
  disabled: boolean;
  onChange?: ((on: boolean) => void) | undefined;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Label htmlFor={id}>{label}</Label>
          {state && <p className="mt-1 text-xs text-muted-foreground">{state}</p>}
        </div>
        <Switch
          id={id}
          checked={checked}
          disabled={disabled}
          aria-disabled={disabled || undefined}
          aria-describedby={`${id}-detail`}
          onCheckedChange={onChange ?? (() => {})}
          className="shrink-0"
        />
      </div>
      <p id={`${id}-detail`} className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        {detail}
      </p>
    </div>
  );
}

/** The ID this computer's events are stored under, to copy into a
 *  request about the user's data. */
function ComputerId({ id }: { id: string }) {
  const copy = async () => {
    if (await studio()?.share.copy(id)) toast.success("ID copied");
    else toast.error("Couldn't copy", { description: "Select the ID and copy it yourself." });
  };
  return (
    <div className="mt-4 space-y-1.5 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">{COMPUTER_ID.label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 select-all truncate rounded bg-secondary px-2 py-1 font-mono text-[11px]">
          {id}
        </code>
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          Copy
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{COMPUTER_ID.detail}</p>
    </div>
  );
}

/** The section on its own, so it can be drawn without a studio (and
 *  tested). `onLeave` runs before "See what's sent" opens its page, so
 *  a popover can close. */
export function DataSharingView({
  sharing,
  saving = false,
  error,
  onDiagnostics,
  onLeave,
  showSeeSent = true,
}: {
  sharing: DataSharingState;
  saving?: boolean;
  error?: string | null;
  onDiagnostics: (on: boolean) => void;
  onLeave?: (() => void) | undefined;
  /** Off on the "See what's sent" page itself, which has its own title
   *  and is the list. */
  showSeeSent?: boolean | undefined;
}) {
  const seeSent = showSeeSent && (
    <Button asChild variant="outline" size="sm">
      <Link to="/data-sharing" onClick={onLeave}>
        {SEE_SENT}
      </Link>
    </Button>
  );

  return (
    <section aria-label={SECTION_TITLE}>
      {showSeeSent && <p className="mb-3 text-sm font-medium">{SECTION_TITLE}</p>}
      {sharing === undefined && <p className="text-xs text-muted-foreground">Checking…</p>}
      {sharing === null && (
        <p className="text-xs text-muted-foreground">
          The studio couldn&apos;t say what it shares. Restart it and try again.
        </p>
      )}
      {sharing && !sharing.subscriber && (
        <div className="space-y-4">
          <SharingRow
            label={TEMPLATES.label}
            state={TEMPLATES.free.state}
            detail={TEMPLATES.free.detail}
            checked
            disabled
          />
          <SharingRow
            label={DIAGNOSTICS.label}
            state={DIAGNOSTICS.free.state}
            detail={DIAGNOSTICS.free.detail}
            checked
            disabled
          />
          <p className="text-xs text-muted-foreground">{FREE_FOOT}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void subscribe()}>
              Subscribe
            </Button>
            {seeSent}
          </div>
        </div>
      )}
      {sharing?.subscriber && (
        <div className="space-y-4">
          <SharingRow
            label={TEMPLATES.label}
            state={TEMPLATES.subscriber.state}
            detail={TEMPLATES.subscriber.detail}
            checked={false}
            disabled
          />
          <SharingRow
            label={DIAGNOSTICS.label}
            state={sharing.diagnostics ? "on" : "off"}
            detail={DIAGNOSTICS.subscriber.detail}
            checked={sharing.diagnostics}
            disabled={saving}
            onChange={onDiagnostics}
          />
          {seeSent && <div>{seeSent}</div>}
        </div>
      )}
      {sharing?.device && <ComputerId id={sharing.device} />}
      {error && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

/** The section, connected to the studio. */
export function DataSharingSection({
  onLeave,
  showSeeSent,
}: {
  onLeave?: (() => void) | undefined;
  showSeeSent?: boolean | undefined;
}) {
  const { sharing, saving, error, setDiagnostics } = useDataSharing();
  return (
    <DataSharingView
      sharing={sharing}
      saving={saving}
      error={error}
      onDiagnostics={(on) => void setDiagnostics(on)}
      onLeave={onLeave}
      showSeeSent={showSeeSent}
    />
  );
}
