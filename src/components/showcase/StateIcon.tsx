import { Check } from "lucide-react";
import type { StepState } from "@/content/status-rules.mjs";
import { cn } from "@/lib/utils";

/** A state as a small round mark: a green tick (done), an amber "!" (a
 *  problem), a spinner (busy), or a hollow ring (not done yet). Used by
 *  the rail, the Checks card and the Script page. */
export function StateIcon({
  state,
  className,
}: {
  state: StepState;
  className?: string | undefined;
}) {
  if (state === "ok") {
    return (
      <span
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-400",
          className,
        )}
      >
        <Check className="size-2.5" strokeWidth={3} />
      </span>
    );
  }
  if (state === "warn") {
    return (
      <span
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full bg-amber-400/15 text-[10px] font-bold text-amber-400",
          className,
        )}
      >
        !
      </span>
    );
  }
  if (state === "busy") {
    return (
      <span
        className={cn(
          "inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-primary border-r-transparent",
          className,
        )}
      />
    );
  }
  return (
    <span
      className={cn(
        "inline-block size-3.5 shrink-0 rounded-full border-[1.5px] border-support",
        className,
      )}
    />
  );
}
