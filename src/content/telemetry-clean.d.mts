/** Type declarations for telemetry-clean.mjs — see that file. */

export type Cleaned = { text: string; redactions: number };
type Options = { knownValues?: string[] };

export const PROMPT_MAX_CHARS: number;
export function cleanText(raw: unknown, options?: Options & { maxChars?: number }): Cleaned;
export function cleanPrompt(raw: unknown, options?: Options): Cleaned;
export function cleanMessage(raw: unknown, options?: Options): Cleaned;
export function knownSecretValues(
  env?: Record<string, string | undefined>,
  dotenvTexts?: string[],
): string[];
