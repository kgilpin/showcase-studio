/** The player's menu buttons: the format and Export menus in the top
 *  bar, and the edit menu (✎ ▾). Open or pressed, they read as selected. */
export const barButtonClass =
  "inline-flex items-center gap-1.5 rounded-full border border-border bg-card/60 px-3.5 py-2 text-xs text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-50 aria-pressed:border-primary/60 aria-pressed:bg-primary/15 aria-pressed:text-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground";
