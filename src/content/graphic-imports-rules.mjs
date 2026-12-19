/* What a TSX graphic may import. Shared by the studio server, which
 * bundles a graphic and checks it for validate (server/graphic-imports.mjs),
 * and the page's graphics runtime, which supplies the modules
 * (src/content/graphics-runtime.tsx).
 *
 *   what graphics/flow.tsx imports    what it gets
 *   ------------------------------    -------------------------------
 *   ./_shared                         graphics/_shared.tsx, bundled in
 *   react                             the page's own React
 *   studio                            the graphics kit: Device, Steps, Step,
 *                                     Mark, Pointer, Picture
 *                                     (src/components/graphics-kit)
 *   lodash, ../other, anything else   a validate warning, and the slide
 *                                     shows the error
 *
 * A file whose name starts with _ holds shared code. It is not a graphic
 * itself, so media.graphic can't name it.
 */

/** The packages a graphic may import, besides files in its own
 *  graphics/ folder. The page's graphics runtime supplies each one; add
 *  a name here and its module there. */
export const GRAPHIC_MODULES = ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "studio"];

/* The names to tell an author, without React's own JSX helpers. */
const PACKAGE_NAMES = GRAPHIC_MODULES.filter((name) => !name.startsWith("react/")).join(", ");

/** True for a file in graphics/ that holds shared code, not a graphic:
 *  its name starts with _. Takes a file name or a key. */
export function isSharedGraphicFile(name) {
  return typeof name === "string" && name.startsWith("_");
}

/** The file extensions a graphic, or a file it imports, may have. */
export const GRAPHIC_SOURCE_EXTENSIONS = [".tsx", ".jsx", ".ts", ".js"];

/** Every module a graphic's source imports, in order, each once:
 *  `import … from "x"`, `import "x"`, `export … from "x"` and
 *  `require("x")`. A plain text scan, so it also finds an import written
 *  in a comment; the bundler is what decides in the end. */
export function graphicImports(source) {
  const found = new Set();
  const patterns = [
    /(?:^|[\s;}])(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"'\n]+)["']/g,
    /\b(?:require|import)\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of String(source).matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

/** The file name a local import names ("./_shared" → "_shared"), or
 *  undefined when it doesn't name a file in the same folder. */
export function localImportName(specifier) {
  const match = /^\.\/([^/\\]+)$/.exec(specifier);
  return match && match[1] !== "." && match[1] !== ".." ? match[1] : undefined;
}

/** Why a graphic can't import `specifier`, or undefined when it can.
 *  `exists(name)` says whether a local file name resolves. */
export function importProblem(graphic, specifier, exists) {
  if (GRAPHIC_MODULES.includes(specifier)) return undefined;
  const local = localImportName(specifier);
  if (local === undefined) {
    return (
      `Graphic "${graphic}" imports "${specifier}". A graphic can import only ` +
      `${PACKAGE_NAMES} and files in its own graphics/ folder, as "./_name".`
    );
  }
  if (!exists(local)) {
    return `Graphic "${graphic}" imports "${specifier}", and there is no such file in graphics/.`;
  }
  return undefined;
}
