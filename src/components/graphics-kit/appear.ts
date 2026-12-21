/* The fade-in every graphics kit part takes (index.tsx): appearAt names a
 * caption, and the part appears when that caption starts. */
import type { CSSProperties } from "react";

/** The CSS that makes an element fade in when caption `id` starts, plus
 *  `extra` (for example "0.4s"), or nothing when there's no id. */
export function appearStyle(id: string | undefined, extra?: string): CSSProperties {
  if (!id) return {};
  const start = `var(--caption-${id}-start, 0s)`;
  return { animationDelay: extra ? `calc(${start} + ${extra})` : start };
}

/** The class names for a part, with the fade-in class when it has an id. */
export function partClass(base: string, appearAt: string | undefined, className?: string) {
  return [base, appearAt ? "studio-appear" : "", className ?? ""].filter(Boolean).join(" ");
}
