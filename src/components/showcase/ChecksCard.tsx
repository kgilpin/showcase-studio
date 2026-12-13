import type { ShowcaseStatus, StatusCheck } from "@/content/status-rules.mjs";
import { StateIcon } from "./StateIcon";

/* The Checks card beside the video: the problems on the scene you're
 * on, then the whole video's, from the showcase status
 * (src/content/status-rules.mjs).
 *
 *   CHECKS · SCENE 4
 *   ! Picture "shot-recall" isn't in …     From validate
 *     [Change picture…]
 *   ! Graphic "flow" isn't drawn yet.      From validate
 *     Ask Claude to draw it.
 *   ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 *   ! The video runs 31.0s, 1.0s over …    From the length target
 *
 * A check gets a button only where the page can do the fix, or take you
 * where you can: a missing picture opens the picture picker, a scene
 * with no captions opens the Script page. */

/** What the page can do about a kind of check. */
export type CheckFixes = Partial<Record<StatusCheck["kind"], { label: string; run: () => void }>>;

export function ChecksCard({
  status,
  sceneId,
  sceneNumber,
  fixes,
}: {
  status: ShowcaseStatus;
  sceneId: string;
  sceneNumber: number;
  fixes: CheckFixes;
}) {
  const own = status.checks.filter((check) => check.sceneId === sceneId);
  const whole = status.checks.filter((check) => check.sceneId === "");
  return (
    <section
      aria-label={`Checks for scene ${sceneNumber}`}
      className="rounded-2xl border border-border bg-card/50 px-3.5 py-3 text-xs"
    >
      <p className="flex text-[10.5px] uppercase tracking-[0.16em] text-support">
        Checks · scene {sceneNumber}
        {own.length === 0 && (
          <span className="ml-auto normal-case tracking-normal text-emerald-400">all clear</span>
        )}
      </p>
      {own.length > 0 && (
        <ul className="mt-1.5">
          {own.map((check, i) => (
            <Check key={i} check={check} fix={fixes[check.kind]} />
          ))}
        </ul>
      )}
      {whole.length > 0 && (
        <ul className="mt-2 border-t border-dashed border-border pt-1">
          {whole.map((check, i) => (
            <Check key={i} check={check} fix={fixes[check.kind]} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Check({
  check,
  fix,
}: {
  check: StatusCheck;
  fix: { label: string; run: () => void } | undefined;
}) {
  return (
    <li className="flex gap-2 border-t border-border py-1.5 first:border-t-0">
      <span className="mt-px">
        <StateIcon state={check.level} />
      </span>
      <div className="min-w-0">
        <p className="leading-snug text-foreground/85">{check.message}</p>
        {!fix && check.hint && (
          <p className="mt-0.5 leading-snug text-foreground/70">{check.hint}</p>
        )}
        <p className="mt-0.5 text-[11px] text-support">From {check.source}</p>
        {fix && (
          <button
            type="button"
            onClick={fix.run}
            className="mt-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-foreground/80 transition-colors hover:text-foreground"
          >
            {fix.label}
          </button>
        )}
      </div>
    </li>
  );
}
