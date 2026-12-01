import { cn } from "@/lib/utils";

/* The scrubber: a slider over the current scene, with a time counter,
 * on the row under the stage, between the transport and the edit menu.
 *
 *   0:02.4  [━━━━━━━━━━━━●────────────────]  0:05.0
 *            time into this scene      the scene's length
 *
 * Moving it pauses the player and moves the scene to that moment — the
 * caption, the picture, the video and the overlay's animations all jump
 * there (ShowcasePlayer's seek) — and the show stays paused where it
 * lands. The arrow keys move it in tenths of a second while it has
 * focus; the player's own keys stand aside for it (isTypingTarget). */

/** 0:02.4 — minutes, seconds and tenths. */
function formatTime(ms: number): string {
  const tenths = Math.max(0, Math.floor(ms / 100));
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths % 10}`;
}

export function Scrubber({
  positionMs,
  durationMs,
  onSeek,
  className,
}: {
  /** Time into the current scene. */
  positionMs: number;
  /** The current scene's length. */
  durationMs: number;
  onSeek: (ms: number) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "z-20 flex min-w-0 items-center gap-3 font-mono text-xs tabular-nums text-muted-foreground",
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="w-12 shrink-0 text-right text-foreground">{formatTime(positionMs)}</span>
      <input
        type="range"
        aria-label="Position in this scene"
        aria-valuetext={`${formatTime(positionMs)} of ${formatTime(durationMs)}`}
        min={0}
        max={Math.max(durationMs, 1)}
        step={100}
        value={Math.min(positionMs, durationMs)}
        onChange={(e) => onSeek(Number(e.currentTarget.value))}
        className="h-5 w-0 min-w-0 flex-1 cursor-pointer accent-[var(--primary)]"
      />
      <span className="w-12 shrink-0">{formatTime(durationMs)}</span>
    </div>
  );
}
