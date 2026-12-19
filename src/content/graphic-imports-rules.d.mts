/** Type declarations for graphic-imports-rules.mjs — see that file. */

export const GRAPHIC_MODULES: string[];
export const GRAPHIC_SOURCE_EXTENSIONS: string[];
export function isSharedGraphicFile(name: unknown): boolean;
export function graphicImports(source: string): string[];
export function localImportName(specifier: string): string | undefined;
export function importProblem(
  graphic: string,
  specifier: string,
  exists: (name: string) => boolean,
): string | undefined;
