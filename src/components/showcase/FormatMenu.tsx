/* The format menu, in the top bar on every page: which of the three formats
 * you're working on.
 *
 *   [4:3 ▾]
 *   ┌─────────────┐
 *   │ ○ TikTok      │  9:16, captions over the picture
 *   │ ○ App Screens │  the App Store screenshots
 *   │ ● 4:3         │  the YouTube and web video
 *   └─────────────┘
 *
 * Only the formats: it's picked once per showcase and then left alone,
 * so it stays small. The pick is saved as meta.view, so the showcase
 * reopens in it, and Cover and Share follow it (src/lib/format.ts). The TikTok safe
 * area is a button on the stage itself; files are the Export menu. */
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PLAYER_VIEWS, playerView, VIEW_LABELS, type PlayerView } from "@/lib/export-kinds.mjs";
import { barButtonClass } from "./bar-button";

const NOTES: Record<PlayerView, string> = {
  tiktok: "9:16, captions over the picture",
  screens: "The App Store screenshots",
  embed: "The YouTube and web video",
};

export function FormatMenu({
  view,
  onView,
}: {
  view: PlayerView;
  onView: (view: PlayerView) => void;
}) {
  /* Keys pressed in the menu (Space, arrows) must not reach the player's
   * shortcuts on window. */
  const keepKeys = (e: React.KeyboardEvent) => e.stopPropagation();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" title="The format you're working on" className={barButtonClass}>
          {VIEW_LABELS[view]} <ChevronDown className="size-3.5 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="end" className="w-64" onKeyDown={keepKeys}>
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Format
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={view}
          onValueChange={(value) => {
            const next = playerView(value);
            if (next && next !== view) onView(next);
          }}
        >
          {PLAYER_VIEWS.map((key: PlayerView) => (
            <DropdownMenuRadioItem key={key} value={key} className="flex-col items-start gap-0">
              <span>{VIEW_LABELS[key]}</span>
              <span className="text-xs text-muted-foreground">{NOTES[key]}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
