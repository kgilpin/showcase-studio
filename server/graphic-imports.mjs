/* A graphic and the files it imports from its own graphics/ folder.
 *
 *   graphics/flow.tsx ──import "./_shared"──► graphics/_shared.tsx
 *        │
 *        ├─ compileGraphic      one CommonJS module for the page, with
 *        │                      _shared.tsx bundled in and react left for
 *        │                      the page to supply (showcase-data.mjs)
 *        ├─ graphicFiles        flow.tsx and every file it reaches, so a
 *        │                      change to _shared.tsx gives flow a new
 *        │                      version and the page reloads it
 *        └─ graphicImportWarnings
 *                               validate's warning, on the scene, for an
 *                               import that doesn't resolve
 *
 * What may be imported is in src/content/graphic-imports-rules.mjs.
 */
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import {
  GRAPHIC_MODULES,
  GRAPHIC_SOURCE_EXTENSIONS,
  graphicImports,
  importProblem,
  isSharedGraphicFile,
  localImportName,
} from "../src/content/graphic-imports-rules.mjs";

/** The extensions a graphic itself may have. */
export const GRAPHIC_EXTENSIONS = [".tsx", ".jsx"];

const isFile = (file) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

/** The file a local import names ("_shared" or "_shared.tsx") in
 *  `graphicsDir`, or undefined. */
export function resolveLocalFile(graphicsDir, name) {
  const candidates = GRAPHIC_SOURCE_EXTENSIONS.includes(path.extname(name))
    ? [name]
    : GRAPHIC_SOURCE_EXTENSIONS.map((extension) => name + extension);
  return candidates.map((file) => path.join(graphicsDir, file)).find(isFile);
}

/** The source file of graphic `key` in `graphicsDir`, or undefined. */
export function graphicSourceFile(graphicsDir, key) {
  return GRAPHIC_EXTENSIONS.map((extension) => path.join(graphicsDir, key + extension)).find(
    isFile,
  );
}

/** `file` and every local file it imports, directly or through another,
 *  in the order they're found; and each import that can't be used, as a
 *  sentence naming `graphic`. */
export function graphicFiles(graphicsDir, file, graphic = path.parse(file).name) {
  const files = [];
  const problems = [];
  const visit = (current) => {
    if (files.includes(current)) return;
    files.push(current);
    let source;
    try {
      source = readFileSync(current, "utf8");
    } catch {
      return;
    }
    for (const specifier of graphicImports(source)) {
      const problem = importProblem(
        graphic,
        specifier,
        (name) => !!resolveLocalFile(graphicsDir, name),
      );
      if (problem) {
        if (!problems.includes(problem)) problems.push(problem);
        continue;
      }
      const local = localImportName(specifier);
      if (local !== undefined) visit(resolveLocalFile(graphicsDir, local));
    }
  };
  visit(file);
  return { files, problems };
}

/** The newest modified time among a graphic and the files it imports:
 *  its version for the page (showcase-data.mjs). */
export function graphicVersion(graphicsDir, file) {
  let newest = 0;
  for (const each of graphicFiles(graphicsDir, file).files) {
    try {
      newest = Math.max(newest, statSync(each).mtimeMs);
    } catch {
      /* gone already */
    }
  }
  return Math.round(newest);
}

/** Graphic `file` bundled with the local files it imports into one
 *  CommonJS module (automatic JSX), with the allowed packages left as
 *  require() calls for the page's graphics runtime to answer. Anything
 *  else it imports fails the build with a message that says what a
 *  graphic may import. Throws an Error whose message lists esbuild's
 *  errors, each with its file and line. */
export async function compileGraphic(graphicsDir, file) {
  const { build } = await import("esbuild");
  const graphic = path.parse(file).name;
  /* Compared by real path: esbuild reports the folder it read a file
   * from with links resolved (macOS's /var is /private/var). */
  const realDir = (dir) => {
    try {
      return realpathSync(dir);
    } catch {
      return path.resolve(dir);
    }
  };
  const folder = realDir(graphicsDir);
  let result;
  try {
    result = await build({
      entryPoints: [file],
      absWorkingDir: graphicsDir,
      bundle: true,
      write: false,
      format: "cjs",
      jsx: "automatic",
      target: "es2020",
      logLevel: "silent",
      plugins: [
        {
          name: "graphic-imports",
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              if (args.kind === "entry-point") return undefined;
              if (GRAPHIC_MODULES.includes(args.path)) return { path: args.path, external: true };
              const local = localImportName(args.path);
              const resolved =
                local !== undefined && realDir(args.resolveDir) === folder
                  ? resolveLocalFile(graphicsDir, local)
                  : undefined;
              if (resolved) return { path: resolved };
              return {
                errors: [{ text: importProblem(graphic, args.path, () => false) }],
              };
            });
          },
        },
      ],
    });
  } catch (error) {
    throw new Error(buildErrorMessage(error));
  }
  return result.outputFiles[0].text;
}

/* esbuild's errors as lines a person reads in the slide: where, then what. */
function buildErrorMessage(error) {
  if (!Array.isArray(error?.errors) || error.errors.length === 0) {
    return String(error?.message ?? error);
  }
  return error.errors
    .map(({ text, location }) =>
      location ? `${location.file}:${location.line}:${location.column}: ${text}` : text,
    )
    .join("\n");
}

/** [{showcaseId, sceneId, message}]: validate's warning for each import
 *  a scene's graphic or overlay can't use. (A scene that names a shared
 *  file as its graphic is the loader's warning.) A showcase.yaml that
 *  doesn't parse has none: validate reports that as its error. */
export function graphicImportWarnings(showcasesDir, showcaseId) {
  const graphicsDir = path.join(showcasesDir, showcaseId, "graphics");
  let doc;
  try {
    doc = parse(readFileSync(path.join(showcasesDir, showcaseId, "showcase.yaml"), "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(doc?.scenes) || !existsSync(graphicsDir)) return [];
  return doc.scenes.flatMap((scene) => {
    const media = scene?.media;
    const keys = [media?.kind === "graphic" ? media.graphic : undefined, media?.overlay].filter(
      (key) => typeof key === "string" && key && path.basename(key) === key,
    );
    return keys.flatMap((key) => {
      if (isSharedGraphicFile(key)) return [];
      const file = graphicSourceFile(graphicsDir, key);
      if (!file) return [];
      return graphicFiles(graphicsDir, file, key).problems.map((message) => ({
        showcaseId,
        sceneId: scene.id,
        message,
      }));
    });
  });
}
