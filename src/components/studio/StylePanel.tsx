import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { embedCaptionsSetting } from "@/content/embed-captions";
import { commitEdit } from "@/lib/edits";
import type { Showcase } from "@/content/showcases";
import { cn } from "@/lib/utils";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

/* The player's Style panel: how the whole video looks, where Edit
 * scene is one scene's picture. It opens from the player's edit menu
 * (✎ ▾ → Style), as a popover over the stage, anchored to that menu.
 *
 *   Style
 *   ┌──────────────────────────────────┐
 *   │ CAPTIONS   [Line|Karaoke|Reveal] │  meta.captionStyle
 *   │ In the 4:3 video [Shown|Hidden]  │  meta.embedCaptions; "auto" until
 *   │            · follows voiceover ↺ │  picked, the reset removes the key
 *   │ COLORS     chip, text, spoken    │  theme.yaml: caption-* colors
 *   │            word, slide background│  and the stage background
 *   └──────────────────────────────────┘
 *
 * Written through the same whitelisted edit path as every other in-app
 * edit, so Cmd/Ctrl+Z undoes these like any other edit. */

const CAPTION_STYLES = [
  /* "Line" clears the key — chip is the default painting. */
  ["", "Line"],
  ["karaoke", "Karaoke"],
  ["reveal", "Reveal"],
] as const;

const COLOR_ROWS = [
  { label: "Caption chip", group: "colors", name: "caption-chip", fallback: "#080b14" },
  { label: "Caption text", group: "colors", name: "caption-text", fallback: "#ffffff" },
  { label: "Spoken word", group: "colors", name: "caption-word", fallback: "#ffffff" },
  { label: "Slide background", group: "atmosphere", name: "gradient-stage", fallback: "#0a0e17" },
] as const;

export function StylePanel({
  showcase,
  open,
  onOpenChange,
  children,
}: {
  showcase: Showcase;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the panel is anchored to: the edit menu's button. */
  children: ReactNode;
}) {
  const activeStyle = CAPTION_STYLES.some(([key]) => key === showcase.captionStyle)
    ? (showcase.captionStyle ?? "")
    : "";

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        aria-label="Style"
        className="w-72 rounded-2xl p-4"
        /* Keys pressed here (Space, arrows) must not reach the player's
         * shortcuts on window. */
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        /* It closes on a click outside, Escape, or play, never because
         * focus moved: the edit menu that opens it closes as it opens, and
         * the focus that menu leaves behind would close it again. */
        onFocusOutside={(e) => e.preventDefault()}
      >
        <p className="text-xs uppercase tracking-[0.2em] text-support">Captions</p>
        <div className="mt-2 flex rounded-full border border-border bg-background/40 p-1 text-xs">
          {CAPTION_STYLES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeStyle === key}
              onClick={() =>
                void commitEdit(showcase.id, "", { field: "meta.captionStyle", value: key })
              }
              className={cn(
                "flex-1 rounded-full px-2 py-1.5 transition-colors",
                activeStyle === key
                  ? "bg-secondary text-foreground"
                  : "text-support hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <EmbedCaptions showcase={showcase} />
        <p className="mt-4 text-xs uppercase tracking-[0.2em] text-support">Colors</p>
        <ul className="mt-1">
          {COLOR_ROWS.map((row) => {
            const current = showcase.theme.vars[row.name];
            const hex = current && /^#[0-9a-f]{6}$/i.test(current) ? current : row.fallback;
            return (
              <li key={row.name} className="flex items-center gap-2 py-1.5">
                <input
                  type="color"
                  value={hex}
                  aria-label={row.label}
                  onChange={(event) =>
                    void commitEdit(showcase.id, "", {
                      field: "theme",
                      group: row.group,
                      name: row.name,
                      value: event.target.value,
                    })
                  }
                  className="size-6 shrink-0 cursor-pointer rounded border border-border bg-transparent"
                />
                <span className="flex-1 text-xs text-muted-foreground">{row.label}</span>
                {current != null && (
                  <button
                    type="button"
                    aria-label={`Reset ${row.label.toLowerCase()}`}
                    title="Back to the default"
                    onClick={() =>
                      void commitEdit(showcase.id, "", {
                        field: "theme",
                        group: row.group,
                        name: row.name,
                        value: "",
                      })
                    }
                    className="rounded-full p-1 text-support transition-colors hover:text-foreground"
                  >
                    <RotateCcw className="size-3" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Whether the 4:3 video lays captions over the picture
 *  (src/content/embed-captions.ts). Until someone picks, it follows the
 *  voiceover: hidden with one, shown without. */
function EmbedCaptions({ showcase }: { showcase: Showcase }) {
  const setting = embedCaptionsSetting(showcase);
  const set = (value: boolean | null) =>
    void commitEdit(showcase.id, "", { field: "meta.set", name: "embedCaptions", value });
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <span className="flex-1 whitespace-nowrap text-xs text-muted-foreground">
          In the 4:3 video
        </span>
        <div className="flex rounded-full border border-border bg-background/40 p-1 text-xs">
          {(
            [
              [true, "Shown"],
              [false, "Hidden"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={setting.shown === value}
              onClick={() => setting.shown !== value && set(value)}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                setting.shown === value
                  ? "bg-secondary text-foreground"
                  : "text-support hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 flex items-center gap-1 text-[11px] text-support">
        {setting.auto ? (
          setting.shown ? (
            "Automatic: shown, as there's no voiceover"
          ) : (
            "Automatic: hidden, as the voiceover says them"
          )
        ) : (
          <>
            Your choice
            <button
              type="button"
              aria-label="Back to automatic captions"
              title="Back to automatic: hidden with a voiceover, shown without one"
              onClick={() => set(null)}
              className="rounded-full p-1 transition-colors hover:text-foreground"
            >
              <RotateCcw className="size-3" />
            </button>
          </>
        )}
      </p>
    </div>
  );
}
